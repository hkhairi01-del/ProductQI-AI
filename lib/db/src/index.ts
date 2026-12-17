import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL?.trim() || undefined;

/**
 * True when DATABASE_URL is set. Importing this module must never throw:
 * the app shell and health route have to load on a deployment where the
 * database has not been provisioned yet, and DB-backed routes fail
 * gracefully (503) instead of crashing the whole function at import time.
 */
export const isDatabaseConfigured = Boolean(connectionString);

/**
 * Enable SSL only when the connection string asks for it (sslmode present
 * and not "disable") — e.g. Neon/Supabase pooled URLs carry
 * ?sslmode=require. Plain local URLs (no sslmode) stay non-SSL so local
 * development keeps working. verify-ca/verify-full keep certificate
 * verification on; require/prefer accept the provider's certificate chain
 * as-is, which is what hosted Postgres endpoints expect.
 */
function sslConfig(url: string | undefined): { rejectUnauthorized: boolean } | undefined {
  if (!url) return undefined;
  let sslmode: string | null = null;
  try {
    sslmode = new URL(url).searchParams.get("sslmode");
  } catch {
    return undefined;
  }
  if (!sslmode || sslmode === "disable") return undefined;
  return { rejectUnauthorized: sslmode.startsWith("verify") };
}

// Serverless-suitable pool: many short-lived function instances may each
// hold a pool, so keep it tiny (use a pooled DATABASE_URL endpoint, e.g.
// Neon's -pooler host) and time out fast instead of hanging a request.
const poolMax = process.env.VERCEL ? 1 : 3;

export const pool = new Pool({
  // Dummy loopback target when unconfigured: constructing the pool does not
  // connect, and callers gate on isDatabaseConfigured before querying.
  connectionString: connectionString ?? "postgresql://127.0.0.1:5432/database_not_configured",
  max: poolMax,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 5_000,
  allowExitOnIdle: true,
  ssl: sslConfig(connectionString),
});

// An idle client erroring (e.g. provider drops the connection) must not
// crash the process/function via an unhandled 'error' event on the pool.
pool.on("error", (err) => {
  console.error("Unexpected idle database client error:", err.message);
});

export const db = drizzle(pool, { schema });

export * from "./schema";
