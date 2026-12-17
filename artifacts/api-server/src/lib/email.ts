import { logger } from "./logger";
import { getAppBaseUrl, isDev } from "./env";

// isDev (lib/env) is true ONLY when NODE_ENV === "development", so
// verification/reset links and tokens are never logged in production.

// Sender shown in the From header.
// Resend only allows sending from addresses on domains you have verified.
// Free-email providers (Gmail, Yahoo, etc.) are blocked by Resend.
// Falls back to Resend's built-in test sender when RESEND_FROM_EMAIL is absent
// or set to a known free-email domain.
const FREE_EMAIL_DOMAINS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "me.com"];

function resolveFromEmail(): string {
  const raw = process.env.RESEND_FROM_EMAIL;
  if (raw) {
    // Extract the domain from "Name <addr@domain>" or "addr@domain"
    const match = raw.match(/@([\w.-]+)>/i) ?? raw.match(/@([\w.-]+)/i);
    const domain = match?.[1]?.toLowerCase() ?? "";
    if (FREE_EMAIL_DOMAINS.includes(domain)) {
      logger.warn(
        { configured: raw, domain },
        "RESEND_FROM_EMAIL uses a free-email domain which Resend blocks as a sender. " +
          "Falling back to onboarding@resend.dev. " +
          "Set RESEND_FROM_EMAIL to an address on a domain you have verified in Resend.",
      );
      return "ProductIntel AI <onboarding@resend.dev>";
    }
    return raw;
  }
  logger.warn(
    "RESEND_FROM_EMAIL is not set — falling back to Resend's test sender " +
      "(onboarding@resend.dev), which only delivers to the Resend account " +
      "owner. Set RESEND_FROM_EMAIL to an address on a verified domain " +
      "before inviting real users.",
  );
  return "ProductIntel AI <onboarding@resend.dev>";
}

const FROM_EMAIL = resolveFromEmail();

/** True when RESEND_API_KEY is set (email sends fail gracefully when false). */
export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/**
 * Base URL for verification / password-reset links: APP_URL, else the
 * Vercel deployment URL, else localhost in development only (lib/env).
 * When nothing is configured in production, log loudly and use a relative
 * path rather than emitting an "https://undefined/..." link.
 */
function appBaseUrl(): string {
  const base = getAppBaseUrl();
  if (!base) {
    logger.error(
      "APP_URL is not set and no Vercel URL is available — email links will be relative and unusable. Set APP_URL.",
    );
    return "";
  }
  return base;
}

// ─── Core send helper ─────────────────────────────────────────────────────────

/** Returns true if the email was accepted for delivery, false otherwise. */
async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    logger.error(
      { to, subject },
      "RESEND_API_KEY not set — email NOT delivered",
    );
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      logger.error(
        { to, subject, status: res.status, body: text },
        "Resend delivery failed",
      );
      return false;
    }

    logger.info({ to, subject }, "Email sent via Resend");
    return true;
  } catch (err) {
    logger.error({ err, to, subject }, "Email send failed — network error");
    return false;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function sendVerificationEmail(
  to: string,
  emailToken: string,
): Promise<boolean> {
  const link = `${appBaseUrl()}/verify-email?token=${emailToken}`;
  if (isDev) {
    logger.info({ to, link, token: emailToken }, "📧 [DEV] Email verification link");
  }
  return sendEmail(to, "Verify your ProductIntel AI email", verificationTemplate(link));
}

export async function sendPasswordResetEmail(
  to: string,
  resetToken: string,
): Promise<boolean> {
  const link = `${appBaseUrl()}/reset-password?token=${resetToken}`;
  if (isDev) {
    logger.info({ to, link, token: resetToken }, "📧 [DEV] Password reset link");
  }
  return sendEmail(to, "Reset your ProductIntel AI password", passwordResetTemplate(link));
}

export async function sendWelcomeEmail(
  to: string,
  name?: string | null,
): Promise<boolean> {
  return sendEmail(to, "Welcome to ProductIntel AI 🎉", welcomeTemplate(name));
}

// ─── HTML Templates ───────────────────────────────────────────────────────────

function base(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background: #0f0f0f; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #1a1a1a; border-radius: 12px; overflow: hidden; border: 1px solid #2a2a2a; }
    .header { background: linear-gradient(135deg, #6c47ff 0%, #a855f7 100%); padding: 32px 40px; }
    .header h1 { margin: 0; color: #fff; font-size: 22px; font-weight: 700; letter-spacing: -0.3px; }
    .body { padding: 32px 40px; color: #d1d1d1; font-size: 15px; line-height: 1.6; }
    .body p { margin: 0 0 16px; }
    .btn { display: inline-block; margin: 8px 0 24px; padding: 14px 28px; background: #6c47ff; color: #fff !important; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; }
    .footer { padding: 20px 40px; border-top: 1px solid #2a2a2a; color: #555; font-size: 12px; }
    .footer a { color: #6c47ff; text-decoration: none; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header"><h1>ProductIntel AI</h1></div>
    <div class="body">${body}</div>
    <div class="footer">
      You're receiving this because you signed up for ProductIntel AI.
      If you didn't, you can safely ignore this email.
    </div>
  </div>
</body>
</html>`;
}

function verificationTemplate(link: string): string {
  return base("Verify your email", `
    <p>Thanks for joining ProductIntel AI! Please verify your email address to unlock all features.</p>
    <a class="btn" href="${link}">Verify Email Address</a>
    <p>This link expires in 24 hours. If you didn't create an account, you can safely ignore this email.</p>
    <p style="font-size:13px;color:#555;">Or copy this link into your browser:<br/>
    <a href="${link}" style="color:#6c47ff;word-break:break-all;">${link}</a></p>
  `);
}

function passwordResetTemplate(link: string): string {
  return base("Reset your password", `
    <p>We received a request to reset your ProductIntel AI password.</p>
    <a class="btn" href="${link}">Reset Password</a>
    <p>This link expires in 1 hour. If you didn't request a reset, you can safely ignore this email — your password will not change.</p>
    <p style="font-size:13px;color:#555;">Or copy this link into your browser:<br/>
    <a href="${link}" style="color:#6c47ff;word-break:break-all;">${link}</a></p>
  `);
}

/** Escape user-supplied strings before embedding them in HTML email bodies. */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function welcomeTemplate(name?: string | null): string {
  const safeName = name ? escapeHtml(name) : null;
  const greeting = safeName ? `Hi ${safeName},` : "Welcome!";
  return base("Welcome to ProductIntel AI 🎉", `
    <p>${greeting}</p>

    <p>Your account is ready. ProductIntel AI helps you discover winning dropshipping products, analyze ad creatives, and stay ahead of market trends — all powered by AI.</p>
    <p><strong>What you can do:</strong></p>
    <ul style="padding-left:20px;margin:0 0 20px;">
      <li style="margin-bottom:8px;">🔍 Discover trending products with AI-generated estimates</li>
      <li style="margin-bottom:8px;">📈 Analyze top-performing ad creatives</li>
      <li style="margin-bottom:8px;">🤖 Get AI-powered product intelligence</li>
      <li style="margin-bottom:8px;">📊 Track market trends in your niche</li>
    </ul>
    <p>Open the app to get started.</p>
  `);
}
