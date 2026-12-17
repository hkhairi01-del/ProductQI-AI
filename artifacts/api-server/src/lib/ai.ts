import { logger } from "./logger";

/**
 * AI provider abstraction — explanation only, never a data source.
 *
 * The AI is used ONLY to explain/summarise fetched real product data
 * passed in by the caller (recommendation + chat), and every response
 * is labelled aiExplanation. Product numbers come exclusively from
 * the source APIs (AliExpress / eBay / Etsy); system prompts forbid
 * inventing metrics. Web-search grounding is deliberately NOT enabled:
 * it would mix unverifiable web numbers into explanations of fetched
 * data.
 *
 * Providers (AI_PROVIDER env, default "muse"):
 * - "muse" (primary): Meta Model API, OpenAI-compatible Chat
 *   Completions via plain fetch, no SDK.
 *     POST https://api.meta.ai/v1/chat/completions
 *     Authorization: Bearer $MODEL_API_KEY
 *     { model: $MUSE_MODEL (default "muse-spark-1.3"), messages:
 *       [{role:"developer",...},{role:"user",...}],
 *       response_format: {type:"json_schema", json_schema:{...}}
 *       for structured JSON, stream:true for SSE chat }
 *   Response: choices[0].message.content (JSON string when
 *   response_format is set); streamed chunks:
 *   choices[0].delta.content, terminated by data: [DONE].
 *   Docs (verified 2026-12-17):
 *     https://dev.meta.ai/docs/protocols/chat-completions
 *     https://dev.meta.ai/docs/cookbook/structured-output
 *     https://dev.meta.ai/docs/api-reference/chat-completions/create-chat-completion
 * - "gemini" (optional fallback): existing @google/genai client,
 *   GEMINI_API_KEY / GEMINI_MODEL / GEMINI_CHAT_MODEL.
 * - "none": AI disabled; explanation routes return structured 503
 *   and deterministic scores are still served.
 *
 * Missing key for the selected provider => AiNotConfiguredError,
 * mapped to a structured 503 by routes. No key is ever logged.
 */

export type AiProviderName = "muse" | "gemini" | "none";

export class AiNotConfiguredError extends Error {
  readonly provider: AiProviderName;
  constructor(provider: AiProviderName, message: string) {
    super(message);
    this.name = "AiNotConfiguredError";
    this.provider = provider;
  }
}

export class AiUpstreamError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "AiUpstreamError";
    this.status = status;
  }
}

export interface AiProviderInfo {
  provider: AiProviderName;
  model: string | null;
  configured: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

type FetchFn = typeof fetch;

const MUSE_BASE_URL = "https://api.meta.ai/v1";
export const DEFAULT_MUSE_MODEL = "muse-spark-1.3";

export function aiProviderFromEnv(env: NodeJS.ProcessEnv = process.env): AiProviderName {
  const raw = env["AI_PROVIDER"]?.trim().toLowerCase();
  if (raw === "gemini" || raw === "none" || raw === "muse") return raw;
  return "muse";
}

export class AiService {
  private env: NodeJS.ProcessEnv;
  private fetchFn: FetchFn;

  constructor(deps: { env?: NodeJS.ProcessEnv; fetchFn?: FetchFn } = {}) {
    this.env = deps.env ?? process.env;
    this.fetchFn = deps.fetchFn ?? fetch;
  }

  info(): AiProviderInfo {
    const provider = aiProviderFromEnv(this.env);
    if (provider === "muse") {
      return {
        provider,
        model: this.env["MUSE_MODEL"]?.trim() || DEFAULT_MUSE_MODEL,
        configured: Boolean(this.env["MODEL_API_KEY"]?.trim()),
      };
    }
    if (provider === "gemini") {
      return {
        provider,
        model: this.env["GEMINI_MODEL"]?.trim() || "gemini-3.5-flash-lite",
        configured: Boolean(this.env["GEMINI_API_KEY"]?.trim()),
      };
    }
    return { provider, model: null, configured: false };
  }

  private requireConfigured(): AiProviderInfo {
    const info = this.info();
    if (info.provider === "none") {
      throw new AiNotConfiguredError("none", "AI explanations are disabled (AI_PROVIDER=none).");
    }
    if (!info.configured) {
      const keyName = info.provider === "muse" ? "MODEL_API_KEY" : "GEMINI_API_KEY";
      throw new AiNotConfiguredError(
        info.provider,
        `AI provider "${info.provider}" is not configured: ${keyName} is not set.`,
      );
    }
    return info;
  }

  /**
   * Structured JSON explanation. `schema` is a JSON Schema object used
   * for Muse response_format; Gemini gets JSON mime type + the schema
   * described in the prompt. Caller MUST validate the parsed shape —
   * model output is never trusted blindly.
   */
  async explainJson(system: string, user: string, schema: Record<string, unknown>): Promise<unknown> {
    const info = this.requireConfigured();
    const text =
      info.provider === "muse"
        ? await this.museChat(
            [
              { role: "developer", content: system },
              { role: "user", content: user },
            ],
            {
              response_format: {
                type: "json_schema",
                json_schema: { name: "explanation", schema, strict: true },
              },
            },
          )
        : await this.geminiText(system, user, true);
    const clean = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      return JSON.parse(clean) as unknown;
    } catch {
      logger.warn({ provider: info.provider }, "AI explanation returned non-JSON");
      throw new AiUpstreamError(502, "AI explanation returned an invalid response.");
    }
  }

  /** Streaming chat explanation; yields text deltas. */
  async *streamChat(system: string, history: ChatTurn[], message: string): AsyncGenerator<string> {
    const info = this.requireConfigured();
    if (info.provider === "muse") {
      yield* this.museStream([
        { role: "developer", content: system },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: "user", content: message },
      ]);
      return;
    }
    // Gemini fallback streaming (SDK loaded lazily; Muse path never loads it).
    const { gemini, GEMINI_CHAT_MODEL } = await import("./gemini");
    if (!gemini) throw new AiNotConfiguredError("gemini", "GEMINI_API_KEY is not set.");
    const stream = await gemini.models.generateContentStream({
      model: GEMINI_CHAT_MODEL,
      contents: [
        ...history.map((h) => ({
          role: (h.role === "assistant" ? "model" : "user") as "user" | "model",
          parts: [{ text: h.content }],
        })),
        { role: "user" as const, parts: [{ text: message }] },
      ],
      config: { systemInstruction: system, maxOutputTokens: 4096 },
    });
    for await (const chunk of stream) {
      if (chunk.text) yield chunk.text;
    }
  }

  // ── Muse (Meta Model API) ──────────────────────────────────────────

  private async museRequest(body: Record<string, unknown>): Promise<Response> {
    const apiKey = this.env["MODEL_API_KEY"]?.trim();
    let res: Response;
    try {
      res = await this.fetchFn(`${MUSE_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new AiUpstreamError(503, "Muse AI service is unreachable.");
    }
    if (!res.ok) {
      // Never surface upstream body (may echo request details).
      logger.warn({ status: res.status }, "Muse Model API error");
      throw new AiUpstreamError(
        res.status === 429 ? 503 : 502,
        res.status === 429
          ? "Muse AI quota exceeded. Please try again later."
          : "Muse AI service error. Please try again later.",
      );
    }
    return res;
  }

  private async museChat(
    messages: { role: string; content: string }[],
    extra: Record<string, unknown>,
  ): Promise<string> {
    const model = this.env["MUSE_MODEL"]?.trim() || DEFAULT_MUSE_MODEL;
    const res = await this.museRequest({ model, messages, ...extra });
    const payload = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
    } | null;
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content === "") {
      throw new AiUpstreamError(502, "Muse AI returned an empty response.");
    }
    return content;
  }

  private async *museStream(
    messages: { role: string; content: string }[],
  ): AsyncGenerator<string> {
    const model = this.env["MUSE_MODEL"]?.trim() || DEFAULT_MUSE_MODEL;
    const res = await this.museRequest({ model, messages, stream: true });
    if (!res.body) throw new AiUpstreamError(502, "Muse AI returned no stream.");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") return;
        try {
          const chunk = JSON.parse(data) as {
            choices?: { delta?: { content?: string } }[];
          };
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          // Ignore keep-alive / partial lines.
        }
      }
    }
  }

  // ── Gemini fallback ────────────────────────────────────────────────

  private async geminiText(system: string, user: string, json: boolean): Promise<string> {
    const { gemini, GEMINI_MODEL } = await import("./gemini");
    if (!gemini) throw new AiNotConfiguredError("gemini", "GEMINI_API_KEY is not set.");
    try {
      const response = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: user }] }],
        config: {
          systemInstruction: system,
          maxOutputTokens: 4096,
          ...(json ? { responseMimeType: "application/json" } : {}),
        },
      });
      const text = response.text ?? "";
      if (!text) throw new AiUpstreamError(502, "Gemini returned an empty response.");
      return text;
    } catch (err) {
      if (err instanceof AiUpstreamError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        throw new AiUpstreamError(503, "Gemini quota exceeded. Please try again later.");
      }
      logger.warn({ err: msg }, "Gemini explanation failed");
      throw new AiUpstreamError(502, "Gemini service error. Please try again later.");
    }
  }
}

/** Shared instance for routes. */
export const aiService = new AiService();
