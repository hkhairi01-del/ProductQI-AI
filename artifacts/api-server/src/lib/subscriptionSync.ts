import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db, subscriptions } from "@workspace/db";
import { logger } from "./logger";

/**
 * Maps a Stripe Subscription object onto the local `subscriptions` row.
 * Shared by the webhook handler (source of truth) and the lazy sync in
 * GET /subscription/me + POST /subscription/sync (self-healing if a webhook
 * was missed). Writes are plain state assignments, so replaying the same
 * event/object is idempotent.
 */

type LocalSubscription = typeof subscriptions.$inferSelect;

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function dateOf(unixSeconds: number | null | undefined): Date | null {
  return unixSeconds ? new Date(unixSeconds * 1000) : null;
}

/** Normalise Stripe's status vocabulary to the local schema's. */
function localStatus(stripeStatus: Stripe.Subscription.Status): string {
  switch (stripeStatus) {
    case "active":
    case "trialing":
    case "past_due":
    case "canceled":
      return stripeStatus;
    case "unpaid":
      return "past_due";
    case "incomplete":
    case "incomplete_expired":
    case "paused":
    default:
      return "canceled";
  }
}

export function isActiveStripeStatus(status: Stripe.Subscription.Status): boolean {
  return status === "active" || status === "trialing";
}

/** userId we stamped into Stripe metadata at checkout/customer creation. */
export function userIdFromMetadata(
  metadata: Stripe.Metadata | null | undefined,
): number | null {
  const raw = metadata?.["userId"];
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

async function findLocalRow(
  userId: number | null,
  stripeCustomerId: string | null,
  stripeSubscriptionId: string | null,
): Promise<LocalSubscription | null> {
  if (userId != null) {
    const [row] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);
    if (row) return row;
  }
  if (stripeCustomerId) {
    const [row] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.stripeCustomerId, stripeCustomerId))
      .limit(1);
    if (row) return row;
  }
  if (stripeSubscriptionId) {
    const [row] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId))
      .limit(1);
    if (row) return row;
  }
  return null;
}

/**
 * Apply a Stripe subscription's state to the local row (creating the row
 * when we know the userId and none exists yet). Returns the updated row, or
 * null when the subscription cannot be matched to a local user.
 */
export async function applyStripeSubscription(
  stripeSub: Stripe.Subscription,
  userIdHint?: number | null,
): Promise<LocalSubscription | null> {
  const stripeCustomerId = idOf(stripeSub.customer);
  const userId = userIdHint ?? userIdFromMetadata(stripeSub.metadata);

  // Current Stripe API versions carry the billing period on the item, not
  // the subscription; fall back to the legacy fields for older versions.
  const item = stripeSub.items?.data?.[0];
  const legacy = stripeSub as unknown as {
    current_period_start?: number;
    current_period_end?: number;
  };

  const fields = {
    plan: isActiveStripeStatus(stripeSub.status) ? "pro" : "free",
    status: localStatus(stripeSub.status),
    stripeCustomerId,
    stripeSubscriptionId: stripeSub.id,
    stripePriceId: item?.price?.id ?? null,
    currentPeriodStart: dateOf(item?.current_period_start ?? legacy.current_period_start),
    currentPeriodEnd: dateOf(item?.current_period_end ?? legacy.current_period_end),
    cancelAtPeriodEnd: stripeSub.cancel_at_period_end ?? false,
    trialEndsAt: dateOf(stripeSub.trial_end),
    updatedAt: new Date(),
  };

  const existing = await findLocalRow(userId, stripeCustomerId, stripeSub.id);
  if (existing) {
    const [updated] = await db
      .update(subscriptions)
      .set(fields)
      .where(eq(subscriptions.id, existing.id))
      .returning();
    logger.info(
      { userId: existing.userId, plan: fields.plan, status: fields.status },
      "Synced local subscription from Stripe",
    );
    return updated ?? existing;
  }

  if (userId == null) {
    logger.warn(
      { stripeSubscriptionId: stripeSub.id },
      "Stripe subscription has no matching local user — skipping sync",
    );
    return null;
  }

  // No local row yet (e.g. webhook arrived before first /subscription/me).
  // Insert may fail on the users FK if the account was deleted meanwhile.
  try {
    const [created] = await db
      .insert(subscriptions)
      .values({ userId, ...fields })
      .onConflictDoUpdate({ target: subscriptions.userId, set: fields })
      .returning();
    return created ?? null;
  } catch (err) {
    logger.warn({ err, userId }, "Could not create local subscription row from Stripe");
    return null;
  }
}
