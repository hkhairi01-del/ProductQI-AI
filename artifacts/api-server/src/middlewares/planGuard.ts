import { and, eq, sql } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { db, subscriptions, usageLogs } from "@workspace/db";
import { logger } from "../lib/logger";
import type { RequestWithUser } from "../lib/auth";

export const FREE_DAILY_LIMIT = 10;
export const PRO_PRICE_USD = 29;

/**
 * Whether a local subscription row currently grants Pro.
 * Only active/trialing count (past_due/canceled do not), and a subscription
 * set to cancel at period end stops granting Pro once that period has ended
 * even if the deletion webhook was missed. Manually granted Pro rows have no
 * period end and stay Pro until downgraded.
 */
export function isProSubscription(sub: {
  plan: string;
  status: string;
  cancelAtPeriodEnd?: boolean | null;
  currentPeriodEnd?: Date | null;
}): boolean {
  if (sub.plan !== "pro") return false;
  if (sub.status !== "active" && sub.status !== "trialing") return false;
  if (
    sub.cancelAtPeriodEnd &&
    sub.currentPeriodEnd &&
    sub.currentPeriodEnd.getTime() <= Date.now()
  ) {
    return false;
  }
  return true;
}

/** UTC midnight tomorrow — when the free quota resets. */
function getResetTime(): string {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() + 1);
  t.setUTCHours(0, 0, 0, 0);
  return t.toISOString();
}

/** Get the user's subscription row, lazily creating a free one if missing. */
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
 * Middleware: blocks the request unless the user has an active Pro subscription.
 * Free users receive a structured 403 they can use to show a paywall.
 */
export async function requirePro(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);

    const isActivePro = isProSubscription(sub);
    if (!isActivePro) {
      res.status(403).json({
        error: "Pro subscription required",
        plan: sub.plan,
        upgradeRequired: true,
        message: "Upgrade to ProductIntel Pro to unlock this feature.",
        priceUsd: PRO_PRICE_USD,
      });
      return;
    }
    next();
  } catch (err) {
    logger.error({ err }, "requirePro middleware error");
    res.status(500).json({ error: "Could not verify subscription" });
  }
}

/**
 * Middleware: tracks daily AI analysis usage and enforces the free-plan limit.
 *
 * - Pro users: pass through immediately, no tracking.
 * - Free users: atomically increment the daily counter. If already at the
 *   limit the WHERE clause prevents the update and the empty result triggers
 *   a 429 response with an upgrade prompt.
 *
 * The atomic upsert prevents race conditions — two concurrent requests can't
 * both read 9 and both succeed when the limit is 10.
 */
export async function trackAnalysis(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = (req as RequestWithUser).user.id;
    const sub = await getOrCreateSubscription(userId);

    // Pro users bypass tracking entirely
    if (isProSubscription(sub)) {
      next();
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    // Atomic increment — only succeeds while count < FREE_DAILY_LIMIT
    const result = await db.execute(sql`
      INSERT INTO usage_logs (user_id, date, analysis_count, created_at, updated_at)
      VALUES (${userId}, ${today}::date, 1, NOW(), NOW())
      ON CONFLICT (user_id, date) DO UPDATE
        SET analysis_count = usage_logs.analysis_count + 1,
            updated_at     = NOW()
        WHERE usage_logs.analysis_count < ${FREE_DAILY_LIMIT}
      RETURNING analysis_count
    `);

    if (!result.rows.length) {
      // WHERE clause blocked the update → limit already reached
      const [row] = await db
        .select({ analysisCount: usageLogs.analysisCount })
        .from(usageLogs)
        .where(and(eq(usageLogs.userId, userId), eq(usageLogs.date, today)))
        .limit(1);

      res.status(429).json({
        error: "Daily AI analysis limit reached",
        plan: "free",
        limit: FREE_DAILY_LIMIT,
        used: row?.analysisCount ?? FREE_DAILY_LIMIT,
        upgradeRequired: true,
        message: `You have used all ${FREE_DAILY_LIMIT} AI analyses for today. Upgrade to Pro for unlimited access.`,
        resetAt: getResetTime(),
        priceUsd: PRO_PRICE_USD,
      });
      return;
    }

    // Refund the usage count if the AI service itself fails (5xx response).
    // This prevents free-tier quota from being burned when Gemini is rate-limited
    // or unavailable — the user's slot is only consumed for successful analyses.
    res.on("finish", () => {
      if (res.statusCode >= 500) {
        db.execute(sql`
          UPDATE usage_logs
          SET analysis_count = GREATEST(analysis_count - 1, 0),
              updated_at     = NOW()
          WHERE user_id = ${userId} AND date = ${today}::date
        `).catch((err) => logger.warn({ err }, "trackAnalysis: refund failed"));
      }
    });

    next();
  } catch (err) {
    logger.error({ err }, "trackAnalysis middleware error");
    // Fail open — don't block users on a middleware error
    next();
  }
}
