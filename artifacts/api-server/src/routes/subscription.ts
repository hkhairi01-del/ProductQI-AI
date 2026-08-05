import { and, eq } from "drizzle-orm";
import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { db, subscriptions, usageLogs } from "@workspace/db";
import { requireAuth, type RequestWithUser } from "../lib/auth";
import { subscriptionLimiter } from "../middlewares/rateLimiter";
import { logger } from "../lib/logger";
import { FREE_DAILY_LIMIT, PRO_PRICE_USD } from "../middlewares/planGuard";

const router = Router();

// All subscription routes are rate-limited and require authentication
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

// ─── GET /api/subscription/me ─────────────────────────────────────────────────
router.get("/me", async (req, res) => {
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);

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

// ─── POST /api/subscription/upgrade ──────────────────────────────────────────
// Placeholder — swap the body of this route for Stripe checkout when integrated.
router.post("/upgrade", async (req, res) => {
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);

    if (sub.plan === "pro" && sub.status !== "canceled") {
      res.status(400).json({ error: "Already on Pro plan" });
      return;
    }

    // ── Stripe integration point ───────────────────────────────────────────
    // When Stripe is integrated:
    //   1. Create or retrieve a Stripe customer for this user.
    //   2. Create a checkout.Session with the Pro price ID and redirect URLs.
    //   3. Return { checkoutUrl: session.url } to the client.
    // ──────────────────────────────────────────────────────────────────────

    res.json({
      checkoutUrl: null,
      message: "Stripe billing is being integrated. Contact support@productintel.ai to upgrade.",
      planDetails: {
        name: "ProductIntel Pro",
        priceUsd: PRO_PRICE_USD,
        billingPeriod: "monthly",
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
    logger.error({ err }, "Upgrade subscription error");
    res.status(500).json({ error: "Could not process upgrade request" });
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

    // ── Stripe integration point ───────────────────────────────────────────
    // When Stripe is integrated:
    //   If sub.stripeSubscriptionId exists, call:
    //     await stripe.subscriptions.cancel(sub.stripeSubscriptionId)
    //   and update the record based on the Stripe response.
    // ──────────────────────────────────────────────────────────────────────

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
