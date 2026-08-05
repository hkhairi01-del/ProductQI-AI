import { runMigrations } from "stripe-replit-sync";
import app from "./app";
import { getStripeSync } from "./stripeClient";
import { logger } from "./lib/logger";
import { validateGeminiClient, GeminiApiKeyError } from "./lib/gemini";
import { db } from "@workspace/db";
import { sessions, emailVerifications, passwordResets } from "@workspace/db";
import { lt } from "drizzle-orm";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/** Remove expired sessions, email verifications, and password reset tokens from the DB. */
async function cleanupExpiredTokens(): Promise<void> {
  try {
    const now = new Date();
    const [s, e, p] = await Promise.all([
      db.delete(sessions).where(lt(sessions.expiresAt, now)),
      db.delete(emailVerifications).where(lt(emailVerifications.expiresAt, now)),
      db.delete(passwordResets).where(lt(passwordResets.expiresAt, now)),
    ]);
    logger.info(
      { sessions: s.rowCount ?? 0, emailVerifications: e.rowCount ?? 0, passwordResets: p.rowCount ?? 0 },
      "Expired token cleanup complete",
    );
  } catch (err) {
    logger.warn({ err }, "Expired token cleanup failed — will retry next cycle");
  }
}

/**
 * Initialize Stripe: create the `stripe` schema, register the managed
 * webhook, and backfill existing Stripe data into the local database.
 * Failure is NON-fatal — the server starts normally; payment routes
 * return a 503 when Stripe is not configured, but all other routes work.
 */
async function initStripe(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL is not set — skipping Stripe initialization");
    return;
  }

  try {
    logger.info("Initializing Stripe schema...");
    await runMigrations({ databaseUrl });

    const stripeSync = await getStripeSync();

    const webhookBaseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    const webhookResult = (await stripeSync.findOrCreateManagedWebhook(
      `${webhookBaseUrl}/api/stripe/webhook`,
    )) as { webhook?: { url?: string } } | { url?: string } | undefined;
    const webhookUrl =
      (webhookResult as { webhook?: { url?: string } })?.webhook?.url ??
      (webhookResult as { url?: string })?.url ??
      "setup complete";
    logger.info({ webhook: webhookUrl }, "Stripe webhook configured");

    // Backfill runs in the background — the server can start serving immediately.
    stripeSync
      .syncBackfill({ object: "all" })
      .then(() => logger.info("Stripe data synced"))
      .catch((err) => logger.error({ err }, "Error syncing Stripe data"));
  } catch (err) {
    logger.warn(
      { err },
      "Stripe initialization skipped — connect Stripe via the Integrations tab to enable payments",
    );
  }
}

// ── Gemini validation ─────────────────────────────────────────────────────────
// Validate the Gemini key at startup. On auth failure, log ❌ clearly so the
// operator can fix the key — but keep the server running so auth, subscriptions,
// and other routes continue to work. AI routes return structured 503s when the
// client is unavailable, which is the correct "fail fast" behaviour for callers.
try {
  await validateGeminiClient();
} catch (err) {
  // GeminiApiKeyError logged with ❌ inside validateGeminiClient().
  // Non-AI routes must stay up, so we do NOT exit the process.
  if (!(err instanceof GeminiApiKeyError)) {
    logger.warn({ err }, "Gemini startup probe threw an unexpected error — AI routes will return 503");
  }
}

await initStripe();

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Run cleanup immediately, then every 6 hours
  cleanupExpiredTokens();
  setInterval(cleanupExpiredTokens, 6 * 60 * 60 * 1000);
});
