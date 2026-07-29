---
name: OAuth audience validation
description: Google and Apple OAuth check aud claim when client ID env vars are configured
---

`POST /api/auth/google` checks `g.aud === GOOGLE_CLIENT_ID` if `GOOGLE_CLIENT_ID` env var is set.
`POST /api/auth/apple` checks Apple payload `aud` array includes `APPLE_CLIENT_ID` if set.

When the env var is absent, the check is skipped (graceful degradation for unconfigured deployments).

**Why:** Without audience check, any valid Google/Apple token from ANY OAuth app is accepted,
allowing cross-app token replay attacks.

**How to apply:** Set GOOGLE_CLIENT_ID and APPLE_CLIENT_ID secrets in production for full
security. Until then, a valid token from a different app could theoretically be used to authenticate.
