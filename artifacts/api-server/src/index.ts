import app from "./app";
import { logger } from "./lib/logger";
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
