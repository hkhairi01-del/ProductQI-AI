import app from "./app";

/**
 * Vercel Node function entry point.
 *
 * build.mjs bundles this file to the repo-root `api/index.mjs` (generated at
 * build time, git-ignored), which Vercel serves as a serverless function.
 * The Express app itself is the handler: it routes /api/* internally, so the
 * deployment needs a rewrite sending /api/:path* to this function (or the
 * function mounted at api/[...path] semantics via vercel.json rewrites).
 *
 * No listen(), no setInterval, no startup side effects here — those live in
 * index.ts for long-lived/local runs only.
 */
export const config = {
  // AI chat streaming and AI explanation generation can take a while.
  maxDuration: 60,
};

export default app;
