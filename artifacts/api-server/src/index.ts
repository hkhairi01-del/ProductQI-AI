import app from "./app";
import { logger } from "./lib/logger";
import { validateGeminiClient, isGeminiConfigured } from "./lib/gemini";
import { aiService } from "./lib/ai";
import { db, isDatabaseConfigured } from "@workspace/db";
import { sessions, emailVerifications, passwordResets } from "@workspace/db";
import { lt } from "drizzle-orm";

/**
 * Long-lived server entry (local development / non-serverless hosting).
 * On Vercel, serverless.ts is used instead — no listen(), no intervals,
 * no startup side effects there.
 */
const rawPort = process.env["PORT"];
const port = rawPort ? Number(rawPort) : 8080;

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/** Remove expired sessions, email verifications, and password reset tokens from the DB. */
async function cleanupExpiredTokens(): Promise<void> {
  if (!isDatabaseConfigured) return;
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

// ── AI provider status (non-blocking) ────────────────────────────────────────
// Primary provider is Muse (Meta Model API); Gemini is an optional
// fallback behind AI_PROVIDER=gemini. AI is explanation-only: product
// data routes work without it, explanation routes return structured 503s.
{
  const ai = aiService.info();
  if (ai.provider === "gemini" && isGeminiConfigured()) {
    validateGeminiClient().catch((err) => {
      logger.warn({ err }, "Gemini startup probe failed — AI routes will return 503");
    });
  } else if (!ai.configured) {
    logger.warn(
      { provider: ai.provider },
      "AI explanation provider is not configured — explanation routes will return 503 (product data unaffected)",
    );
  } else {
    logger.info({ provider: ai.provider, model: ai.model }, "AI explanation provider configured");
  }
}

if (!isDatabaseConfigured) {
  logger.warn("DATABASE_URL is not set — DB-backed routes will return 503");
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Periodic cleanup only makes sense in a long-lived process. On Vercel
  // (serverless.ts) there is no interval — expired tokens are rejected at
  // lookup time anyway; a cron can prune them later if desired.
  if (!process.env.VERCEL) {
    cleanupExpiredTokens();
    setInterval(cleanupExpiredTokens, 6 * 60 * 60 * 1000).unref();
  }
});
