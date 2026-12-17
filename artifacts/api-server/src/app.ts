import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { isDatabaseConfigured } from "@workspace/db";
import router from "./routes";
import { logger } from "./lib/logger";
import { getAllowedOrigins, isDev } from "./lib/env";
import { WebhookHandlers, DatabaseNotConfiguredError } from "./webhookHandlers";
import { StripeNotConfiguredError, stripeNotConfiguredBody } from "./stripeClient";

const app: Express = express();

// On Vercel the function sits behind exactly one proxy hop (Vercel's edge
// appends the client IP to X-Forwarded-For), so trusting 1 hop gives
// express-rate-limit the real client IP without allowing XFF spoofing.
// Locally there is no proxy and the header is simply absent.
app.set("trust proxy", 1);

// Security headers — applied before any route handlers
app.use(
  helmet({
    // Allow SSE streams through CSP
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: false,
    // API is consumed cross-origin by the Expo mobile app; allow cross-origin reads
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // Allow cross-origin opener for SSE/streaming responses
    crossOriginOpenerPolicy: false,
  }),
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(
  cors({
    origin: (origin, callback) => {
      // No origin = native mobile client, curl, server-to-server — allow
      if (!origin) return callback(null, true);
      // Development only (NODE_ENV === "development"): allow all origins
      if (isDev) return callback(null, true);
      // Production: fail closed. Only APP_URL / Vercel deployment origins
      // (plus CORS_ALLOWED_ORIGINS) are allowed; an empty allowlist denies
      // every cross-origin browser request instead of allowing all.
      const allowed = getAllowedOrigins();
      return callback(null, allowed.includes(origin));
    },
    credentials: true,
  }),
);

// ── Stripe webhook — MUST be registered before express.json() ────────────────
// Stripe signature verification needs the raw request body as a Buffer.
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      res.status(400).json({ error: "Missing stripe-signature" });
      return;
    }
    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;
      if (!Buffer.isBuffer(req.body)) {
        logger.error("Stripe webhook: req.body is not a Buffer — check middleware order");
        res.status(500).json({ error: "Webhook processing error" });
        return;
      }
      await WebhookHandlers.processWebhook(req.body as Buffer, sig as string);
      res.status(200).json({ received: true });
    } catch (err) {
      if (err instanceof StripeNotConfiguredError) {
        logger.warn("Stripe webhook received but Stripe is not configured");
        res.status(503).json(stripeNotConfiguredBody());
        return;
      }
      if (err instanceof DatabaseNotConfiguredError) {
        // 503 so Stripe retries once the database is provisioned.
        logger.warn("Stripe webhook received but database is not configured");
        res.status(503).json({
          error: "Database is not configured yet. Please try again later.",
          code: "database_not_configured",
        });
        return;
      }
      // Signature verification failures land here — 400, no detail leaked.
      logger.error({ err }, "Stripe webhook error");
      res.status(400).json({ error: "Webhook processing error" });
    }
  },
);

// Limit request body size to prevent large-body DoS attacks
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ── Database gate ────────────────────────────────────────────────────────────
// When DATABASE_URL is absent the app shell must still load: health, the
// Stripe webhook (which 503s itself so Stripe retries) and the static
// checkout result pages stay reachable; every DB-backed route returns a
// structured 503 instead of hanging on a connection attempt.
const DB_EXEMPT_PATHS = new Set([
  "/api/healthz",
  "/api/stripe/webhook",
  "/api/subscription/checkout/success",
  "/api/subscription/checkout/cancel",
  // Real-data read routes work without a database (direct source fetch
  // + in-memory cache; honest empty when no source is configured).
  // Auth/Pro/usage-tracked intelligence routes still need the DB.
  "/api/intelligence/sources",
  "/api/intelligence/products/trending",
  "/api/intelligence/products/search",
  "/api/intelligence/dashboard-stats",
  "/api/intelligence/ads",
  "/api/intelligence/competitors",
]);
app.use((req: Request, res: Response, next: NextFunction) => {
  if (isDatabaseConfigured || DB_EXEMPT_PATHS.has(req.path)) {
    next();
    return;
  }
  res.status(503).json({
    error: "Database is not configured yet. Please try again later.",
    code: "database_not_configured",
  });
});

app.use("/api", router);

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not Found" });
});

// ── Centralised error handler ─────────────────────────────────────────────────
// Must have four parameters so Express recognises it as an error handler.
// Raw err.message is only exposed in development; production responses get a
// generic message so upstream/internal detail never leaks to clients.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    (err as { status?: number; statusCode?: number }).status ??
    (err as { statusCode?: number }).statusCode ??
    500;
  logger.error({ err }, "Unhandled error");
  if (!res.headersSent) {
    const message = isDev
      ? err instanceof Error
        ? err.message
        : "Internal Server Error"
      : status >= 500
        ? "Internal Server Error"
        : status === 413
          ? "Payload Too Large"
          : status === 404
            ? "Not Found"
            : "Bad Request";
    res.status(status).json({ error: message });
  }
});

export default app;
