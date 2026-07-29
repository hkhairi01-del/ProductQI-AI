import { logger } from "./logger";

const isDev = process.env.NODE_ENV !== "production";

export async function sendVerificationEmail(to: string, token: string): Promise<void> {
  const link = `${process.env.APP_URL ?? `https://${process.env.REPLIT_DEV_DOMAIN}`}/verify-email?token=${token}`;

  if (isDev) {
    logger.info({ to, link, token }, "📧 [DEV] Email verification — use this token in the app");
  } else {
    // TODO: Plug in an SMTP provider (set SMTP_URL) or transactional email API
    logger.warn({ to }, "Email not sent — configure SMTP_URL for production email delivery");
  }
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<void> {
  const link = `${process.env.APP_URL ?? `https://${process.env.REPLIT_DEV_DOMAIN}`}/reset-password?token=${token}`;

  if (isDev) {
    logger.info({ to, link, token }, "📧 [DEV] Password reset — use this token in the app");
  } else {
    logger.warn({ to }, "Email not sent — configure SMTP_URL for production email delivery");
  }
}
