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
