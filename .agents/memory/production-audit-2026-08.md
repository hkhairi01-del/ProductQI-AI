---
name: Production readiness audit (Aug 2026)
description: Durable outcomes and open gaps from the full ProductIntel AI production audit
---

## Fixed and verified
- Account deletion: DELETE /api/auth/account (password-confirmed for local accounts, session possession for OAuth), DB cascades purge all data. Mobile Danger Zone UI in profile.tsx.
- Admin secret check hashes both sides with sha256 before timingSafeEqual (no length leak).
- Email delivery is honest: sendEmail returns boolean with 10s timeout; signup returns `verificationEmailSent`; resend-verification 502s on failure.
- AI endpoints validate input: recommendation body sanitized/bounded, chat history shape-validated and capped.
- Fallback payloads carry `isSampleData: true`.
- dev-login credentials come from EXPO_PUBLIC_DEV_LOGIN_EMAIL/PASSWORD env vars only.
- subscriptionLimiter mounted on all subscription routes.

## Known remaining gaps (follow-up tasks proposed)
- No real payments — upgrade is a dead-end until Stripe/RevenueCat is integrated (user account needed).
- i18n: ar/es/fr missing many keys; no RTL for Arabic; some hardcoded English strings.
- Mobile does not yet surface `isSampleData` or `verificationEmailSent` to users.

**Why:** Resend test sender (`onboarding@resend.dev`) can only deliver to the Resend account owner — `verificationEmailSent: false` for other recipients is expected until a verified domain is configured.
