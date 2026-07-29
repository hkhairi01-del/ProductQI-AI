---
name: Auth middleware design
description: How requireAuth works and its error handling pattern
---

`requireAuth` in `lib/auth.ts` validates a Bearer token against the sessions table joined with
users. It attaches `req.user` (SafeUser — no passwordHash) and `req.sessionToken` to the request.

The DB query is wrapped in try-catch; DB failures return HTTP 500 rather than crashing.

Sessions are stored in postgres (30-day TTL). There are no JWTs — the token is a random UUID
stored as plain text in the sessions table. SESSION_SECRET env var exists but is currently unused.

**Why:** Database sessions are simpler to revoke than JWTs and eliminate signature key management.

**How to apply:** Use `requireAuth` as middleware on any route needing a logged-in user. Cast
`req` to `RequestWithUser` to access `.user` and `.sessionToken`.
