import { Router, type Response } from "express";
import { logger } from "../lib/logger";
import { requireAuth } from "../lib/auth";
import { intelligenceLimiter } from "../middlewares/rateLimiter";
import { requirePro, trackAnalysis } from "../middlewares/planGuard";
import { productService, type SourceFilter } from "../lib/products/service";
import { scoreProduct } from "../lib/products/scoring";
import type { NormalisedProduct } from "../lib/products/types";
import {
  aiService,
  AiNotConfiguredError,
  AiUpstreamError,
  type ChatTurn,
} from "../lib/ai";

/**
 * Intelligence routes — REAL DATA ONLY (Phase 2).
 *
 * Product numbers come exclusively from source APIs (AliExpress
 * Affiliate, eBay Browse, Etsy behind a disabled-by-default flag;
 * TikTok unavailable without a licensed provider). The AI provider
 * (Muse primary, Gemini optional fallback) only explains fetched
 * product data passed to it, labelled aiExplanation. Nothing here
 * generates products, orders, revenue, ads, competitors, or totals.
 *
 * Contract for GET /products/trending and /products/search:
 *   200 { dataSource:"real", fetchedAt, products:[NormalisedProduct],
 *         sources:{aliexpress,ebay,etsy,tiktok}, cache:{stale,ageSeconds} }
 * When no source is configured the response is still 200 with
 * products:[] and per-source not_configured/disabled/unavailable
 * statuses (honest empty) — chosen over 503 so the UI can render
 * per-source setup guidance from one response shape.
 *
 * Auth: trending/search/dashboard-stats/ads/competitors/sources are
 * read-only, rate-limited, and cache-backed, and must work before a
 * database is provisioned, so they do not require a session.
 * daily-picks (Pro), recommendation and chat (usage-tracked) keep
 * requireAuth (+ requirePro / trackAnalysis).
 */

const router = Router();
router.use(intelligenceLimiter);
router.use((_req, res, next) => {
  res.setHeader("X-Data-Source", "real");
  next();
});

function parseLimit(raw: unknown, fallback = 20): number {
  const n = parseInt(String(raw ?? ""), 10);
  return Math.min(50, Math.max(1, Number.isFinite(n) ? n : fallback));
}

function parseSource(raw: unknown, res: Response): SourceFilter | null {
  const s = String(raw ?? "all").toLowerCase();
  if (s === "all" || s === "aliexpress" || s === "ebay" || s === "etsy" || s === "tiktok") {
    return s;
  }
  res.status(400).json({
    success: false,
    code: "invalid_source",
    message: "source must be one of all|aliexpress|ebay|etsy|tiktok",
    error: "source must be one of all|aliexpress|ebay|etsy|tiktok",
  });
  return null;
}

function parseQuery(raw: unknown, res: Response): string | null {
  const q = String(raw ?? "").trim();
  if (q.length > 200) {
    res.status(400).json({
      success: false,
      code: "query_too_long",
      message: "Search query too long (max 200 characters)",
      error: "Search query too long (max 200 characters)",
    });
    return null;
  }
  return q;
}

// ─── Source status ────────────────────────────────────────────────────────────
router.get("/sources", (_req, res) => {
  res.json({
    dataSource: "real",
    fetchedAt: new Date().toISOString(),
    sources: productService.sourcesStatus(),
    ai: aiService.info(),
  });
});

// ─── Trending products (AliExpress hot products; ?q= searches all sources) ───
router.get("/products/trending", async (req, res) => {
  const source = parseSource(req.query["source"], res);
  if (!source) return;
  const q = parseQuery(req.query["q"], res);
  if (q === null) return;
  try {
    const result = await productService.trending({
      q: q || undefined,
      limit: parseLimit(req.query["limit"]),
      source,
    });
    res.json(result);
  } catch (err) {
    logger.error({ err }, "trending products failed");
    res.status(500).json({ success: false, code: "internal_error", message: "Failed to load trending products.", error: "Failed to load trending products." });
  }
});

// ─── Product search ───────────────────────────────────────────────────────────
router.get("/products/search", async (req, res) => {
  const source = parseSource(req.query["source"], res);
  if (!source) return;
  const q = parseQuery(req.query["q"], res);
  if (q === null) return;
  try {
    if (!q) {
      // Honest empty: a keyword is required for marketplace search.
      res.json({
        dataSource: "real",
        fetchedAt: new Date().toISOString(),
        products: [],
        sources: productService.sourcesStatus(),
        cache: { stale: false, ageSeconds: null },
        message: "A search query (q) is required.",
      });
      return;
    }
    const result = await productService.search({
      q,
      limit: parseLimit(req.query["limit"]),
      source,
    });
    res.json({ ...result, query: q });
  } catch (err) {
    logger.error({ err }, "product search failed");
    res.status(500).json({ success: false, code: "internal_error", message: "Failed to search products.", error: "Failed to search products." });
  }
});

// ─── Daily picks (Pro): top real trending products by deterministic score ────
router.get("/products/daily-picks", requireAuth, requirePro, async (req, res) => {
  try {
    const result = await productService.trending({ limit: 50, source: "all" });
    const picks = [...result.products]
      .sort((a, b) => (b.score.total ?? -1) - (a.score.total ?? -1))
      .slice(0, 6);
    res.json({
      dataSource: "real",
      fetchedAt: result.fetchedAt,
      picks,
      products: picks,
      sources: result.sources,
      cache: result.cache,
      message:
        picks.length === 0
          ? "No real trending products available yet — configure a product source (see sources status)."
          : undefined,
    });
  } catch (err) {
    logger.error({ err }, "daily picks failed");
    res.status(500).json({ success: false, code: "internal_error", message: "Failed to load daily picks.", error: "Failed to load daily picks." });
  }
});

// ─── Ads / competitors: no real source exists — honest unavailable ───────────
router.get("/ads", (_req, res) => {
  res.status(501).json({
    success: false,
    code: "source_unavailable",
    dataSource: "unavailable",
    message:
      "Ad intelligence is not available: no licensed ad-library source is connected, and ad spend/engagement figures are not estimated.",
    error: "Ad intelligence is not available yet.",
    ads: [],
    sources: productService.sourcesStatus(),
  });
});

router.get("/competitors", (_req, res) => {
  res.status(501).json({
    success: false,
    code: "source_unavailable",
    dataSource: "unavailable",
    message:
      "Competitor store intelligence is not available: no real source for store traffic/revenue is connected, and those figures are not estimated. Use product search competition counts instead.",
    error: "Competitor intelligence is not available yet.",
    competitors: [],
    sources: productService.sourcesStatus(),
  });
});

// ─── Dashboard stats: own fetched-data counts only, else null ────────────────
router.get("/dashboard-stats", async (_req, res) => {
  const counts = await productService.dashboardStats();
  res.json({
    dataSource: "real",
    fetchedAt: new Date().toISOString(),
    stats: {
      // Counts of products WE have fetched and stored; null without a DB.
      productsTracked: counts.productsTracked,
      snapshotsLast24h: counts.snapshotsLast24h,
      bySource: counts.bySource,
      lastFetchedAt: counts.lastFetchedAt,
      // Previously invented; now honestly null until a real source exists.
      trendingToday: null,
      newOpportunities: null,
      avgProfitMargin: null,
      hotCategories: null,
      totalAdsTracked: null,
      activeStores: null,
      marketGrowthPct: null,
    },
    database: counts.database,
    sources: productService.sourcesStatus(),
    ai: aiService.info(),
    marketInsights: [],
  });
});

// ─── AI explanation of a fetched product (recommendation) ────────────────────

const EXPLANATION_SYSTEM = `You explain fetched marketplace product data for a dropshipping seller.
Rules you must follow:
- Use ONLY the product fields and deterministic score provided in the user message. Those are the only numbers that exist.
- Never invent or estimate orders, revenue, growth, margins, competitor counts, prices, ratings, or any other metric. If a field is null, say it is not available from the source; do not fill it in.
- Reference the source and fetchedAt when citing figures.
- A low score confidence means few fetched fields backed the score; say so plainly.
- The verdict is your qualitative judgement from the provided fields only.`;

const EXPLANATION_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "confidence", "reasons", "analysis", "keyRisks"],
  properties: {
    verdict: { type: "string", enum: ["sell", "watch", "avoid"] },
    confidence: { type: "number", minimum: 0, maximum: 100 },
    reasons: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 5 },
    analysis: { type: "string" },
    keyRisks: { type: "array", items: { type: "string" }, maxItems: 4 },
  },
};

interface ValidatedProduct {
  product: Omit<NormalisedProduct, "score">;
}

/**
 * Validate a client-supplied fetched product. Requires the real-data
 * contract shape with provenance; legacy invented-metric payloads are
 * rejected so the AI never explains fabricated numbers.
 */
function validateProductInput(raw: unknown): ValidatedProduct | { error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  const p = ((body["product"] as Record<string, unknown>) ?? body) as Record<string, unknown>;
  const source = p["source"];
  if (source !== "aliexpress" && source !== "ebay" && source !== "etsy") {
    return { error: "product.source must be aliexpress|ebay|etsy (a fetched product from /products/trending or /products/search)" };
  }
  const title = typeof p["title"] === "string" ? p["title"].slice(0, 500) : "";
  const sourceId = typeof p["sourceId"] === "string" ? p["sourceId"].slice(0, 200) : "";
  if (!title || !sourceId) return { error: "product.title and product.sourceId are required" };
  const prov = (p["provenance"] ?? {}) as Record<string, unknown>;
  const fetchedAt = typeof prov["fetchedAt"] === "string" ? prov["fetchedAt"] : "";
  if (!fetchedAt || Number.isNaN(Date.parse(fetchedAt))) {
    return { error: "product.provenance.fetchedAt is required (pass the fetched product unchanged)" };
  }
  const money = (v: unknown): { amount: number; currency: string } | null => {
    const m = (v ?? {}) as Record<string, unknown>;
    return typeof m["amount"] === "number" && Number.isFinite(m["amount"]) && typeof m["currency"] === "string"
      ? { amount: m["amount"], currency: m["currency"].slice(0, 8) }
      : null;
  };
  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  const str = (v: unknown, max = 1000): string | null =>
    typeof v === "string" && v ? v.slice(0, max) : null;

  const product: Omit<NormalisedProduct, "score"> = {
    id: `${source}:${sourceId}`,
    source,
    sourceId,
    title,
    imageUrl: str(p["imageUrl"], 2000),
    sourceUrl: str(p["sourceUrl"], 2000),
    price: money(p["price"]),
    supplierPrice: money(p["supplierPrice"]),
    rating: num(p["rating"]),
    reviewCount: num(p["reviewCount"]),
    orders: num(p["orders"]),
    competitionCount: num(p["competitionCount"]),
    category: str(p["category"], 200),
    favorites: num(p["favorites"]),
    commissionRatePercent: num(p["commissionRatePercent"]),
    evaluateRatePercent: num(p["evaluateRatePercent"]),
    sellerFeedbackPercent: num(p["sellerFeedbackPercent"]),
    provenance: {
      source,
      fetchedAt,
      sourceUrl: str(prov["sourceUrl"], 2000),
      fieldsUsed: Array.isArray(prov["fieldsUsed"])
        ? prov["fieldsUsed"].filter((f): f is string => typeof f === "string").slice(0, 50)
        : [],
    },
  };
  return { product };
}

function validateExplanation(raw: unknown): {
  verdict: "sell" | "watch" | "avoid";
  confidence: number;
  reasons: string[];
  analysis: string;
  keyRisks: string[];
} | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o["verdict"] !== "sell" && o["verdict"] !== "watch" && o["verdict"] !== "avoid") return null;
  if (typeof o["analysis"] !== "string" || !o["analysis"]) return null;
  const strings = (v: unknown, max: number): string[] =>
    Array.isArray(v)
      ? v.filter((s): s is string => typeof s === "string" && s.length > 0).slice(0, max)
      : [];
  const reasons = strings(o["reasons"], 5);
  if (reasons.length === 0) return null;
  const confidence =
    typeof o["confidence"] === "number" && Number.isFinite(o["confidence"])
      ? Math.max(0, Math.min(100, o["confidence"]))
      : 0;
  return {
    verdict: o["verdict"],
    confidence,
    reasons,
    analysis: o["analysis"].slice(0, 4000),
    keyRisks: strings(o["keyRisks"], 4),
  };
}

router.post("/products/recommendation", requireAuth, trackAnalysis, async (req, res) => {
  const validated = validateProductInput(req.body);
  if ("error" in validated) {
    res.status(400).json({ success: false, code: "invalid_product", message: validated.error, error: validated.error });
    return;
  }
  const { product } = validated;
  // Deterministic score is recomputed server-side from the fetched
  // fields; any client-supplied score is ignored.
  const score = scoreProduct(product);
  const ai = aiService.info();
  try {
    const rawExplanation = await aiService.explainJson(
      EXPLANATION_SYSTEM,
      `Explain this fetched product. Product JSON:\n${JSON.stringify(product)}\nDeterministic score (formula ${score.formulaVersion}):\n${JSON.stringify(score)}\nReturn JSON with verdict, confidence, reasons, analysis, keyRisks.`,
      EXPLANATION_SCHEMA,
    );
    const aiExplanation = validateExplanation(rawExplanation);
    if (!aiExplanation) {
      res.status(502).json({
        success: false,
        code: "ai_invalid_response",
        message: "AI explanation returned an invalid response.",
        error: "AI explanation returned an invalid response.",
        dataSource: "real",
        product,
        score,
      });
      return;
    }
    res.json({
      dataSource: "real",
      product,
      score,
      aiExplanation,
      ai: { provider: ai.provider, model: ai.model },
      disclaimer:
        "Product figures are fetched from the named source at provenance.fetchedAt. The score is a deterministic heuristic over those fields; the explanation is AI-generated from the same fields only.",
    });
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      // Deterministic score is still returned without the AI.
      res.status(503).json({
        success: false,
        code: "ai_not_configured",
        message: err.message,
        error: err.message,
        dataSource: "real",
        product,
        score,
        ai: { provider: err.provider, model: ai.model, configured: false },
      });
      return;
    }
    if (err instanceof AiUpstreamError) {
      res.status(err.status).json({
        success: false,
        code: "ai_error",
        message: err.message,
        error: err.message,
        dataSource: "real",
        product,
        score,
      });
      return;
    }
    logger.error({ err }, "recommendation failed");
    res.status(500).json({ success: false, code: "internal_error", message: "Recommendation failed.", error: "Recommendation failed.", dataSource: "real", product, score });
  }
});

// ─── AI chat (SSE): explains fetched data, never invents metrics ─────────────
router.post("/chat/stream", requireAuth, trackAnalysis, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const message = typeof body["message"] === "string" ? body["message"].trim() : "";
  if (!message) {
    res.status(400).json({ error: "message is required" });
    return;
  }
  if (message.length > 4000) {
    res.status(400).json({ error: "Message too long (max 4000 characters)" });
    return;
  }
  if (body["history"] !== undefined && !Array.isArray(body["history"])) {
    res.status(400).json({ error: "history must be an array" });
    return;
  }
  const history: ChatTurn[] = (Array.isArray(body["history"]) ? body["history"] : [])
    .filter(
      (m): m is { role: string; content: string } =>
        !!m && typeof m === "object" &&
        typeof (m as { role?: unknown }).role === "string" &&
        typeof (m as { content?: unknown }).content === "string",
    )
    .slice(-10)
    .map((m) => ({
      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: m.content.slice(0, 8000),
    }));

  // Optional fetched-product context, validated the same way as
  // recommendation; invalid context is rejected, not explained.
  let productContext = "";
  if (body["product"] !== undefined) {
    const validated = validateProductInput(body);
    if ("error" in validated) {
      res.status(400).json({ success: false, code: "invalid_product", message: validated.error, error: validated.error });
      return;
    }
    const score = scoreProduct(validated.product);
    productContext = `\nFetched product context (the only product numbers you may cite):\n${JSON.stringify(validated.product)}\nDeterministic score:\n${JSON.stringify(score)}`;
  }

  const ai = aiService.info();
  if (!ai.configured) {
    const keyName = ai.provider === "gemini" ? "GEMINI_API_KEY" : "MODEL_API_KEY";
    const msg =
      ai.provider === "none"
        ? "AI explanations are disabled (AI_PROVIDER=none)."
        : `AI provider "${ai.provider}" is not configured: ${keyName} is not set.`;
    res.status(503).json({ success: false, code: "ai_not_configured", message: msg, error: msg, ai });
    return;
  }

  const system = `You are ProductIntel AI, an assistant that explains fetched marketplace product data.
Rules:
- Product numbers may only come from fetched product data provided in this conversation. Never invent or estimate orders, revenue, growth, margins, prices, ratings, competitor counts, ad spend, or store traffic.
- If asked for a metric that was not fetched, say it is not available from the connected sources and suggest which source could provide it (AliExpress: supplier price and 30-day sales volume; eBay: listing prices and competition count; Etsy: favorites and competition count when enabled; TikTok: unavailable without a licensed provider).
- General dropshipping advice without specific invented metrics is fine.
- Be concise. Do not use markdown headers.${productContext}`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.write(
    `data: ${JSON.stringify({
      dataSource: "real",
      aiExplanation: true,
      ai: { provider: ai.provider, model: ai.model },
      disclaimer: "AI explanation. Product figures, when cited, come only from fetched source data.",
    })}\n\n`,
  );
  try {
    for await (const delta of aiService.streamChat(system, history, message)) {
      res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    const msg =
      err instanceof AiUpstreamError || err instanceof AiNotConfiguredError
        ? err.message
        : "AI service error. Please try again later.";
    logger.warn({ err: msg }, "chat stream failed");
    res.write(
      `data: ${JSON.stringify({ success: false, code: "ai_error", error: msg, done: true })}\n\n`,
    );
    res.end();
  }
});

export default router;
