import { GoogleGenAI } from "@google/genai";
import { logger } from "./logger";

// ─── Error types ──────────────────────────────────────────────────────────────

/** Thrown when the Gemini API key is absent or rejected by Google. */
export class GeminiApiKeyError extends Error {
  constructor(message = "Gemini API key is invalid or missing") {
    super(message);
    this.name = "GeminiApiKeyError";
  }
}

/** Thrown when Gemini returns a 429 / RESOURCE_EXHAUSTED response. */
export class GeminiRateLimitError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds = 60) {
    super("Gemini API rate limit exceeded");
    this.name = "GeminiRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// ─── Error classification ─────────────────────────────────────────────────────

type ErrorKind = "auth" | "rate_limit" | "transient" | "other";

function classifyError(err: unknown): ErrorKind {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("API key not valid") ||
    msg.includes("Invalid API key")
  ) {
    return "auth";
  }
  if (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota")
  ) {
    return "rate_limit";
  }
  if (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("INTERNAL") ||
    msg.includes("network") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("fetch failed")
  ) {
    return "transient";
  }
  return "other";
}

/** Extract retry-after seconds from a Gemini ApiError message, or return a default. */
function extractRetryAfter(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
  return match ? Math.ceil(Number(match[1])) : 60;
}

// ─── Singleton Gemini client ──────────────────────────────────────────────────

const apiKey = process.env["GEMINI_API_KEY"]?.trim() || undefined;

/**
 * Current Gemini model IDs (verified Dec 2026; the previous hardcoded model
 * was shut down by Google on 2026-06-01). Both are env-overridable so a
 * future model retirement is a config change, not a code change:
 *   GEMINI_MODEL       JSON/scoring generation (default gemini-3.5-flash-lite)
 *   GEMINI_CHAT_MODEL  streaming chat       (default gemini-3.8-flash)
 */
export const GEMINI_MODEL = process.env["GEMINI_MODEL"]?.trim() || "gemini-3.5-flash-lite";
export const GEMINI_CHAT_MODEL =
  process.env["GEMINI_CHAT_MODEL"]?.trim() || "gemini-3.8-flash";

/** True when GEMINI_API_KEY is set (AI routes 503 gracefully when false). */
export function isGeminiConfigured(): boolean {
  return Boolean(apiKey);
}

/**
 * Singleton GoogleGenAI client. Null when GEMINI_API_KEY is not set.
 * Created once at module load — never recreated per request.
 */
export const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

/**
 * Validate the Gemini client at server startup by making a lightweight probe.
 *
 * - Logs ✅ on success.
 * - Logs ❌ and throws GeminiApiKeyError on authentication failures (fail fast).
 * - Logs ⚠️ and returns normally on transient/unknown failures so the server
 *   still starts and retries on first real request.
 */
export async function validateGeminiClient(): Promise<void> {
  if (!apiKey || !gemini) {
    const msg = "GEMINI_API_KEY is not set";
    logger.error(`❌ Gemini initialization failed: ${msg}`);
    throw new GeminiApiKeyError(msg);
  }

  try {
    // Lightweight probe — generate 1 token to confirm the key works.
    await gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: "ping" }] }],
      config: { maxOutputTokens: 1 },
    });
    logger.info("✅ Gemini initialized successfully");
  } catch (err: unknown) {
    const kind = classifyError(err);
    const msg = err instanceof Error ? err.message : String(err);

    if (kind === "auth") {
      logger.error(`❌ Gemini initialization failed: ${msg}`);
      throw new GeminiApiKeyError(msg);
    }

    // Transient (rate limit, 503, network) — warn but let the server start.
    // The real client is already created; requests will be retried normally.
    logger.warn(
      { errKind: kind },
      `⚠️ Gemini probe returned a non-auth error during startup: ${msg}. ` +
        "Client is ready — this is likely a transient condition.",
    );
  }
}

// ─── In-flight deduplication ──────────────────────────────────────────────────
// Prevents two concurrent requests with the same cache key from both hitting
// the Gemini API. The second request joins the first promise instead.

const inFlight = new Map<string, Promise<unknown>>();

// ─── Cache ────────────────────────────────────────────────────────────────────

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}
const cache = new Map<string, CacheEntry>();

export function getCached<T>(key: string): T | null {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.data as T;
}

export function setCached(key: string, data: unknown, ttlSeconds: number): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
  // Prune expired entries periodically to prevent unbounded memory growth.
  if (cache.size > 200) {
    const now = Date.now();
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
  }
}

// ─── Exponential backoff ──────────────────────────────────────────────────────

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1_000;

/**
 * Wrap an async call with exponential backoff for transient failures.
 * Auth errors and rate limits are never retried — they propagate immediately.
 */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const kind = classifyError(err);
      // Never retry auth errors, rate limits, or unknown errors.
      if (kind !== "transient") throw err;
      // Transient — apply jittered exponential backoff and retry.
      if (attempt < MAX_RETRIES) {
        const delay =
          BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 500;
        logger.warn(
          { attempt: attempt + 1, maxRetries: MAX_RETRIES, delayMs: Math.round(delay) },
          "Gemini transient error — retrying with backoff",
        );
        await new Promise<void>((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr;
}

// ─── Core generation helper ───────────────────────────────────────────────────

/**
 * Call Gemini and parse the JSON response. Results are cached and concurrent
 * requests for the same key are deduplicated to prevent duplicate API calls.
 */
export async function generateJSON<T>(
  prompt: string,
  cacheKey: string,
  ttlSeconds = 300,
): Promise<T> {
  // Cache hit — return immediately without hitting the API.
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  if (!gemini) {
    throw new GeminiApiKeyError("GEMINI_API_KEY is not configured");
  }

  // In-flight deduplication: reuse an existing promise for the same key.
  const existing = inFlight.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const promise = withRetry(async () => {
    const response = await gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    });

    const text = response.text ?? "";
    // Strip markdown code fences if Gemini wraps the JSON in them.
    const clean = text
      .replace(/^```json\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let data: T;
    try {
      data = JSON.parse(clean) as T;
    } catch {
      logger.warn(
        { cacheKey, preview: clean.slice(0, 200) },
        "Gemini returned non-JSON response",
      );
      throw new Error("AI service returned an invalid response. Please try again.");
    }

    setCached(cacheKey, data, ttlSeconds);
    return data;
  })
    .catch((err: unknown) => {
      const kind = classifyError(err);
      if (kind === "rate_limit") {
        throw new GeminiRateLimitError(extractRetryAfter(err));
      }
      if (kind === "auth") {
        throw new GeminiApiKeyError(
          err instanceof Error ? err.message : String(err),
        );
      }
      throw err;
    })
    .finally(() => {
      inFlight.delete(cacheKey);
    });

  inFlight.set(cacheKey, promise);
  return promise as Promise<T>;
}
