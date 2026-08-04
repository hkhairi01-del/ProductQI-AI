---
name: planGuard usage refund on 5xx
description: Free-tier usage quota is refunded (decremented) when the AI service returns a 5xx error, preventing quota burn on Gemini rate-limit failures.
---

# trackAnalysis quota refund on AI 5xx

## Rule
After the atomic increment in `trackAnalysis`, a `res.on('finish')` listener is registered. If `res.statusCode >= 500`, it decrements `usage_logs.analysis_count` (GREATEST ... 0) for that user+date.

**Why:** Gemini returns 503 when rate-limited. Without the refund, a free user's 10 daily analyses burned even when no AI response was delivered. This is a fairness violation.

**How to apply:** Any change to `trackAnalysis` in `artifacts/api-server/src/middlewares/planGuard.ts` must preserve the `res.on('finish')` refund path. Tests should assert that a mocked 503 response does NOT increment the daily count.
