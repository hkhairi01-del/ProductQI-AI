import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  AliExpressAdapter,
  aliExpressTimestamp,
  extractAliExpressProducts,
  mapAliExpressProduct,
  signAliExpressParams,
} from "../src/lib/products/aliexpress";
import { EbayAdapter, mapEbayItem } from "../src/lib/products/ebay";
import { EtsyAdapter, mapEtsyListing } from "../src/lib/products/etsy";
import { scoreProduct } from "../src/lib/products/scoring";
import { ProductService } from "../src/lib/products/service";
import { ALIEXPRESS_FIXTURE, EBAY_FIXTURE, ETSY_FIXTURE } from "./fixtures";

const FETCHED_AT = "2026-12-17T00:00:00.000Z";

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

// ── Scoring ────────────────────────────────────────────────────────────────

test("score: no fetched signals => total null, confidence 0, all components null", () => {
  const s = scoreProduct({
    price: null, supplierPrice: null, rating: null, reviewCount: null,
    orders: null, competitionCount: null,
  });
  assert.equal(s.total, null);
  assert.equal(s.confidence, 0);
  assert.deepEqual(s.breakdown, { demand: null, competition: null, margin: null, quality: null });
  assert.equal(s.formulaVersion, "v1");
});

test("score: margin only when both prices exist in same currency", () => {
  const both = scoreProduct({
    price: { amount: 25, currency: "USD" },
    supplierPrice: { amount: 10, currency: "USD" },
    rating: null, reviewCount: null, orders: null, competitionCount: null,
  });
  assert.equal(both.breakdown.margin, 60);
  assert.equal(both.confidence, 0.25);

  const oneSide = scoreProduct({
    price: { amount: 25, currency: "USD" }, supplierPrice: null,
    rating: null, reviewCount: null, orders: null, competitionCount: null,
  });
  assert.equal(oneSide.breakdown.margin, null);

  const fxMismatch = scoreProduct({
    price: { amount: 25, currency: "USD" },
    supplierPrice: { amount: 10, currency: "EUR" },
    rating: null, reviewCount: null, orders: null, competitionCount: null,
  });
  assert.equal(fxMismatch.breakdown.margin, null);
});

test("score: demand/competition/quality are deterministic and bounded", () => {
  const s = scoreProduct({
    price: null, supplierPrice: null, rating: 5, reviewCount: 5000,
    orders: 10000, competitionCount: 0,
  });
  assert.equal(s.breakdown.demand, 100); // orders saturate + reviews saturate
  assert.equal(s.breakdown.competition, 100);
  assert.equal(s.breakdown.quality, 100);
  assert.equal(s.confidence, 0.75); // margin missing
  assert.equal(s.total, 100);

  const crowded = scoreProduct({
    price: null, supplierPrice: null, rating: null, reviewCount: null,
    orders: null, competitionCount: 100000,
  });
  assert.equal(crowded.breakdown.competition, 0);
});

// ── AliExpress ─────────────────────────────────────────────────────────────

test("aliexpress signing: HMAC-SHA256 over sorted key+value, uppercase hex", () => {
  const params = { method: "aliexpress.affiliate.hotproduct.query", app_key: "123", timestamp: "2026-12-17 08:00:00", sign_method: "sha256", empty: "" };
  const expected = createHmac("sha256", "test-secret")
    .update("app_key123methodaliexpress.affiliate.hotproduct.querysign_methodsha256timestamp2026-12-17 08:00:00")
    .digest("hex")
    .toUpperCase();
  assert.equal(signAliExpressParams(params, "test-secret"), expected);
  assert.equal(aliExpressTimestamp(new Date("2026-12-17T00:00:00.000Z")), "2026-12-17 08:00:00");
});

test("aliexpress mapping: supplier price, orders, evaluate % is not a star rating", () => {
  const { items, total } = extractAliExpressProducts(ALIEXPRESS_FIXTURE);
  assert.equal(total, 1234);
  const p = mapAliExpressProduct(items[0]!, FETCHED_AT)!;
  assert.equal(p.id, "aliexpress:1005000000000001");
  assert.equal(p.price, null);
  assert.deepEqual(p.supplierPrice, { amount: 8.5, currency: "USD" });
  assert.equal(p.orders, 3200);
  assert.equal(p.rating, null);
  assert.equal(p.evaluateRatePercent, 95);
  assert.equal(p.reviewCount, null);
  assert.equal(p.competitionCount, null);
  assert.ok(p.provenance.fieldsUsed.includes("lastest_volume"));

  const p2 = mapAliExpressProduct(items[1]!, FETCHED_AT)!;
  assert.equal(p2.rating, 4.7);
  assert.equal(p2.orders, null);
});

test("aliexpress adapter: signed POST to /sync, mocked upstream", async () => {
  let seenUrl = "";
  let seenBody = "";
  const fetchFn = (async (url: string, init?: RequestInit) => {
    seenUrl = url;
    seenBody = String(init?.body ?? "");
    return jsonResponse(ALIEXPRESS_FIXTURE);
  }) as typeof fetch;
  const adapter = new AliExpressAdapter(
    { appKey: "test-key", appSecret: "test-secret", trackingId: "test-track" },
    fetchFn,
    () => new Date(FETCHED_AT),
  );
  const result = await adapter.hotProducts(10);
  assert.equal(result.products.length, 2);
  assert.ok(seenUrl.startsWith("https://api-sg.aliexpress.com/sync?"));
  assert.ok(seenUrl.includes("method=aliexpress.affiliate.hotproduct.query"));
  assert.ok(seenUrl.includes("sign="));
  assert.ok(!seenUrl.includes("test-secret"));
  assert.ok(seenBody.includes("tracking_id=test-track"));
});

// ── eBay ───────────────────────────────────────────────────────────────────

test("ebay mapping: price + competition, no invented rating/orders", () => {
  const p = mapEbayItem(EBAY_FIXTURE.itemSummaries[0]!, EBAY_FIXTURE.total, FETCHED_AT)!;
  assert.deepEqual(p.price, { amount: 24.99, currency: "USD" });
  assert.equal(p.supplierPrice, null);
  assert.equal(p.competitionCount, 5432);
  assert.equal(p.rating, null);
  assert.equal(p.orders, null);
  assert.equal(p.sellerFeedbackPercent, 99.1);
  assert.equal(p.category, "Small Kitchen Appliances");
});

test("ebay adapter: OAuth client-credentials then Browse search, mocked upstream", async () => {
  const calls: string[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push(url);
    if (url.includes("/identity/v1/oauth2/token")) {
      assert.match(String((init?.headers as Record<string, string>)["authorization"]), /^Basic /);
      assert.ok(String(init?.body).includes("grant_type=client_credentials"));
      return jsonResponse({ access_token: "test-token", expires_in: 7200 });
    }
    assert.equal((init?.headers as Record<string, string>)["authorization"], "Bearer test-token");
    assert.equal((init?.headers as Record<string, string>)["x-ebay-c-marketplace-id"], "EBAY_US");
    return jsonResponse(EBAY_FIXTURE);
  }) as typeof fetch;
  const adapter = new EbayAdapter(
    { clientId: "id", clientSecret: "secret", marketplaceId: "EBAY_US" },
    fetchFn,
    () => new Date(FETCHED_AT),
  );
  const result = await adapter.search("blender", 10);
  assert.equal(result.products.length, 1);
  assert.equal(result.total, 5432);
  assert.equal(calls.length, 2);
});

// ── Etsy ───────────────────────────────────────────────────────────────────

test("etsy mapping: price amount/divisor, favorites, competition", () => {
  const p = mapEtsyListing(ETSY_FIXTURE.results[0]!, ETSY_FIXTURE.count, FETCHED_AT)!;
  assert.deepEqual(p.price, { amount: 25.99, currency: "USD" });
  assert.equal(p.favorites, 432);
  assert.equal(p.competitionCount, 987);
  assert.equal(p.orders, null);
  assert.equal(p.rating, 4.9);
});

test("etsy adapter: disabled makes no calls; enabled sends x-api-key pair", async () => {
  let calls = 0;
  const fetchFn = (async (_url: string, init?: RequestInit) => {
    calls++;
    assert.equal((init?.headers as Record<string, string>)["x-api-key"], "keystring:sharedsecret");
    return jsonResponse(ETSY_FIXTURE);
  }) as typeof fetch;
  const disabled = new EtsyAdapter({ enabled: false, apiKeyHeader: "keystring:sharedsecret" }, fetchFn);
  await assert.rejects(() => disabled.search("mug", 10));
  assert.equal(calls, 0);
  const enabled = new EtsyAdapter(
    { enabled: true, apiKeyHeader: "keystring:sharedsecret" },
    fetchFn,
    () => new Date(FETCHED_AT),
  );
  const result = await enabled.search("mug", 10);
  assert.equal(result.products.length, 1);
  assert.equal(calls, 1);
});

// ── Service orchestration ──────────────────────────────────────────────────

test("service: no sources configured => honest empty with per-source status", async () => {
  const svc = new ProductService({ env: {}, fetchFn: (async () => { throw new Error("must not be called"); }) as typeof fetch });
  const result = await svc.trending({ limit: 20, source: "all" });
  assert.equal(result.dataSource, "real");
  assert.deepEqual(result.products, []);
  assert.equal(result.sources.aliexpress.status, "not_configured");
  assert.equal(result.sources.ebay.status, "not_configured");
  assert.equal(result.sources.etsy.status, "disabled");
  assert.equal(result.sources.tiktok.status, "unavailable");
  assert.ok(result.sources.tiktok.reason);
});

test("service: search merges mocked eBay, scores, caches; trending labels eBay unavailable", async () => {
  let ebayCalls = 0;
  const fetchFn = (async (url: string) => {
    if (url.includes("/identity/v1/oauth2/token")) return jsonResponse({ access_token: "t", expires_in: 7200 });
    ebayCalls++;
    return jsonResponse(EBAY_FIXTURE);
  }) as typeof fetch;
  const svc = new ProductService({
    env: { EBAY_CLIENT_ID: "id", EBAY_CLIENT_SECRET: "secret" },
    fetchFn,
    now: () => new Date(FETCHED_AT),
  });
  const first = await svc.search({ q: "blender", limit: 20, source: "all" });
  assert.equal(first.products.length, 1);
  assert.equal(first.sources.ebay.status, "ok");
  assert.equal(first.sources.ebay.count, 1);
  assert.equal(first.sources.aliexpress.status, "not_configured");
  assert.ok(first.products[0]!.score.total != null);
  assert.equal(first.products[0]!.score.breakdown.demand, null);

  const second = await svc.search({ q: "blender", limit: 20, source: "all" });
  assert.equal(second.products.length, 1);
  assert.equal(ebayCalls, 1); // in-memory cache hit

  const trending = await svc.trending({ limit: 20, source: "all" });
  assert.deepEqual(trending.products, []);
  assert.equal(trending.sources.ebay.status, "unavailable");
});

test("service: upstream error after success serves labelled stale cache", async () => {
  let fail = false;
  const fetchFn = (async (url: string) => {
    if (url.includes("/identity/v1/oauth2/token")) return jsonResponse({ access_token: "t", expires_in: 7200 });
    if (fail) return new Response("boom", { status: 500 });
    return jsonResponse(EBAY_FIXTURE);
  }) as typeof fetch;
  const svc = new ProductService({
    env: { EBAY_CLIENT_ID: "id", EBAY_CLIENT_SECRET: "secret", PRODUCT_DATA_CACHE_TTL_SECONDS: "0.001" },
    fetchFn,
  });
  const first = await svc.search({ q: "blender", limit: 20, source: "ebay" });
  assert.equal(first.products.length, 1);
  await new Promise((r) => setTimeout(r, 10));
  fail = true;
  const stale = await svc.search({ q: "blender", limit: 20, source: "ebay" });
  assert.equal(stale.products.length, 1);
  assert.equal(stale.cache.stale, true);
  assert.equal(stale.products[0]!.stale, true);
  assert.equal(stale.sources.ebay.status, "error");
});

test("service: dashboard stats without DB are null, never invented", async () => {
  const svc = new ProductService({ env: {} });
  const stats = await svc.dashboardStats();
  assert.equal(stats.productsTracked, null);
  assert.equal(stats.database, "not_configured");
});
