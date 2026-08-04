# ProductIntel AI

AI-powered dropshipping product intelligence platform. Discovers trending products, analyzes competitor stores and ad creatives, and generates market insights — all powered by Gemini AI. Email/password authentication with a custom Express backend.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/mobile run dev` — run the Expo mobile app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- **API:** Express 5, bcryptjs (password hashing), Drizzle ORM, PostgreSQL
- **AI:** Gemini 2.0 Flash via `@google/genai`
- **Mobile:** Expo 54, React Native 0.81, Expo Router v6, Firebase Auth (social sign-in only)
- **Email:** Resend (transactional)
- **Auth:** Custom token-based sessions (not cookies/JWT) stored in `sessions` table
- **Validation:** Zod v4, drizzle-zod
- **Build:** esbuild (API), Metro (mobile)

## Where things live

- `artifacts/api-server/src/routes/` — Express route handlers (auth, intelligence, subscription, conversations, health)
- `artifacts/api-server/src/lib/gemini.ts` — Gemini AI client, JSON generation, in-memory cache
- `artifacts/api-server/src/lib/email.ts` — Resend email delivery (verification, password reset, welcome)
- `artifacts/api-server/src/middlewares/planGuard.ts` — Free/Pro plan enforcement, daily usage tracking
- `artifacts/mobile/context/AuthContext.tsx` — Primary auth (email/password via custom backend)
- `artifacts/mobile/context/FirebaseAuthContext.tsx` — Social auth (Google/Apple via Firebase)
- `artifacts/mobile/lib/firebase.ts` — Firebase initialization (graceful degradation if config incomplete)
- `lib/db/src/schema/` — Database schema (users, sessions, subscriptions, usage_logs, conversations, messages)
- `lib/api-spec/openapi.yaml` — OpenAPI spec (currently minimal; only /healthz defined)

## Architecture decisions

- **Dual auth contexts:** `AuthContext` handles all email/password sessions via custom Express backend. `FirebaseAuthContext` handles Google/Apple social sign-in only. The two are intentionally separate — Firebase is never involved in email auth.
- **Firebase is optional:** Firebase only provides social sign-in. If `EXPO_PUBLIC_FIREBASE_APP_ID` is missing, Firebase initialization is skipped, social buttons are hidden, and email/password auth continues unaffected.
- **Token-based sessions:** No cookies or JWT. Each session is a UUID stored in the `sessions` table with a 30-day expiry. Auth header: `Authorization: Bearer <token>`.
- **Gemini caching:** In-memory Map cache prevents hammering the Gemini API. Public routes (trending, search) serve cached responses; per-user analysis routes bypass cache.
- **Plan guard refund:** On 5xx responses, `planGuard.ts` decrements the free-tier usage counter via `res.on('finish')` so failed AI calls don't burn quota.
- **EXPO_PUBLIC_DOMAIN:** Required for mobile ↔ API connectivity. Set to the Replit dev domain.

## Product

- **Dashboard:** Market stats, trending products, AI-generated market insights
- **Discover:** Product search with AI scoring, filters, category browsing
- **AI Chat:** Streaming product research assistant (SSE), 10 analyses/day free
- **Ads Intelligence (Pro):** Viral ad feed across Facebook, TikTok, Instagram
- **Competitor Intel (Pro):** Shopify store analysis and tracking
- **Product Detail:** AI verdict (sell/watch/avoid), confidence score, market analysis
- **Subscriptions:** Free (10 AI analyses/day) and Pro (unlimited + all features)

## User preferences

- Skip Apple Sign-In for now (to revisit later)
- Google Sign-In left disabled until OAuth credentials are set up manually
- Email/password is the primary auth path

## Gotchas

- **EXPO_PUBLIC_DOMAIN must match the active Replit dev domain.** If you fork or move the repl, update this env var or all mobile API calls will fail.
- **Firebase APP_ID missing:** Social sign-in requires creating a Firebase Web App in the console. The app runs fine without it.
- **RESEND_FROM_EMAIL must use a verified Resend domain** (not Gmail/Yahoo/etc). Currently falls back to `onboarding@resend.dev` which works for testing.
- **Stripe not integrated:** `/api/subscription/upgrade` returns a placeholder message. Use `POST /api/subscription/activate-pro` with `X-Admin-Secret` header to manually grant Pro access for testing.
- **API bundle size 2.4MB:** esbuild bundles all deps into one file; this is expected for the pino logging stack.
- **Never run `pnpm dev` at workspace root** — artifacts need workflow-provided `PORT` and `BASE_PATH`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- Gemini model: `gemini-2.0-flash` (both JSON generation and streaming chat)
- Free tier limit: 10 analyses/day (configurable in `planGuard.ts:FREE_DAILY_LIMIT`)
- Pro price: $29/month (configurable in `planGuard.ts:PRO_PRICE_USD`)
