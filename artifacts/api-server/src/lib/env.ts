/**
 * Shared environment helpers.
 *
 * Security rule: development behaviour (allow-all CORS, returning/logging
 * verification & reset tokens, verbose error messages) is enabled ONLY when
 * NODE_ENV is exactly "development". An unset or misspelled NODE_ENV in
 * production must never unlock dev behaviour.
 */
export const isDev = process.env.NODE_ENV === "development";
export const isProduction = process.env.NODE_ENV === "production";

/** Normalise a configured URL/host to an origin, or null when unusable. */
function toOrigin(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).origin;
  } catch {
    return null;
  }
}

/**
 * Public base URL of the deployed app (no trailing slash), used for Stripe
 * success/cancel/portal URLs and email verification/reset links.
 *
 * Resolution order: APP_URL, then Vercel's production URL, then the
 * per-deployment Vercel URL, then localhost in development only.
 * Returns null in production when nothing is configured — callers must fail
 * gracefully (503) rather than emit "https://undefined/..." links.
 */
export function getAppBaseUrl(): string | null {
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (appUrl) {
    return /^https?:\/\//i.test(appUrl) ? appUrl : `https://${appUrl}`;
  }
  const vercelProduction = toOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProduction) return vercelProduction;
  const vercelDeployment = toOrigin(process.env.VERCEL_URL);
  if (vercelDeployment) return vercelDeployment;
  if (isDev) return "http://localhost:8080";
  return null;
}

/**
 * Browser origins allowed by CORS in production. Fail-closed: when this list
 * is empty, cross-origin browser requests are denied (requests with no
 * Origin header — native apps, curl, server-to-server — are still allowed).
 * Extra origins can be added via CORS_ALLOWED_ORIGINS (comma-separated).
 */
export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  for (const raw of [
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
    ...(process.env.CORS_ALLOWED_ORIGINS?.split(",") ?? []),
  ]) {
    const origin = toOrigin(raw);
    if (origin) origins.add(origin);
  }
  return [...origins];
}
