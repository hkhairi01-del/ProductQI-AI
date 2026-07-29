---
name: Gemini model config
description: Which model the API server uses for AI calls and how the key is wired.
---

Both `generateJSON` (in `lib/gemini.ts`) and the chat stream handler (in `routes/intelligence.ts`) use `model: "gemini-2.0-flash"`.

Key is read from `process.env["GEMINI_API_KEY"]` (Replit secret). If absent the client is null and every AI route returns a structured error — it does not fall back to a free tier or a different key.

**Why:** gemini-2.0-flash-lite is the free/lite tier; gemini-2.0-flash is the standard paid model with higher rate limits and better quality.

**How to apply:** Any new `gemini.models.generateContent` call should use `gemini-2.0-flash` unless there is a deliberate reason to use a different model. Rate-limit 503s in dev/staging are normal on a free API key and not a code defect.
