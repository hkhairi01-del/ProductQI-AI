import { GoogleGenAI } from "@google/genai";
import { logger } from "./logger";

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
}

export async function generateJSON<T>(prompt: string, cacheKey: string, ttlSeconds = 300): Promise<T> {
  const cached = getCached<T>(cacheKey);
  if (cached) return cached;

  if (!gemini) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const response = await gemini.models.generateContent({
    model: "gemini-3.1-flash-lite",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
    },
  });

  const text = response.text ?? "";
  // Strip markdown code fences if present
  const clean = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
  const data = JSON.parse(clean) as T;
  setCached(cacheKey, data, ttlSeconds);
  return data;
}
