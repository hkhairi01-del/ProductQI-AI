import { Router } from "express";
import { logger } from "../lib/logger";
import { generateJSON, gemini, GeminiRateLimitError, GeminiApiKeyError } from "../lib/gemini";
import { requireAuth } from "../lib/auth";
import { intelligenceLimiter } from "../middlewares/rateLimiter";
import { requirePro, trackAnalysis } from "../middlewares/planGuard";

type IntelResponse = import("express").Response;

/**
 * Map a Gemini error to a structured JSON response and the appropriate HTTP
 * status code. Always returns `{ success: false, code, message, error }` —
 * never stack traces or secrets.
 */
function handleIntelError(err: unknown, res: IntelResponse, context: string): void {
  if (err instanceof GeminiRateLimitError) {
    logger.warn({ retryAfter: err.retryAfterSeconds }, `${context}: rate limited`);
    const message =
      "AI quota exceeded. The free-tier daily limit has been reached. Please try again later.";
    res
      .status(503)
      .set("Retry-After", String(err.retryAfterSeconds))
      .json({
        success: false,
        code: "RATE_LIMIT",
        message,
        error: message,
        retryAfter: err.retryAfterSeconds,
      });
    return;
  }

  if (err instanceof GeminiApiKeyError) {
    logger.error({ err }, `${context}: invalid or missing API key`);
    const message = "AI service is not configured. The API key is missing or invalid.";
    res.status(503).json({ success: false, code: "API_KEY_ERROR", message, error: message });
    return;
  }

  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes("GEMINI_API_KEY") || msg.includes("API key") || msg.includes("UNAUTHENTICATED")) {
    logger.error({ err }, `${context}: invalid or missing API key`);
    const message = "AI service is not configured. The API key is missing or invalid.";
    res.status(503).json({ success: false, code: "API_KEY_ERROR", message, error: message });
    return;
  }

  if (
    msg.includes("network") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("fetch failed") ||
    msg.includes("UNAVAILABLE")
  ) {
    logger.error({ err }, `${context}: network error`);
    const message = "AI service is unreachable. Please check your network connection and try again.";
    res.status(503).json({ success: false, code: "NETWORK_ERROR", message, error: message });
    return;
  }

  logger.error({ err }, `${context} failed`);
  const message = `AI service error: ${msg}`;
  res.status(500).json({ success: false, code: "AI_ERROR", message, error: message });
}

/** Return 503 immediately when the Gemini client is not initialised. */
function requireGemini(res: IntelResponse, context: string): boolean {
  if (!gemini) {
    const message = "AI service is not configured. The GEMINI_API_KEY secret is missing.";
    res.status(503).json({ success: false, code: "API_KEY_ERROR", message, error: message });
    logger.warn(`${context}: GEMINI_API_KEY not set`);
    return false;
  }
  return true;
}

const router = Router();

const CURRENT_YEAR = new Date().getFullYear();

// Rate-limit applies to all intelligence routes.
// requireAuth is applied per-route only where auth is actually needed
// (Pro-gated and usage-tracked endpoints). Public browsing routes
// (trending, search, dashboard-stats) are intentionally unauthenticated.
router.use(intelligenceLimiter);

// ─── AI Product Recommendation ────────────────────────────────────────────────
/** Coerce a value to a bounded, finite number — rejects NaN/Infinity/oversized inputs. */
function num(v: unknown, max = 1_000_000_000): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-max, Math.min(max, n));
}

/** Coerce a value to a length-capped, sanitized string for prompt embedding. */
function str(v: unknown, maxLen: number): string | undefined {
  if (typeof v !== "string") return undefined;
  return v.replace(/[`"\\]/g, "").slice(0, maxLen).trim() || undefined;
}

router.post("/products/recommendation", requireAuth, trackAnalysis, async (req, res) => {
  if (!requireGemini(res, "product recommendation")) return;
  try {
    const raw = req.body as {
      id?: string;
      title?: string;
      category?: string;
      platform?: string;
      aiScore?: number;
      trendScore?: number;
      saturationScore?: number;
      growthPercent?: number;
      profitMarginEst?: number;
      competitorCount?: number;
      saturationLevel?: string;
      trendDirection?: string;
      price?: number;
      priceMin?: number;
      priceMax?: number;
      monthlyOrders?: number;
      revenueEstimate?: number;
      reviewAvg?: number;
      reviewCount?: number;
    };

    // Validate + sanitize all inputs before embedding them in the AI prompt.
    const p = {
      id: str(raw.id, 120),
      title: str(raw.title, 300),
      category: str(raw.category, 80),
      platform: str(raw.platform, 80),
      saturationLevel: str(raw.saturationLevel, 40),
      trendDirection: str(raw.trendDirection, 40),
      aiScore: num(raw.aiScore, 100),
      trendScore: num(raw.trendScore, 100),
      saturationScore: num(raw.saturationScore, 100),
      growthPercent: num(raw.growthPercent, 100_000),
      profitMarginEst: num(raw.profitMarginEst, 100),
      competitorCount: num(raw.competitorCount),
      price: num(raw.price),
      priceMin: num(raw.priceMin),
      priceMax: num(raw.priceMax),
      monthlyOrders: num(raw.monthlyOrders),
      revenueEstimate: num(raw.revenueEstimate),
      reviewAvg: num(raw.reviewAvg, 5),
      reviewCount: num(raw.reviewCount),
    };

    if (!p.title || !p.id) {
      res.status(400).json({ error: "id and title are required" });
      return;
    }

    const cacheKey = `recommendation:${p.id}`;

    const prompt = `You are a professional dropshipping product analyst. Analyze this product and give a clear, data-driven verdict.

Product: ${p.title}
Category: ${p.category ?? "Unknown"}
Platform: ${p.platform ?? "Unknown"}
AI Score: ${p.aiScore ?? 0}/100
Trend Score: ${p.trendScore ?? 0}/100
Saturation Score: ${p.saturationScore ?? 0}/100 (lower = less saturated market)
Saturation Level: ${p.saturationLevel ?? "unknown"}
Growth Rate: +${p.growthPercent ?? 0}%
Trend Direction: ${p.trendDirection ?? "stable"}
Monthly Orders: ${p.monthlyOrders ?? 0}
Revenue Estimate: $${p.revenueEstimate ?? 0}/month
Profit Margin Estimate: ${p.profitMarginEst ?? 0}%
Competitor Count: ${p.competitorCount ?? 0} known stores
Selling Price: $${p.price ?? 0}
Supplier Price Range: $${p.priceMin ?? 0} - $${p.priceMax ?? 0}
Customer Reviews: ${p.reviewCount ?? 0} reviews, avg ${p.reviewAvg ?? 0}/5

Based on this data, provide:
1. A verdict: "sell" (strong opportunity, act now), "watch" (monitor but wait), or "avoid" (poor metrics or over-saturated)
2. A confidence score 0-100 for your verdict
3. 3-4 specific, data-backed reasons for your verdict
4. A concise 2-3 sentence market analysis
5. 2 key risks to be aware of

Return ONLY valid JSON, no markdown:
{
  "verdict": "sell",
  "confidence": 85,
  "reasons": [
    "Specific reason referencing actual metric values",
    "Another specific data-backed reason",
    "Third supporting point"
  ],
  "analysis": "2-3 sentence analysis of why this is or isn't a strong dropshipping opportunity right now.",
  "keyRisks": ["Risk with specific detail", "Second risk with context"]
}`;

    const data = await generateJSON<{
      verdict: "sell" | "watch" | "avoid";
      confidence: number;
      reasons: string[];
      analysis: string;
      keyRisks: string[];
    }>(prompt, cacheKey, 3600);

    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "generate product recommendation");
  }
});

// ─── Trending Products ────────────────────────────────────────────────────────
router.get("/products/trending", async (req, res) => {
  if (!requireGemini(res, "trending products")) return;

  const country = String(req.query["country"] ?? "US");
  const category = String(req.query["category"] ?? "all");
  const limit = Math.min(Math.max(1, parseInt(String(req.query["limit"] ?? "20"), 10) || 20), 40);
  const cacheKey = `trending:${country}:${category}:${limit}`;

  try {
    const prompt = `You are a professional ecommerce product intelligence analyst with deep knowledge of AliExpress, Amazon, and TikTok Shop trends in ${CURRENT_YEAR}.

Generate a JSON object with ${limit} currently trending dropshipping products for the ${country} market${category !== "all" ? ` in the "${category}" category` : ""}.

Use REAL product categories you know are trending: LED strip lights, portable blenders, posture correctors, magnetic phone holders, acupressure mats, pet grooming tools, mini projectors, smart water bottles, resistance bands, face massagers, kitchen gadgets, etc.

Vary the AI scores realistically — not everything is a winner. Include some at 45, 60, 75, 88, 92.

Return ONLY valid JSON (no markdown, no code blocks, no explanation):
{
  "products": [
    {
      "id": "unique-slug-string",
      "title": "Full Product Name",
      "description": "2-3 sentence description of what the product is and why it sells well.",
      "category": "Category Name",
      "platform": "aliexpress",
      "price": 29.99,
      "priceMin": 3.50,
      "priceMax": 45.00,
      "aiScore": 85,
      "trendScore": 88,
      "saturationScore": 30,
      "growthPercent": 145.5,
      "monthlyOrders": 15420,
      "totalOrders": 185000,
      "revenueEstimate": 461580,
      "profitMarginEst": 67.5,
      "competitorCount": 45,
      "reviewCount": 8540,
      "reviewAvg": 4.6,
      "shippingDays": 7,
      "countryOrigin": "CN",
      "isHot": true,
      "isTrending": true,
      "tags": ["viral", "tiktok", "home"],
      "supplierName": "TopShine Electronics Co.",
      "trendDirection": "up",
      "saturationLevel": "low",
      "trendHistory": [45, 52, 61, 70, 82, 91, 104]
    }
  ]
}`;

    const data = await generateJSON<{ products: unknown[] }>(prompt, cacheKey, 600);
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "get trending products");
  }
});

// ─── Daily AI Picks (Pro only) ────────────────────────────────────────────────
router.get("/products/daily-picks", requireAuth, requirePro, async (req, res) => {
  if (!requireGemini(res, "daily picks")) return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const cacheKey = `daily-picks:${today}`;

    const prompt = `You are a product intelligence AI. Today is ${today}.

Generate a JSON object with 6 hand-picked "Daily AI Picks" — products with extremely high potential that a dropshipper should act on TODAY. These are urgent opportunities based on early trend signals.

Focus on products that are: newly viral on TikTok, seasonal opportunity windows, unusually low competition with high demand, or emerging trends before saturation.

Return ONLY valid JSON:
{
  "picks": [
    {
      "id": "unique-slug",
      "title": "Product Name",
      "description": "Why this is today's pick — specific, urgent reason.",
      "category": "Category",
      "platform": "aliexpress|amazon|tiktok",
      "price": 24.99,
      "priceMin": 2.50,
      "priceMax": 35.00,
      "aiScore": 91,
      "trendScore": 95,
      "saturationScore": 15,
      "growthPercent": 230.0,
      "monthlyOrders": 22000,
      "revenueEstimate": 550000,
      "profitMarginEst": 72.0,
      "competitorCount": 8,
      "reviewCount": 1200,
      "reviewAvg": 4.8,
      "shippingDays": 5,
      "countryOrigin": "CN",
      "isHot": true,
      "isTrending": true,
      "tags": ["urgent", "low-competition"],
      "supplierName": "Supplier Name",
      "trendDirection": "up",
      "saturationLevel": "low",
      "trendHistory": [20, 35, 55, 80, 110, 155, 230],
      "pickReason": "One sentence urgent reason why today specifically"
    }
  ]
}`;

    const data = await generateJSON<{ picks: unknown[] }>(prompt, cacheKey, 3600);
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "get daily picks");
  }
});

/** Strip characters that could break prompt formatting or cause injection */
function sanitizePromptInput(raw: string, maxLen = 300): string {
  return raw.replace(/[`"\\]/g, "").slice(0, maxLen).trim();
}

// ─── Product Search ───────────────────────────────────────────────────────────
router.get("/products/search", async (req, res) => {
  if (!requireGemini(res, "product search")) return;

  const rawQ = String(req.query["q"] ?? "");
  if (rawQ.length > 300) {
    res.status(400).json({ error: "Search query too long (max 300 characters)" });
    return;
  }
  const q = sanitizePromptInput(rawQ);
  const category = sanitizePromptInput(String(req.query["category"] ?? "all"), 60);
  const platform = sanitizePromptInput(String(req.query["platform"] ?? "all"), 40);
  const minScore = Math.max(0, Math.min(100, parseFloat(String(req.query["minScore"] ?? "0")) || 0));
  const maxPrice = Math.max(0, Math.min(100_000, parseFloat(String(req.query["maxPrice"] ?? "9999")) || 9999));
  const minProfit = Math.max(0, Math.min(100, parseFloat(String(req.query["minProfit"] ?? "0")) || 0));
  const limit = Math.min(Math.max(1, parseInt(String(req.query["limit"] ?? "20"), 10) || 20), 40);
  const cacheKey = `search:${q}:${category}:${platform}:${minScore}:${maxPrice}:${minProfit}:${limit}`;
  try {

    const prompt = `You are a product intelligence AI. A dropshipper is searching for ecommerce products.

Search query: "${q || "trending products"}"
Filters: category="${category}", platform="${platform}", minAiScore=${minScore}, maxPrice=${maxPrice}, minProfitMargin=${minProfit}%

Generate ${limit} relevant products matching these criteria. Use your real knowledge of ecommerce trends.

Return ONLY valid JSON:
{
  "products": [
    {
      "id": "unique-slug",
      "title": "Product Name",
      "description": "2-3 sentence product description.",
      "category": "Category",
      "platform": "${platform !== "all" ? platform : "aliexpress|amazon|shopify|tiktok"}",
      "price": 29.99,
      "priceMin": 3.00,
      "priceMax": 40.00,
      "aiScore": 82,
      "trendScore": 80,
      "saturationScore": 35,
      "growthPercent": 120.0,
      "monthlyOrders": 12000,
      "totalOrders": 144000,
      "revenueEstimate": 360000,
      "profitMarginEst": 65.0,
      "competitorCount": 55,
      "reviewCount": 6200,
      "reviewAvg": 4.5,
      "shippingDays": 8,
      "countryOrigin": "CN",
      "isHot": false,
      "isTrending": true,
      "tags": ["home", "lifestyle"],
      "supplierName": "Quality Source Ltd.",
      "trendDirection": "up",
      "saturationLevel": "medium",
      "trendHistory": [60, 65, 72, 78, 85, 90, 96]
    }
  ],
  "total": ${limit},
  "query": "${q}"
}`;

    const data = await generateJSON<{ products: unknown[]; total: number; query: string }>(
      prompt,
      cacheKey,
      300
    );
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "search products");
  }
});

// ─── Trending Ads (Pro only) ──────────────────────────────────────────────────
router.get("/ads", requireAuth, requirePro, async (req, res) => {
  if (!requireGemini(res, "ads")) return;

  const platform = String(req.query["platform"] ?? "all");
  const limit = Math.min(Math.max(1, parseInt(String(req.query["limit"] ?? "20"), 10) || 20), 40);
  const cacheKey = `ads:${platform}:${limit}`;

  try {
    const prompt = `You are an ad intelligence analyst. Generate ${limit} currently running viral ecommerce ads${platform !== "all" ? ` on ${platform}` : " across Facebook, TikTok, and Instagram"}.

These should be REAL ad types you know advertisers run for dropshipping products in ${CURRENT_YEAR}: beauty gadgets, home products, fitness tools, pet products, etc.

Return ONLY valid JSON:
{
  "ads": [
    {
      "id": "ad-unique-slug",
      "platform": "facebook|tiktok|instagram",
      "advertiserName": "Store Name",
      "advertiserDomain": "storename.com",
      "adType": "video|image|carousel",
      "headline": "Ad headline text",
      "bodyText": "2-3 sentence ad copy that would be used.",
      "estimatedSpend": 45000,
      "likesCount": 12500,
      "sharesCount": 3200,
      "commentsCount": 890,
      "runningDays": 28,
      "isStillRunning": true,
      "targetCountries": ["US", "CA", "AU"],
      "category": "Category",
      "engagementRate": 0.085,
      "productTitle": "The product being advertised",
      "ctaText": "Shop Now|Learn More|Buy Now",
      "estimatedConversions": 1240
    }
  ]
}`;

    const data = await generateJSON<{ ads: unknown[] }>(prompt, cacheKey, 600);
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "get ads");
  }
});

// ─── Top Competitors (Pro only) ───────────────────────────────────────────────
router.get("/competitors", requireAuth, requirePro, async (req, res) => {
  if (!requireGemini(res, "competitors")) return;

  const category = String(req.query["category"] ?? "all");
  const limit = Math.min(Math.max(1, parseInt(String(req.query["limit"] ?? "15"), 10) || 15), 30);
  const cacheKey = `competitors:${category}:${limit}`;

  try {

    const prompt = `You are a competitor intelligence analyst for ecommerce. Generate data for ${limit} successful Shopify dropshipping stores${category !== "all" ? ` in the "${category}" niche` : ""}.

These should represent realistic Shopify stores with realistic traffic and revenue numbers.

Return ONLY valid JSON:
{
  "competitors": [
    {
      "id": "store-slug",
      "name": "Store Name",
      "domain": "storename.com",
      "monthlyTrafficEst": 185000,
      "monthlyRevenueEst": 280000,
      "productCount": 124,
      "trafficGrowth30d": 23.5,
      "revenueGrowth30d": 18.2,
      "topCategories": ["Home & Living", "Gadgets"],
      "shopifyTheme": "Dawn|Debut|Sense|Impact",
      "country": "US",
      "trackingPixels": {
        "facebook": true,
        "tiktok": true,
        "google": true
      },
      "techStack": ["Klaviyo", "ReConvert", "Loox", "PageFly"],
      "avgProductPrice": 34.99,
      "bestSellerTitle": "Their top product name",
      "adSpendEst": 35000
    }
  ]
}`;

    const data = await generateJSON<{ competitors: unknown[] }>(prompt, cacheKey, 900);
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "get competitors");
  }
});

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
router.get("/dashboard-stats", async (req, res) => {
  if (!requireGemini(res, "dashboard stats")) return;

  const today = new Date().toISOString().slice(0, 10);
  const cacheKey = `dashboard-stats:${today}`;

  try {

    const prompt = `Generate realistic ecommerce product intelligence platform dashboard statistics for ${today}.

Return ONLY valid JSON:
{
  "stats": {
    "productsTracked": 2847420,
    "trendingToday": 1842,
    "newOpportunities": 234,
    "avgProfitMargin": 64.5,
    "hotCategories": ["Home & Kitchen", "Beauty", "Pet Supplies", "Fitness", "Tech Gadgets"],
    "totalAdsTracked": 847200,
    "activeStores": 124800,
    "marketGrowthPct": 12.4
  },
  "marketInsights": [
    {
      "title": "Insight title",
      "description": "1-2 sentence market insight relevant to dropshippers right now.",
      "trend": "up|down|neutral",
      "category": "Category",
      "urgency": "high|medium|low"
    }
  ]
}

Make marketInsights array have 4 items with real actionable insights for ${CURRENT_YEAR}.`;

    const data = await generateJSON<{
      stats: Record<string, unknown>;
      marketInsights: unknown[];
    }>(prompt, cacheKey, 3600);
    res.json(data);
  } catch (err) {
    handleIntelError(err, res, "get dashboard stats");
  }
});

// ─── AI Chat (SSE Streaming) — usage-tracked for free users ──────────────────
router.post("/chat/stream", requireAuth, trackAnalysis, async (req, res) => {
  if (!requireGemini(res, "chat stream")) return;

  const { message, history: rawHistory = [] } = req.body as {
    message?: unknown;
    history?: unknown;
  };

  const trimmed = typeof message === "string" ? message.trim() : "";
  if (!trimmed) {
    res.status(400).json({ error: "message is required" });
    return;
  }
  if (trimmed.length > 4000) {
    res.status(400).json({ error: "Message too long (max 4000 characters)" });
    return;
  }

  // Validate history: must be an array of {role, content} with sane bounds.
  if (!Array.isArray(rawHistory)) {
    res.status(400).json({ error: "history must be an array" });
    return;
  }
  const history = rawHistory
    .filter(
      (m): m is { role: string; content: string } =>
        !!m && typeof m === "object" &&
        typeof (m as { role?: unknown }).role === "string" &&
        typeof (m as { content?: unknown }).content === "string",
    )
    .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  try {
    const systemInstruction = `You are ProductIntel AI, a world-class ecommerce product research analyst and dropshipping expert.

You have deep expertise in:
- Finding winning products on AliExpress, Amazon, and TikTok Shop
- Analyzing ad performance on Facebook, TikTok, and Instagram
- Shopify store analysis and competitor research
- Identifying trending products before they saturate
- Calculating profit margins, ROAS, and LTV
- Supplier evaluation and sourcing strategies
- Seasonal product timing and demand forecasting

You provide specific, data-driven analysis. When asked about products, give realistic estimated metrics (orders, revenue, margins). When asked about trends, reference real market patterns you know.

Be concise but thorough. Use line breaks for readability. Do not use emojis. Do not use markdown headers.`;

    const contents = [
      ...history.slice(-10).map((m) => ({
        role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
        parts: [{ text: m.content }],
      })),
      { role: "user" as const, parts: [{ text: trimmed }] },
    ];

    const stream = gemini!.models.generateContentStream({
      model: "gemini-2.0-flash",
      contents,
      config: {
        systemInstruction,
        maxOutputTokens: 8192,
      },
    });

    for await (const chunk of await stream) {
      const text = chunk.text;
      if (text) {
        res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    logger.error({ err }, "Chat stream error");
    let code = "AI_ERROR";
    let message = `AI service error: ${err instanceof Error ? err.message : String(err)}`;
    if (err instanceof GeminiRateLimitError) {
      code = "RATE_LIMIT";
      message = "AI quota exceeded. The free-tier daily limit has been reached. Please try again later.";
    } else if (err instanceof GeminiApiKeyError) {
      code = "API_KEY_ERROR";
      message = "AI service is not configured. The API key is missing or invalid.";
    }
    res.write(`data: ${JSON.stringify({ success: false, code, error: message, done: true })}\n\n`);
    res.end();
  }
});

export default router;
