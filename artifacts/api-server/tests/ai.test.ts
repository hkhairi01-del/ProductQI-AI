import assert from "node:assert/strict";
import { test } from "node:test";
import { AiNotConfiguredError, AiService } from "../src/lib/ai";
import { MUSE_JSON_FIXTURE, MUSE_STREAM_FIXTURE } from "./fixtures";

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

test("ai: default provider is muse, unconfigured without MODEL_API_KEY", async () => {
  const svc = new AiService({ env: {} });
  assert.deepEqual(svc.info(), { provider: "muse", model: "muse-spark-1.3", configured: false });
  await assert.rejects(
    () => svc.explainJson("sys", "user", { type: "object" }),
    (err: unknown) => err instanceof AiNotConfiguredError,
  );
});

test("ai: AI_PROVIDER=none disables explanations", async () => {
  const svc = new AiService({ env: { AI_PROVIDER: "none", MODEL_API_KEY: "test" } });
  assert.equal(svc.info().configured, false);
  await assert.rejects(() => svc.explainJson("sys", "user", { type: "object" }), AiNotConfiguredError);
});

test("ai: muse structured JSON via Chat Completions, mocked upstream", async () => {
  let seenUrl = "";
  let seenBody: Record<string, unknown> = {};
  let seenAuth = "";
  const fetchFn = (async (url: string, init?: RequestInit) => {
    seenUrl = url;
    seenBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    seenAuth = (init?.headers as Record<string, string>)["authorization"] ?? "";
    return jsonResponse(MUSE_JSON_FIXTURE);
  }) as typeof fetch;
  const svc = new AiService({ env: { MODEL_API_KEY: "test-key" }, fetchFn });
  const out = (await svc.explainJson("system rules", "explain this", {
    type: "object",
    additionalProperties: false,
    required: ["verdict"],
    properties: { verdict: { type: "string" } },
  })) as { verdict: string };
  assert.equal(out.verdict, "watch");
  assert.equal(seenUrl, "https://api.meta.ai/v1/chat/completions");
  assert.equal(seenAuth, "Bearer test-key");
  assert.equal(seenBody["model"], "muse-spark-1.3");
  const messages = seenBody["messages"] as { role: string }[];
  assert.equal(messages[0]!.role, "developer");
  const rf = seenBody["response_format"] as { type: string; json_schema: { strict: boolean } };
  assert.equal(rf.type, "json_schema");
  assert.equal(rf.json_schema.strict, true);
});

test("ai: muse streaming chat parses SSE deltas, mocked upstream", async () => {
  const fetchFn = (async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    assert.equal(body["stream"], true);
    return new Response(MUSE_STREAM_FIXTURE, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });
  }) as typeof fetch;
  const svc = new AiService({ env: { MODEL_API_KEY: "test-key" }, fetchFn });
  let text = "";
  for await (const delta of svc.streamChat("sys", [], "hi")) text += delta;
  assert.equal(text, "Hello from TEST DATA");
});

test("ai: MUSE_MODEL overrides model; gemini provider needs GEMINI_API_KEY", () => {
  const muse = new AiService({ env: { MODEL_API_KEY: "k", MUSE_MODEL: "muse-custom" } });
  assert.equal(muse.info().model, "muse-custom");
  const geminiSvc = new AiService({ env: { AI_PROVIDER: "gemini" } });
  assert.equal(geminiSvc.info().provider, "gemini");
  assert.equal(geminiSvc.info().configured, false);
});
