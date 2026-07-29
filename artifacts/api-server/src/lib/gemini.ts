import { GoogleGenAI } from "@google/genai";
import { logger } from "./logger";

/** Custom error thrown when Gemini is rate-limited (429). Callers should return 503. */
export class GeminiRateLimitError extends Error {
  retryAfterSeconds: number;
  constructor(retryAfterSeconds = 60) {
    super("Gemini API rate limit exceeded");
    this.name = "GeminiRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Extract retry-after seconds from a Gemini ApiError message, or return a default. */
function extractRetryAfter(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/retry in (\d+(?:\.\d+)?)s/i);
  return match ? Math.ceil(Number(match[1])) : 60;
}

const apiKey = process.env["GEMINI_API_KEY"];

if (!apiKey) {
  logger.warn("GEMINI_API_KEY is not set — AI routes will return errors");
}

export const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

// Simple in-memory cache to avoid hammering Gemini on every request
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
  // Prune expired entries periodically to prevent unbounded memory growth
  if (cache.size > 200) {
    const now = Date.now();
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
  }
}

export async function generateJSON<T>(prompt: string, cacheKey: string, ttlSeconds = 300): Promise<T> {
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  if (!gemini) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  try {
    const response = await gemini.models.generateContent({
      model: "gemini-2.0-flash-lite",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    });

    const text = response.text ?? "";
    // Strip markdown code fences if present
    const clean = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
    let data: T;
    try {
      data = JSON.parse(clean) as T;
    } catch {
      logger.warn({ cacheKey, preview: clean.slice(0, 200) }, "Gemini returned non-JSON response");
      throw new Error("AI service returned an invalid response. Please try again.");
    }
    setCached(cacheKey, data, ttlSeconds);
    return data;
  } catch (err: unknown) {
    // Surface rate-limit errors with a dedicated type so routes can return 503
    const isRateLimit =
      err instanceof Error &&
      (err.message.includes("429") || err.message.includes("RESOURCE_EXHAUSTED") || err.message.includes("quota"));
    if (isRateLimit) {
      throw new GeminiRateLimitError(extractRetryAfter(err));
    }
    throw err;
  }
}
