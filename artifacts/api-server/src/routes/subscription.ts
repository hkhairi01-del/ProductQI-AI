import { and, eq, sql } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { db, subscriptions, usageLogs } from "@workspace/db";
import { requireAuth, type RequestWithUser } from "../lib/auth";
import { subscriptionLimiter } from "../middlewares/rateLimiter";
import { logger } from "../lib/logger";
import { FREE_DAILY_LIMIT, PRO_PRICE_USD } from "../middlewares/planGuard";
import { getUncachableStripeClient } from "../stripeClient";

const router = Router();

/** Minimal HTML page shown in the browser after Stripe Checkout. */
function checkoutResultPage(success: boolean): string {
  const title = success ? "Payment complete" : "Checkout canceled";
  const body = success
    ? "Your ProductIntel Pro subscription is active. You can close this tab and return to the app."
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

type StripeSubRow = {
  id: string;
  status: string;
  cancel_at_period_end: boolean | null;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_end: string | null;
  price_id: string | null;
};

/**
 * Sync the user's local plan from the Stripe data mirrored into the
 * `stripe` schema by webhooks. Returns the fresh local subscription row.
 * No-ops (returns current row) when the user has no Stripe customer yet.
 */
async function syncPlanFromStripe(userId: number) {
  const sub = await getOrCreateSubscription(userId);
  if (!sub.stripeCustomerId) return sub;

  const result = await db.execute(sql`
    SELECT s.id, s.status, s.cancel_at_period_end,
           to_timestamp(s.current_period_start::bigint) AS current_period_start,
           to_timestamp(s.current_period_end::bigint) AS current_period_end,
           to_timestamp(NULLIF(s.trial_end::text, 'null')::bigint) AS trial_end,
           (SELECT e.item -> 'price' ->> 'id'
              FROM jsonb_array_elements(s.items -> 'data') AS e(item)
             LIMIT 1) AS price_id
      FROM stripe.subscriptions s
     WHERE s.customer = ${sub.stripeCustomerId}
     ORDER BY s.created DESC
     LIMIT 1
  `);
  const row = (result.rows?.[0] ?? null) as StripeSubRow | null;

  const isActive = row != null && (row.status === "active" || row.status === "trialing");
  const desired = {
    plan: isActive ? "pro" : "free",
    status: row
      ? (["active", "trialing", "past_due", "canceled"].includes(row.status) ? row.status : "canceled")
      : "active",
    stripeSubscriptionId: row?.id ?? null,
    stripePriceId: row?.price_id ?? null,
    currentPeriodStart: row?.current_period_start ? new Date(row.current_period_start) : null,
    currentPeriodEnd: row?.current_period_end ? new Date(row.current_period_end) : null,
    cancelAtPeriodEnd: row?.cancel_at_period_end ?? false,
    trialEndsAt: row?.trial_end ? new Date(row.trial_end) : null,
  };

  // Free users with no Stripe subscription keep status 'active' on the free plan.
  if (!row) {
    if (sub.plan === "free") return sub;
    desired.plan = "free";
    desired.status = "active";
  }

  const changed =
    sub.plan !== desired.plan ||
    sub.status !== desired.status ||
    sub.stripeSubscriptionId !== desired.stripeSubscriptionId ||
    sub.cancelAtPeriodEnd !== desired.cancelAtPeriodEnd ||
    (sub.currentPeriodEnd?.getTime() ?? null) !== (desired.currentPeriodEnd?.getTime() ?? null);
  if (!changed) return sub;

  const [updated] = await db
    .update(subscriptions)
    .set({ ...desired, updatedAt: new Date() })
    .where(eq(subscriptions.userId, userId))
    .returning();
  logger.info({ userId, plan: desired.plan, status: desired.status }, "Synced plan from Stripe");
  return updated ?? sub;
}

/** Look up the active Pro price IDs from the synced Stripe catalog. */
async function getProPrices(): Promise<{ id: string; unit_amount: number; currency: string; interval: string }[]> {
  const result = await db.execute(sql`
    SELECT pr.id, pr.unit_amount, pr.currency, pr.recurring ->> 'interval' AS interval
      FROM stripe.prices pr
      JOIN stripe.products p ON p.id = pr.product
     WHERE pr.active = true AND p.active = true AND p.metadata ->> 'plan' = 'pro'
     ORDER BY pr.unit_amount ASC
  `);
  return result.rows as { id: string; unit_amount: number; currency: string; interval: string }[];
}

// ─── GET /api/subscription/me ─────────────────────────────────────────────────
router.get("/me", async (req, res) => {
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

    const isPro = sub.plan === "pro" && sub.status !== "canceled";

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
        exportReports: isPro,
      },
    });
  } catch (err) {
    logger.error({ err }, "Get subscription error");
    res.status(500).json({ error: "Could not fetch subscription" });
  }
});

// ─── GET /api/subscription/plans ─────────────────────────────────────────────
// Lists the Pro plan prices from the synced Stripe catalog.
router.get("/plans", async (_req, res) => {
  try {
    const prices = await getProPrices();
    res.json({
      plans: prices.map((p) => ({
        priceId: p.id,
        amount: p.unit_amount,
        currency: p.currency,
        interval: p.interval,
      })),
      planDetails: {
        name: "ProductIntel Pro",
        priceUsd: PRO_PRICE_USD,
        features: [
          "Unlimited AI analyses per day",
          "Daily AI Picks",
          "Ads Intelligence",
          "Competitor Analysis",
          "Export reports (CSV, PDF)",
          "Priority support",
        ],
      },
    });
  } catch (err) {
    logger.error({ err }, "List plans error");
    res.status(500).json({ error: "Could not fetch plans" });
  }
});

// ─── POST /api/subscription/upgrade ──────────────────────────────────────────
// Creates a real Stripe Checkout session for the Pro plan.
// Body: { interval?: 'month' | 'year' } (defaults to month)
router.post("/upgrade", async (req, res) => {
  try {
    const userId = (req as RequestWithUser).user.id;
    const email = (req as RequestWithUser).user.email;
    const sub = await syncPlanFromStripe(userId);

    if (sub.plan === "pro" && (sub.status === "active" || sub.status === "trialing")) {
      res.status(400).json({ error: "Already on Pro plan" });
      return;
    }

    const interval = req.body?.interval === "year" ? "year" : "month";
    const prices = await getProPrices();
    const price = prices.find((p) => p.interval === interval) ?? prices[0];
    if (!price) {
      logger.error("No active Pro price found in Stripe catalog");
      res.status(503).json({ error: "Billing is not configured yet. Please try again later." });
      return;
    }

    const stripe = await getUncachableStripeClient();

    // Create or reuse the Stripe customer
    let customerId = sub.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email,
        metadata: { userId: String(userId) },
      });
      customerId = customer.id;
      await db
        .update(subscriptions)
        .set({ stripeCustomerId: customerId, updatedAt: new Date() })
        .where(eq(subscriptions.userId, userId));
    }

    const baseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: price.id, quantity: 1 }],
      success_url: `${baseUrl}/api/subscription/checkout/success`,
      cancel_url: `${baseUrl}/api/subscription/checkout/cancel`,
      metadata: { userId: String(userId) },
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
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);
    if (!sub.stripeCustomerId) {
      res.status(400).json({ error: "No billing account yet" });
      return;
    }
    const stripe = await getUncachableStripeClient();
    const baseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${baseUrl}/api/subscription/checkout/success`,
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
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await syncPlanFromStripe(userId);
    res.json({ subscription: { plan: sub.plan, status: sub.status, cancelAtPeriodEnd: sub.cancelAtPeriodEnd } });
  } catch (err) {
    logger.error({ err }, "Subscription sync error");
    res.status(500).json({ error: "Could not sync subscription" });
  }
});

// ─── POST /api/subscription/cancel ───────────────────────────────────────────
router.post("/cancel", async (req, res) => {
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
      // what they paid for. Webhooks + sync flip the plan when it lapses.
      const stripe = await getUncachableStripeClient();
      const updated = await stripe.subscriptions.update(sub.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
      await db
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
        .where(eq(subscriptions.userId, userId));
      res.json({
        success: true,
        subscription: { plan: "pro", status: sub.status, cancelAtPeriodEnd: true },
        message: `Subscription will cancel at the end of the current billing period (${new Date(updated.items.data[0]?.current_period_end ? updated.items.data[0].current_period_end * 1000 : Date.now()).toISOString().slice(0, 10)}).`,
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
// Requires the ADMIN_SECRET env var to be set and matched via X-Admin-Secret header.
router.post("/activate-pro", async (req, res) => {
  const adminSecret = process.env.ADMIN_SECRET;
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
    const [updated] = await db
      .update(subscriptions)
      .set({ plan: "pro", status: "active", updatedAt: new Date() })
      .where(eq(subscriptions.userId, userId))
      .returning();

    if (!updated) {
      const [created] = await db
        .insert(subscriptions)
        .values({ userId, plan: "pro", status: "active" })
        .returning();
      res.json({ subscription: created });
      return;
    }

    res.json({ subscription: updated });
  } catch (err) {
    logger.error({ err }, "Activate pro error");
    res.status(500).json({ error: "Failed" });
  }
});

export default router;
