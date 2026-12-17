import Stripe from "stripe";

/**
 * Standard env-based Stripe integration.
 *
 * Required env vars (names only — set values in the deployment's env config):
 *   STRIPE_SECRET_KEY      secret/restricted API key
 *   STRIPE_WEBHOOK_SECRET  signing secret for POST /api/stripe/webhook
 *   STRIPE_PRICE_ID_PRO    price ID of the Pro subscription
 *
 * When STRIPE_SECRET_KEY is absent, billing endpoints return a graceful
 * 503 { error, code: "stripe_not_configured" } and the rest of the app
 * keeps working.
 */
export class StripeNotConfiguredError extends Error {
  readonly code = "stripe_not_configured";
  constructor(message = "Stripe is not configured") {
    super(message);
    this.name = "StripeNotConfiguredError";
  }
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function getStripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

export function getStripePriceIdPro(): string | null {
  return process.env.STRIPE_PRICE_ID_PRO?.trim() || null;
}

/** Body returned by billing endpoints when Stripe is not configured. */
export function stripeNotConfiguredBody(): { error: string; code: string } {
  return {
    error: "Billing is not configured yet. Please try again later.",
    code: "stripe_not_configured",
  };
}

let cachedClient: Stripe | null = null;
let cachedKey: string | null = null;

/**
 * Authenticated Stripe client from STRIPE_SECRET_KEY.
 * Cached per key value so a rotated key is picked up without a restart.
 * Throws StripeNotConfiguredError when the key is absent.
 */
export function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new StripeNotConfiguredError("STRIPE_SECRET_KEY is not set");
  }
  if (!cachedClient || cachedKey !== secretKey) {
    cachedClient = new Stripe(secretKey, {
      // Identify this integration in Stripe's logs/dashboard.
      appInfo: { name: "ProductIntel AI" },
      maxNetworkRetries: 2,
      timeout: 20_000,
    });
    cachedKey = secretKey;
  }
  return cachedClient;
}
