import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@workspace/db";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const DB_CHECK_TIMEOUT_MS = 3_000;

/**
 * Public health check. Never hangs and never crashes the app shell:
 * - DATABASE_URL absent  → 200 { status: "ok", database: "not_configured" }
 *   (the deployment is up; the database simply is not provisioned yet)
 * - DATABASE_URL present → real SELECT 1 with a hard timeout;
 *   200 { status: "ok", database: "ok" } or 503 on failure/timeout.
 */
router.get("/healthz", async (_req, res) => {
  if (!isDatabaseConfigured) {
    res.json({ status: "ok", database: "not_configured" });
    return;
  }
  try {
    await Promise.race([
      db.execute(sql`SELECT 1`),
      new Promise<never>((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error("database health check timed out")),
          DB_CHECK_TIMEOUT_MS,
        );
        timer.unref?.();
      }),
    ]);
    res.json({ status: "ok", database: "ok" });
  } catch (err) {
    logger.error({ err }, "Health check: database unavailable");
    res.status(503).json({ status: "error", database: "unavailable", error: "Database unavailable" });
  }
});

export default router;
