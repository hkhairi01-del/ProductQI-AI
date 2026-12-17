import rateLimit from "express-rate-limit";

/**
 * Sign-in limiter: 10 attempts per 15 minutes per IP.
 * Successful requests are skipped so legitimate logins never count against the window.
 */
export const signinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Too many sign-in attempts — try again in 15 minutes." },
});

/**
 * Sign-up limiter: 5 new accounts per hour per IP.
 * Prevents mass account creation / enumeration at scale.
 */
export const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many accounts created from this IP — try again in an hour." },
});

/**
 * Password operation limiter: 5 requests per hour per IP.
 * Shared across forgot-password and reset-password.
 */
export const passwordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many password-reset requests — try again in an hour." },
});

/**
 * Email verification limiter: 20 attempts per 15 minutes per IP.
 * Prevents brute-force of verification tokens.
 */
export const verifyEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many verification attempts — try again in 15 minutes." },
});

/**
 * AI intelligence limiter: 60 requests per minute per IP.
 * Protects Gemini quota from unauthenticated or bulk abuse.
 */
export const intelligenceLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many AI requests — slow down and try again shortly." },
});

/**
 * OAuth limiter: 10 attempts per 15 minutes per IP.
 * Covers Google and Apple social sign-in routes.
 */
export const oauthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Too many OAuth attempts — try again in 15 minutes." },
});

/**
 * Conversations limiter: 60 requests per minute per IP.
 * Prevents conversation/message spam that could bloat the database.
 */
export const conversationsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests — slow down and try again shortly." },
});

/**
 * Subscription limiter: 20 requests per minute per IP.
 * Protects payment-related endpoints from abuse.
 */
export const subscriptionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many subscription requests — try again shortly." },
});

/**
 * Resend-verification limiter: 5 requests per hour per IP.
 * Prevents using the endpoint to email-bomb an address.
 */
export const resendVerificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many verification emails requested — try again in an hour." },
});
