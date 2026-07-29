---
name: CORS configuration
description: API server CORS is open in dev, restricted to app domains in production
---

CORS is configured in `artifacts/api-server/src/app.ts` with an origin callback:
- Requests with no Origin header (native mobile clients, curl) — always allowed
- NODE_ENV !== "production" — all browser origins allowed
- Production — origins checked against REPLIT_DOMAINS (comma-separated), REPLIT_DEV_DOMAIN, APP_URL

**Why:** Open CORS in dev avoids friction; production restriction prevents CSRF-style API abuse
from arbitrary origins.

**How to apply:** If a new allowed origin is needed in production, add it to the APP_URL env var
or ensure it appears in REPLIT_DOMAINS.
