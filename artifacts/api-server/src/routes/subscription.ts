import { and, eq } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { Router, type Response } from "express";
import { db, subscriptions, usageLogs } from "@workspace/db";
import { requireAuth, type RequestWithUser } from "../lib/auth";
import { subscriptionLimiter } from "../middlewares/rateLimiter";
import { logger } from "../lib/logger";
import { getAppBaseUrl } from "../lib/env";
import {
  FREE_DAILY_LIMIT,
  PRO_PRICE_USD,
  isProSubscription,
} from "../middlewares/planGuard";
import {
  getStripeClient,
  getStripePriceIdPro,
  isStripeConfigured,
  stripeNotConfiguredBody,
} from "../stripeClient";
import { applyStripeSubscription } from "../lib/subscriptionSync";

const router = Router();

/**
 * Minimal HTML page shown in the browser after Stripe Checkout.
 * Deliberately does NOT claim Pro is active: the plan flips only when the
 * signed webhook (or a sync) confirms the subscription with Stripe.
 */
function checkoutResultPage(success: boolean): string {
  const title = success ? "Checkout complete" : "Checkout canceled";
  const body = success
    ? "Thanks — Stripe has received your checkout. Your Pro status updates once Stripe confirms the subscription, which usually takes a few seconds. Close this tab, return to the app, and refresh your subscription status."
    : "No charge was made. You can close this tab and return to the app.";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;background:#0f0f0f;color:#eee;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center}main{max-width:420px;padding:32px}h1{font-size:22px;color:${success ? "#4ade80" : "#f87171"}}p{color:#aaa;line-height:1.5}</style>
</head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;
}

// Public pages — hit by the browser redirect from Stripe, no auth token present.
router.get("/checkout/success", (_req, res) => {
  res.type("html").send(checkoutResultPage(true));
});
router.get("/checkout/cancel", (_req, res) => {
  res.type("html").send(checkoutResultPage(false));
});

// All remaining subscription routes are rate-limited and require authentication
router.use(subscriptionLimiter);
router.use(requireAuth);

/**
 * Billing gate: when STRIPE_SECRET_KEY is absent, checkout/portal/cancel/
 * me/plans/sync return a graceful structured 503 instead of throwing.
 * (activate-pro is exempt — it is a manual admin grant, not Stripe billing.)
 */
function requireStripe(res: Response): boolean {
  if (!isStripeConfigured()) {
    res.status(503).json(stripeNotConfiguredBody());
    return false;
  }
  return true;
}

/** APP_URL-derived base for Stripe redirect URLs; 503 when unconfigured. */
function requireAppBaseUrl(res: Response): string | null {
  const baseUrl = getAppBaseUrl();
  if (!baseUrl) {
    res.status(503).json({
      error: "Billing is not configured yet. Please try again later.",
      code: "app_url_not_configured",
    });
    return null;
  }
  return baseUrl;
}

async function getOrCreateSubscription(userId: number) {
  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(subscriptions)
    .values({ userId, plan: "free", status: "active" })
    .returning();
  return created;
}

/**
 * Lazy self-healing sync: ask Stripe for the customer's latest subscription
 * and apply it locally. The webhook is the source of truth; this covers a
 * missed/delayed webhook when the client returns from checkout. Failures are
 * non-fatal — the current local row is returned.
 */
async function syncPlanFromStripe(userId: number) {
  const sub = await getOrCreateSubscription(userId);
  if (!sub.stripeCustomerId || !isStripeConfigured()) return sub;
  try {
    const stripe = getStripeClient();
    const list = await stripe.subscriptions.list({
      customer: sub.stripeCustomerId,
      status: "all",
      limit: 1,
    });
    const latest = list.data[0];
    if (!latest) return sub;
    return (await applyStripeSubscription(latest, userId)) ?? sub;
  } catch (err) {
    logger.warn({ err, userId }, "Lazy Stripe sync failed — returning local subscription");
    return sub;
  }
}

// ─── GET /api/subscription/me ─────────────────────────────────────────────────
router.get("/me", async (req, res) => {
  if (!requireStripe(res)) return;
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await syncPlanFromStripe(userId);

    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    tomorrow.setUTCHours(0, 0, 0, 0);

    const [usageRow] = await db
      .select({ analysisCount: usageLogs.analysisCount })
      .from(usageLogs)
      .where(and(eq(usageLogs.userId, userId), eq(usageLogs.date, today)))
      .limit(1);

    const isPro = isProSubscription(sub);

    res.json({
      subscription: {
        plan: sub.plan,
        status: sub.status,
        stripeCustomerId: sub.stripeCustomerId,
        stripeSubscriptionId: sub.stripeSubscriptionId,
        currentPeriodEnd: sub.currentPeriodEnd,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        trialEndsAt: sub.trialEndsAt,
      },
      usage: {
        today: usageRow?.analysisCount ?? 0,
        limit: isPro ? null : FREE_DAILY_LIMIT,
        resetAt: tomorrow.toISOString(),
      },
      features: {
        dailyPicks: isPro,
        adsIntelligence: isPro,
        competitorAnalysis: isPro,
        unlimitedAnalyses: isPro,
        // Not implemented — never advertise it as included.
        exportReports: false,
      },
    });
  } catch (err) {
    logger.error({ err }, "Get subscription error");
    res.status(500).json({ error: "Could not fetch subscription" });
  }
});

// ─── GET /api/subscription/plans ─────────────────────────────────────────────
// The single Pro price configured via STRIPE_PRICE_ID_PRO, read live from
// Stripe so the amount/currency/interval shown are the ones actually charged.
let cachedPrice: { id: string; amount: number | null; currency: string; interval: string | null } | null =
  null;
let cachedPriceAt = 0;

router.get("/plans", async (_req, res) => {
  if (!requireStripe(res)) return;
  const priceId = getStripePriceIdPro();
  if (!priceId) {
    res.status(503).json(stripeNotConfiguredBody());
    return;
  }
  try {
    if (!cachedPrice || cachedPrice.id !== priceId || Date.now() - cachedPriceAt > 5 * 60_000) {
      const price = await getStripeClient().prices.retrieve(priceId);
      cachedPrice = {
        id: price.id,
        amount: price.unit_amount,
        currency: price.currency,
        interval: price.recurring?.interval ?? null,
      };
      cachedPriceAt = Date.now();
    }
    res.json({
      plans: [
        {
          priceId: cachedPrice.id,
          amount: cachedPrice.amount,
          currency: cachedPrice.currency,
          interval: cachedPrice.interval,
        },
      ],
      planDetails: {
        name: "ProductIntel Pro",
        // Derived from the live Stripe price when it is USD, so the amount
        // advertised can never drift from the amount actually charged.
        priceUsd:
          cachedPrice.currency === "usd" && cachedPrice.amount != null
            ? cachedPrice.amount / 100
            : PRO_PRICE_USD,
        features: [
          "Unlimited AI analyses per day",
          "Daily AI Picks",
          "Ads Intelligence",
          "Competitor Analysis",
        ],
        disclaimer: "Intelligence results are AI-generated estimates — not real market data.",
      },
    });
  } catch (err) {
    logger.error({ err }, "List plans error");
    res.status(502).json({ error: "Could not fetch plans from billing provider" });
  }
});

// ─── POST /api/subscription/upgrade ──────────────────────────────────────────
// Creates a real Stripe Checkout session for the Pro plan
// (STRIPE_PRICE_ID_PRO). Any client-sent interval is ignored: there is one
// configured Pro price, and it is the one charged.
router.post("/upgrade", async (req, res) => {
  if (!requireStripe(res)) return;
  const priceId = getStripePriceIdPro();
  if (!priceId) {
    res.status(503).json(stripeNotConfiguredBody());
    return;
  }
  const baseUrl = requireAppBaseUrl(res);
  if (!baseUrl) return;
  try {
    const userId = (req as RequestWithUser).user.id;
    const email = (req as RequestWithUser).user.email;
    const sub = await syncPlanFromStripe(userId);

    if (isProSubscription(sub)) {
      res.status(400).json({ error: "Already on Pro plan" });
      return;
    }

    const stripe = getStripeClient();

    // Create or reuse the Stripe customer. The idempotency key makes a
    // retry after a partial failure reuse the same customer.
    let customerId = sub.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create(
        { email, metadata: { userId: String(userId) } },
        { idempotencyKey: `productintel-customer-user-${userId}` },
      );
      customerId = customer.id;
      await db
        .update(subscriptions)
        .set({ stripeCustomerId: customerId, updatedAt: new Date() })
        .where(eq(subscriptions.userId, userId));
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${baseUrl}/api/subscription/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/api/subscription/checkout/cancel`,
      client_reference_id: String(userId),
      metadata: { userId: String(userId) },
      subscription_data: { metadata: { userId: String(userId) } },
    });

    res.json({ checkoutUrl: session.url });
  } catch (err) {
    logger.error({ err }, "Upgrade subscription error");
    res.status(500).json({ error: "Could not start checkout" });
  }
});

// ─── POST /api/subscription/portal ───────────────────────────────────────────
// Stripe customer portal for managing/canceling the subscription.
router.post("/portal", async (req, res) => {
  if (!requireStripe(res)) return;
  const baseUrl = requireAppBaseUrl(res);
  if (!baseUrl) return;
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);
    if (!sub.stripeCustomerId) {
      res.status(400).json({ error: "No billing account yet" });
      return;
    }
    const session = await getStripeClient().billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${baseUrl}/`,
    });
    res.json({ portalUrl: session.url });
  } catch (err) {
    logger.error({ err }, "Billing portal error");
    res.status(500).json({ error: "Could not open billing portal" });
  }
});

// ─── POST /api/subscription/sync ─────────────────────────────────────────────
// Client calls this after returning from checkout to refresh the local plan.
router.post("/sync", async (req, res) => {
  if (!requireStripe(res)) return;
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await syncPlanFromStripe(userId);
    res.json({
      subscription: {
        plan: sub.plan,
        status: sub.status,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      },
    });
  } catch (err) {
    logger.error({ err }, "Subscription sync error");
    res.status(500).json({ error: "Could not sync subscription" });
  }
});

// ─── POST /api/subscription/cancel ───────────────────────────────────────────
router.post("/cancel", async (req, res) => {
  if (!requireStripe(res)) return;
  try {
    const userId = (req as RequestWithUser).user.id;
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    if (!sub || sub.plan !== "pro") {
      res.status(400).json({ error: "No active Pro subscription to cancel" });
      return;
    }

    if (sub.stripeSubscriptionId) {
      // Real Stripe subscription: cancel at period end so the user keeps
      // what they paid for. The webhook flips the plan when it lapses.
      const updated = await getStripeClient().subscriptions.update(sub.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
      await db
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
        .where(eq(subscriptions.userId, userId));
      const periodEnd = updated.items.data[0]?.current_period_end;
      res.json({
        success: true,
        subscription: { plan: "pro", status: sub.status, cancelAtPeriodEnd: true },
        message: periodEnd
          ? `Subscription will cancel at the end of the current billing period (${new Date(periodEnd * 1000).toISOString().slice(0, 10)}).`
          : "Subscription will cancel at the end of the current billing period.",
      });
      return;
    }

    // Manually-activated Pro (no Stripe subscription): downgrade immediately.
    const [updated] = await db
      .update(subscriptions)
      .set({ plan: "free", status: "active", cancelAtPeriodEnd: false, updatedAt: new Date() })
      .where(eq(subscriptions.userId, userId))
      .returning();

    res.json({
      success: true,
      subscription: { plan: updated.plan, status: updated.status },
      message: "Subscription canceled. You are now on the Free plan.",
    });
  } catch (err) {
    logger.error({ err }, "Cancel subscription error");
    res.status(500).json({ error: "Could not cancel subscription" });
  }
});

// ─── POST /api/subscription/activate-pro ─────────────────────────────────────
// Admin-only endpoint: manually activate Pro (testing / manual upgrades).
// Requires ADMIN_SECRET to be set and matched via X-Admin-Secret header;
// when ADMIN_SECRET is unset the endpoint is hidden (404) entirely.
router.post("/activate-pro", async (req, res) => {
  const adminSecret = process.env.ADMIN_SECRET?.trim();
  const providedSecret = req.headers["x-admin-secret"];
  // Hash both sides to a fixed length before comparing — avoids leaking the
  // secret's length via the comparison and keeps timingSafeEqual valid.
  const hash = (s: string) => createHash("sha256").update(s).digest();
  if (
    !adminSecret ||
    typeof providedSecret !== "string" ||
    !timingSafeEqual(hash(providedSecret), hash(adminSecret))
  ) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  try {
    const userId = (req as RequestWithUser).user.id;
    await getOrCreateSubscription(userId);
    const [updated] = await db
      .update(subscriptions)
      .set({ plan: "pro", status: "active", updatedAt: new Date() })
      .where(eq(subscriptions.userId, userId))
      .returning();
    res.json({ subscription: updated });
  } catch (err) {
    logger.error({ err }, "Activate pro error");
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
