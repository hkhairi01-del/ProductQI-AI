import bcrypt from "bcryptjs";
import { createPublicKey, createVerify, randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { Router } from "express";
import { db, emailVerifications, passwordResets, sessions, users } from "@workspace/db";
import { sendPasswordResetEmail, sendVerificationEmail, sendWelcomeEmail } from "../lib/email";
import { omitPasswordHash, requireAuth, type RequestWithUser } from "../lib/auth";
import { logger } from "../lib/logger";
import { signinLimiter, signupLimiter, passwordLimiter, verifyEmailLimiter, oauthLimiter, resendVerificationLimiter } from "../middlewares/rateLimiter";
import { isDev } from "../lib/env";

const router = Router();
// isDev (lib/env) is true ONLY when NODE_ENV === "development", so
// verification/reset tokens are never returned by a production deployment
// with an unset or misspelled NODE_ENV.

// ─── Apple JWKS cache (avoid round-trip on every login) ───────────────────────
let _appleJwksKeys: Record<string, unknown>[] = [];
let _appleJwksFetchedAt = 0;
const APPLE_JWKS_TTL_MS = 60 * 60 * 1000; // refresh at most once per hour

async function getApplePublicKey(kid: string): Promise<ReturnType<typeof createPublicKey> | null> {
  const now = Date.now();
  if (_appleJwksKeys.length === 0 || now - _appleJwksFetchedAt > APPLE_JWKS_TTL_MS) {
    const res = await fetch("https://appleid.apple.com/auth/keys", {
      signal: AbortSignal.timeout(8_000), // 8-second timeout — prevents indefinite hang
    });
    if (!res.ok) throw new Error("Failed to fetch Apple JWKS");
    const { keys } = await res.json() as { keys: Record<string, unknown>[] };
    _appleJwksKeys = keys;
    _appleJwksFetchedAt = now;
  }
  const jwk = _appleJwksKeys.find((k) => k.kid === kid);
  if (!jwk) return null;
  return createPublicKey({ key: jwk, format: "jwk" });
}

const SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const VERIFY_MS = 24 * 60 * 60 * 1000;        // 24 hours
const RESET_MS = 60 * 60 * 1000;               // 1 hour

function token(): string {
  return randomUUID().replace(/-/g, "");
}

async function createSession(userId: number): Promise<string> {
  const t = token();
  await db.insert(sessions).values({ userId, token: t, expiresAt: new Date(Date.now() + SESSION_MS) });
  return t;
}

// ─── Sign Up ──────────────────────────────────────────────────────────────────
router.post("/signup", signupLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body as Record<string, string>;

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }

    const emailLower = email.toLowerCase().trim();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, emailLower)).limit(1);
    if (existing) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verificationToken = token();

    const [user] = await db.insert(users).values({
      email: emailLower,
      name: name?.trim().slice(0, 100) || null,
      passwordHash,
      provider: "local",
      emailVerified: false,
    }).returning();

    await db.insert(emailVerifications).values({
      userId: user.id,
      token: verificationToken,
      expiresAt: new Date(Date.now() + VERIFY_MS),
    });

    const verificationSent = await sendVerificationEmail(emailLower, verificationToken);
    // Fire-and-forget — welcome email failure must not block signup
    sendWelcomeEmail(emailLower, name?.trim() || null).catch((err) =>
      logger.warn({ err }, "Welcome email failed"),
    );

    const sessionToken = await createSession(user.id);

    res.status(201).json({
      user: omitPasswordHash(user),
      token: sessionToken,
      // Surface delivery failures so the client can prompt a resend instead
      // of the user silently waiting for an email that never arrives.
      verificationEmailSent: verificationSent,
      ...(isDev ? { verificationToken } : {}),
    });
  } catch (err) {
    logger.error({ err }, "Sign up error");
    res.status(500).json({ error: "Sign up failed" });
  }
});

// ─── Sign In ──────────────────────────────────────────────────────────────────
router.post("/signin", signinLimiter, async (req, res) => {
  try {
    const { email, password } = req.body as Record<string, string>;

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1);

    if (!user?.passwordHash) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const sessionToken = await createSession(user.id);
    res.json({ user: omitPasswordHash(user), token: sessionToken });
  } catch (err) {
    logger.error({ err }, "Sign in error");
    res.status(500).json({ error: "Sign in failed" });
  }
});

// ─── Sign Out ─────────────────────────────────────────────────────────────────
router.post("/signout", requireAuth, async (req, res) => {
  try {
    const { sessionToken } = req as RequestWithUser;
    await db.delete(sessions).where(eq(sessions.token, sessionToken));
    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Sign out error");
    res.status(500).json({ error: "Sign out failed" });
  }
});

// ─── Get Current User ─────────────────────────────────────────────────────────
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: (req as RequestWithUser).user });
});

// ─── Update Profile ───────────────────────────────────────────────────────────
router.put("/me", requireAuth, async (req, res) => {
  try {
    const { user } = req as RequestWithUser;
    const { name, avatarUrl } = req.body as Record<string, string | undefined>;

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name.trim().slice(0, 100) || null;
    if (avatarUrl !== undefined) updates.avatarUrl = (avatarUrl || null);

    const [updated] = await db.update(users).set(updates).where(eq(users.id, user.id)).returning();
    res.json({ user: omitPasswordHash(updated) });
  } catch (err) {
    logger.error({ err }, "Update profile error");
    res.status(500).json({ error: "Update failed" });
  }
});

// ─── Verify Email ─────────────────────────────────────────────────────────────
router.post("/verify-email", verifyEmailLimiter, async (req, res) => {
  try {
    const { token: t } = req.body as { token?: string };
    if (!t) {
      res.status(400).json({ error: "Token is required" });
      return;
    }

    const [verification] = await db
      .select()
      .from(emailVerifications)
      .where(and(eq(emailVerifications.token, t), eq(emailVerifications.used, false), gt(emailVerifications.expiresAt, new Date())))
      .limit(1);

    if (!verification) {
      res.status(400).json({ error: "Invalid or expired verification token" });
      return;
    }

    await db.update(emailVerifications).set({ used: true }).where(eq(emailVerifications.id, verification.id));
    const [user] = await db.update(users).set({ emailVerified: true, updatedAt: new Date() }).where(eq(users.id, verification.userId)).returning();

    res.json({ success: true, user: omitPasswordHash(user) });
  } catch (err) {
    logger.error({ err }, "Verify email error");
    res.status(500).json({ error: "Email verification failed" });
  }
});

// ─── Resend Verification ──────────────────────────────────────────────────────
router.post("/resend-verification", resendVerificationLimiter, requireAuth, async (req, res) => {
  try {
    const { user } = req as RequestWithUser;
    if (user.emailVerified) {
      res.status(400).json({ error: "Email already verified" });
      return;
    }

    const t = token();
    await db.insert(emailVerifications).values({ userId: user.id, token: t, expiresAt: new Date(Date.now() + VERIFY_MS) });
    const sent = await sendVerificationEmail(user.email, t);
    if (!sent) {
      res.status(502).json({ error: "Could not send verification email. Please try again later." });
      return;
    }

    res.json({ success: true, ...(isDev ? { verificationToken: t } : {}) });
  } catch (err) {
    logger.error({ err }, "Resend verification error");
    res.status(500).json({ error: "Failed to resend verification" });
  }
});

// ─── Forgot Password ──────────────────────────────────────────────────────────
router.post("/forgot-password", passwordLimiter, async (req, res) => {
  try {
    const { email } = req.body as { email?: string };
    if (!email) {
      res.status(400).json({ error: "Email is required" });
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1);

    // Always return success to prevent email enumeration
    if (!user || user.provider !== "local") {
      res.json({ success: true });
      return;
    }

    const t = token();
    await db.insert(passwordResets).values({ userId: user.id, token: t, expiresAt: new Date(Date.now() + RESET_MS) });
    await sendPasswordResetEmail(user.email, t);

    res.json({ success: true, ...(isDev ? { resetToken: t } : {}) });
  } catch (err) {
    logger.error({ err }, "Forgot password error");
    res.status(500).json({ error: "Failed to process request" });
  }
});

// ─── Reset Password ───────────────────────────────────────────────────────────
router.post("/reset-password", passwordLimiter, async (req, res) => {
  try {
    const { token: t, password } = req.body as Record<string, string>;

    if (!t || !password) {
      res.status(400).json({ error: "Token and password are required" });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }

    const [reset] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.token, t), eq(passwordResets.used, false), gt(passwordResets.expiresAt, new Date())))
      .limit(1);

    if (!reset) {
      res.status(400).json({ error: "Invalid or expired reset token" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await db.update(passwordResets).set({ used: true }).where(eq(passwordResets.id, reset.id));
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, reset.userId));
    await db.delete(sessions).where(eq(sessions.userId, reset.userId));

    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Reset password error");
    res.status(500).json({ error: "Password reset failed" });
  }
});

// ─── Change Password ──────────────────────────────────────────────────────────
router.post("/change-password", requireAuth, async (req, res) => {
  try {
    const { user } = req as RequestWithUser;
    const { currentPassword, newPassword } = req.body as Record<string, string>;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: "Both passwords are required" });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: "New password must be at least 8 characters" });
      return;
    }

    const [fullUser] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    if (!fullUser.passwordHash) {
      res.status(400).json({ error: "No password set for this account" });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, fullUser.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Current password is incorrect" });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, user.id));

    // Invalidate all OTHER sessions — keep the current one so the user stays logged in
    const { sessionToken } = req as RequestWithUser;
    await db.delete(sessions).where(
      and(eq(sessions.userId, user.id), sql`${sessions.token} != ${sessionToken}`)
    );

    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Change password error");
    res.status(500).json({ error: "Password change failed" });
  }
});

// ─── Delete Account ───────────────────────────────────────────────────────────
// Permanently deletes the user and all associated data (sessions, subscriptions,
// usage logs, conversations, messages) via DB-level cascades.
// Required for App Store / Play Store compliance.
router.delete("/account", requireAuth, async (req, res) => {
  try {
    const { user } = req as RequestWithUser;
    const { password } = req.body as { password?: string };

    const [fullUser] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    if (!fullUser) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    // Local accounts must confirm with their password; OAuth accounts have no
    // password, so possession of a valid session token is the confirmation.
    if (fullUser.provider === "local" && fullUser.passwordHash) {
      if (!password) {
        res.status(400).json({ error: "Password confirmation is required" });
        return;
      }
      const valid = await bcrypt.compare(password, fullUser.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Password is incorrect" });
        return;
      }
    }

    await db.delete(users).where(eq(users.id, user.id));
    logger.info({ userId: user.id }, "Account deleted by user request");
    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Delete account error");
    res.status(500).json({ error: "Account deletion failed" });
  }
});

// ─── Google OAuth ─────────────────────────────────────────────────────────────
router.post("/google", oauthLimiter, async (req, res) => {
  try {
    const { idToken } = req.body as { idToken?: string };
    if (!idToken) {
      res.status(400).json({ error: "idToken is required" });
      return;
    }

    const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!googleRes.ok) {
      res.status(401).json({ error: "Invalid Google token" });
      return;
    }

    const g = await googleRes.json() as {
      sub: string; email: string; name?: string;
      picture?: string; email_verified?: string | boolean;
      aud?: string;
    };

    if (!g.sub || !g.email) {
      res.status(401).json({ error: "Invalid Google token payload" });
      return;
    }

    // Verify the token was issued for this app's OAuth client
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (googleClientId && g.aud !== googleClientId) {
      res.status(401).json({ error: "Google token audience mismatch" });
      return;
    }

    const emailLower = g.email.toLowerCase();
    const emailVerified = g.email_verified === "true" || g.email_verified === true;

    let [user] = await db.select().from(users)
      .where(and(eq(users.provider, "google"), eq(users.providerAccountId, g.sub))).limit(1);

    if (!user) {
      const [emailUser] = await db.select().from(users).where(eq(users.email, emailLower)).limit(1);
      if (emailUser) {
        [user] = await db.update(users).set({
          provider: "google", providerAccountId: g.sub,
          emailVerified: emailUser.emailVerified || emailVerified,
          avatarUrl: emailUser.avatarUrl ?? g.picture ?? null,
          updatedAt: new Date(),
        }).where(eq(users.id, emailUser.id)).returning();
      } else {
        [user] = await db.insert(users).values({
          email: emailLower, name: g.name ?? null, avatarUrl: g.picture ?? null,
          emailVerified, provider: "google", providerAccountId: g.sub,
        }).returning();
      }
    }

    const sessionToken = await createSession(user.id);
    res.json({ user: omitPasswordHash(user), token: sessionToken });
  } catch (err) {
    logger.error({ err }, "Google sign in error");
    res.status(500).json({ error: "Google sign in failed" });
  }
});

// ─── Apple OAuth ──────────────────────────────────────────────────────────────
router.post("/apple", oauthLimiter, async (req, res) => {
  try {
    const { identityToken, fullName } = req.body as {
      identityToken?: string;
      fullName?: { givenName?: string; familyName?: string } | null;
    };

    if (!identityToken) {
      res.status(400).json({ error: "identityToken is required" });
      return;
    }

    const parts = identityToken.split(".");
    if (parts.length !== 3) {
      res.status(401).json({ error: "Invalid Apple token format" });
      return;
    }

    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString()) as { kid: string };
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString()) as {
      sub: string; email?: string; email_verified?: boolean | string;
      exp: number; iss: string; aud?: string | string[];
    };

    if (payload.exp < Math.floor(Date.now() / 1000)) {
      res.status(401).json({ error: "Apple token expired" });
      return;
    }
    if (payload.iss !== "https://appleid.apple.com") {
      res.status(401).json({ error: "Invalid Apple token issuer" });
      return;
    }

    // Verify the token was issued for this app's bundle ID
    const appleClientId = process.env.APPLE_CLIENT_ID;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (appleClientId && !aud.includes(appleClientId)) {
      res.status(401).json({ error: "Apple token audience mismatch" });
      return;
    }

    // Verify signature against Apple's JWKS (cached, refreshes at most once/hour)
    const publicKey = await getApplePublicKey(header.kid);
    if (!publicKey) {
      res.status(401).json({ error: "Apple signing key not found" });
      return;
    }
    const verifier = createVerify("SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    if (!verifier.verify(publicKey, Buffer.from(sigB64, "base64url"))) {
      res.status(401).json({ error: "Invalid Apple token signature" });
      return;
    }

    if (!payload.sub) {
      res.status(401).json({ error: "Missing Apple sub" });
      return;
    }

    const emailLower = payload.email?.toLowerCase();
    const emailVerified = payload.email_verified === true || payload.email_verified === "true";
    const displayName = fullName
      ? [fullName.givenName, fullName.familyName].filter(Boolean).join(" ") || null
      : null;

    let [user] = await db.select().from(users)
      .where(and(eq(users.provider, "apple"), eq(users.providerAccountId, payload.sub))).limit(1);

    if (!user) {
      if (emailLower) {
        const [emailUser] = await db.select().from(users).where(eq(users.email, emailLower)).limit(1);
        if (emailUser) {
          [user] = await db.update(users).set({
            provider: "apple", providerAccountId: payload.sub,
            emailVerified: emailUser.emailVerified || emailVerified,
            updatedAt: new Date(),
          }).where(eq(users.id, emailUser.id)).returning();
        } else {
          [user] = await db.insert(users).values({
            email: emailLower, name: displayName, emailVerified,
            provider: "apple", providerAccountId: payload.sub,
          }).returning();
        }
      } else {
        // Apple hides email after first sign-in — use private relay placeholder
        [user] = await db.insert(users).values({
          email: `${payload.sub}@privaterelay.appleid.com`,
          name: displayName, emailVerified: true,
          provider: "apple", providerAccountId: payload.sub,
        }).returning();
      }
    } else if (displayName && !user.name) {
      [user] = await db.update(users).set({ name: displayName, updatedAt: new Date() })
        .where(eq(users.id, user.id)).returning();
    }

    const sessionToken = await createSession(user.id);
    res.json({ user: omitPasswordHash(user), token: sessionToken });
  } catch (err) {
    logger.error({ err }, "Apple sign in error");
    res.status(500).json({ error: "Apple sign in failed" });
  }
});

export default router;
