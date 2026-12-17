import type Stripe from "stripe";
import { isDatabaseConfigured } from "@workspace/db";
import {
  getStripeClient,
  getStripeWebhookSecret,
  StripeNotConfiguredError,
} from "./stripeClient";
import { applyStripeSubscription, userIdFromMetadata } from "./lib/subscriptionSync";
import { logger } from "./lib/logger";

/** Thrown when a webhook cannot be applied because the DB is not provisioned. */
export class DatabaseNotConfiguredError extends Error {
  readonly code = "database_not_configured";
  constructor() {
    super("DATABASE_URL is not set");
    this.name = "DatabaseNotConfiguredError";
  }
}

/**
 * Stripe webhook processing with standard signature verification
 * (STRIPE_WEBHOOK_SECRET). Verified events update the local `subscriptions`
 * table directly — the webhook is the source of truth for plan changes.
 *
 * Register the endpoint in the Stripe Dashboard pointing at
 *   https://<APP_URL>/api/stripe/webhook
 * with at least: checkout.session.completed,
 * customer.subscription.created/updated/deleted.
 */
export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        "STRIPE WEBHOOK ERROR: Payload must be a Buffer. " +
          "Received type: " +
          typeof payload +
          ". This usually means express.json() parsed the body before " +
          "reaching this handler. Ensure the webhook route is registered " +
          "BEFORE app.use(express.json()).",
      );
    }

    // Throws StripeNotConfiguredError when STRIPE_SECRET_KEY is absent.
    const stripe = getStripeClient();
    const webhookSecret = getStripeWebhookSecret();
    if (!webhookSecret) {
      throw new StripeNotConfiguredError("STRIPE_WEBHOOK_SECRET is not set");
    }
    if (!isDatabaseConfigured) {
      // 503 so Stripe retries later once the database is provisioned.
      throw new DatabaseNotConfiguredError();
    }

    // Throws on signature mismatch / stale timestamp — caller returns 400.
    const event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId =
          userIdFromMetadata(session.metadata) ??
          (session.client_reference_id
            ? Number.parseInt(session.client_reference_id, 10) || null
            : null);
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id;
        if (subscriptionId) {
          const stripeSub = await stripe.subscriptions.retrieve(subscriptionId);
          await applyStripeSubscription(stripeSub, userId);
        } else {
          logger.info(
            { sessionId: session.id },
            "Checkout completed without a subscription — nothing to sync",
          );
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const stripeSub = event.data.object as Stripe.Subscription;
        await applyStripeSubscription(stripeSub);
        break;
      }

      default:
        logger.debug({ type: event.type }, "Ignoring unhandled Stripe webhook event");
    }
  }
}
