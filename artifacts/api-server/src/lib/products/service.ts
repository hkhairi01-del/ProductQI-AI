import { logger } from "../logger";
import { AliExpressAdapter, aliExpressConfigFromEnv } from "./aliexpress";
import { EbayAdapter, ebayConfigFromEnv } from "./ebay";
import { EtsyAdapter, etsyConfigFromEnv } from "./etsy";
import { scoreProduct } from "./scoring";
import { tiktokProviderFromEnv, type TikTokProvider } from "./tiktok";
import type {
  FetchFn,
  NormalisedProduct,
  ProductListResult,
  ProductSource,
  SourcesStatus,
} from "./types";

/**
 * Real-data product service: fans out to configured source adapters,
 * scores deterministically, caches (in-memory TTL; DB persistence +
 * labelled stale fallback when DATABASE_URL is set), and reports
 * per-source status honestly. Unconfigured sources make no calls and
 * contribute no products — the result is an honest empty list, never
 * fabricated filler.
 *
 * Env: ALIEXPRESS_APP_KEY / ALIEXPRESS_APP_SECRET / ALIEXPRESS_TRACKING_ID,
 *      EBAY_CLIENT_ID / EBAY_CLIENT_SECRET / EBAY_MARKETPLACE_ID,
 *      ETSY_ENABLED / ETSY_API_KEY / ETSY_SHARED_SECRET,
 *      TIKTOK_PROVIDER, PRODUCT_DATA_CACHE_TTL_SECONDS (default 900).
 */

export type SourceFilter = "all" | ProductSource;

interface CacheEntry {
  result: ProductListResult;
  storedAt: number;
  expiresAt: number;
}

export interface ProductServiceDeps {
  env?: NodeJS.ProcessEnv;
  fetchFn?: FetchFn;
  now?: () => Date;
}

export class ProductService {
  private env: NodeJS.ProcessEnv;
  private fetchFn: FetchFn;
  private now: () => Date;
  private cache = new Map<string, CacheEntry>();
  private ebay: EbayAdapter | null = null;
  private tiktok: TikTokProvider;

  constructor(deps: ProductServiceDeps = {}) {
    this.env = deps.env ?? process.env;
    this.fetchFn = deps.fetchFn ?? fetch;
    this.now = deps.now ?? (() => new Date());
    this.tiktok = tiktokProviderFromEnv(this.env);
  }

  private cacheTtlMs(): number {
    const s = Number(this.env["PRODUCT_DATA_CACHE_TTL_SECONDS"]);
    return (Number.isFinite(s) && s > 0 ? s : 900) * 1000;
  }

  /** Config-only source status (no upstream calls). */
  sourcesStatus(): SourcesStatus {
    const etsy = etsyConfigFromEnv(this.env);
    return {
      aliexpress: aliExpressConfigFromEnv(this.env)
        ? { status: "ok" }
        : {
            status: "not_configured",
            message:
              "Set ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET and ALIEXPRESS_TRACKING_ID to enable AliExpress hot products / search.",
          },
      ebay: ebayConfigFromEnv(this.env)
        ? { status: "ok" }
        : {
            status: "not_configured",
            message: "Set EBAY_CLIENT_ID and EBAY_CLIENT_SECRET to enable eBay Browse search.",
          },
      etsy: !etsy.enabled
        ? {
            status: "disabled",
            message:
              "Etsy is disabled by default (ETSY_ENABLED=false): new Etsy apps are Seller Apps and commercial cross-seller research is not permitted without written Etsy clarification. Prototype use only.",
          }
        : etsy.apiKeyHeader
          ? { status: "ok" }
          : {
              status: "not_configured",
              message: "ETSY_ENABLED=true but ETSY_API_KEY (keystring:shared_secret) is not set.",
            },
      tiktok: this.tiktok.status(),
    };
  }

  private ebayAdapter(): EbayAdapter | null {
    const cfg = ebayConfigFromEnv(this.env);
    if (!cfg) return null;
    if (!this.ebay) this.ebay = new EbayAdapter(cfg, this.fetchFn, this.now);
    return this.ebay;
  }

  async trending(opts: {
    q?: string;
    limit: number;
    source: SourceFilter;
  }): Promise<ProductListResult> {
    // Without a query, "trending" is only honest from AliExpress hot
    // products; eBay/Etsy have no trending endpoint and are reported
    // unavailable for this mode instead of dressing a generic search
    // up as a trend. With a query, trending behaves like search,
    // sorted by deterministic score.
    if (opts.q) return this.list("search", opts.q, opts.limit, opts.source);
    return this.list("trending", "", opts.limit, opts.source);
  }

  async search(opts: {
    q: string;
    limit: number;
    source: SourceFilter;
  }): Promise<ProductListResult> {
    return this.list("search", opts.q, opts.limit, opts.source);
  }

  private async list(
    mode: "trending" | "search",
    q: string,
    limit: number,
    source: SourceFilter,
  ): Promise<ProductListResult> {
    const cacheKey = `${mode}:${source}:${limit}:${q.toLowerCase()}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }

    const statuses = this.sourcesStatus();
    const requested = (s: ProductSource) => source === "all" || source === s;
    const fetched: Omit<NormalisedProduct, "score">[] = [];
    let anyError = false;

    const run = async (
      s: ProductSource,
      fn: () => Promise<{ products: Omit<NormalisedProduct, "score">[] }>,
    ) => {
      try {
        const { products } = await fn();
        fetched.push(...products);
        statuses[s] = { status: "ok", count: 0 };
      } catch (err) {
        anyError = true;
        const message = err instanceof Error ? err.message : "Source error";
        logger.warn({ source: s, err: message }, "product source fetch failed");
        statuses[s] = { status: "error", message };
      }
    };

    const jobs: Promise<void>[] = [];

    // AliExpress
    if (!requested("aliexpress")) {
      if (statuses.aliexpress.status === "ok")
        statuses.aliexpress = { status: "unavailable", reason: "Not requested (source filter)." };
    } else if (statuses.aliexpress.status === "ok") {
      const cfg = aliExpressConfigFromEnv(this.env)!;
      const adapter = new AliExpressAdapter(cfg, this.fetchFn, this.now);
      jobs.push(
        run("aliexpress", () =>
          mode === "trending" ? adapter.hotProducts(limit) : adapter.search(q, limit),
        ),
      );
    }

    // eBay (search only; no trending endpoint)
    if (!requested("ebay")) {
      if (statuses.ebay.status === "ok")
        statuses.ebay = { status: "unavailable", reason: "Not requested (source filter)." };
    } else if (mode === "trending") {
      if (statuses.ebay.status === "ok")
        statuses.ebay = {
          status: "unavailable",
          reason: "eBay Browse has no trending endpoint; use search with a query.",
        };
    } else if (statuses.ebay.status === "ok") {
      const adapter = this.ebayAdapter()!;
      jobs.push(run("ebay", () => adapter.search(q, limit)));
    }

    // Etsy (search only, disabled by default)
    if (!requested("etsy")) {
      if (statuses.etsy.status === "ok")
        statuses.etsy = { status: "unavailable", reason: "Not requested (source filter)." };
    } else if (mode === "trending") {
      if (statuses.etsy.status === "ok")
        statuses.etsy = {
          status: "unavailable",
          reason: "Etsy has no trending endpoint; use search with a query.",
        };
    } else if (statuses.etsy.status === "ok") {
      const adapter = new EtsyAdapter(etsyConfigFromEnv(this.env), this.fetchFn, this.now);
      jobs.push(run("etsy", () => adapter.search(q, limit)));
    }

    // TikTok: provider stub, never fabricates.
    if (requested("tiktok") && source === "tiktok") {
      const r = mode === "trending" ? await this.tiktok.trending(limit) : await this.tiktok.search(q, limit);
      fetched.push(...r.products);
    }

    await Promise.all(jobs);

    const scored: NormalisedProduct[] = fetched.map((p) => ({
      ...p,
      score: scoreProduct(p),
    }));
    scored.sort((a, b) => (b.score.total ?? -1) - (a.score.total ?? -1));
    const products = scored.slice(0, limit);
    for (const s of Object.keys(statuses) as ProductSource[]) {
      if (statuses[s].status === "ok") {
        statuses[s].count = products.filter((p) => p.source === s).length;
      }
    }

    const result: ProductListResult = {
      dataSource: "real",
      fetchedAt: this.now().toISOString(),
      products,
      sources: statuses,
      cache: { stale: false, ageSeconds: null },
    };

    if (products.length > 0) {
      this.cache.set(cacheKey, {
        result,
        storedAt: Date.now(),
        expiresAt: Date.now() + this.cacheTtlMs(),
      });
      if (this.cache.size > 200) {
        const nowMs = Date.now();
        for (const [k, v] of this.cache) if (v.expiresAt <= nowMs) this.cache.delete(k);
      }
      await this.persist(products).catch((err) =>
        logger.warn({ err: err instanceof Error ? err.message : String(err) }, "product persist failed"),
      );
      return result;
    }

    // Honest empty, unless an upstream error hid previously fetched
    // real data — then serve it clearly labelled stale.
    if (anyError) {
      const stale = await this.staleFallback(cacheKey, mode, q, source, limit);
      if (stale) {
        return { ...stale, sources: statuses };
      }
    }
    return result;
  }

  private labelStale(products: NormalisedProduct[]): NormalisedProduct[] {
    const nowMs = this.now().getTime();
    return products.map((p) => {
      const fetchedMs = Date.parse(p.provenance.fetchedAt);
      return {
        ...p,
        stale: true,
        ageSeconds: Number.isFinite(fetchedMs)
          ? Math.max(0, Math.round((nowMs - fetchedMs) / 1000))
          : undefined,
      };
    });
  }

  private async staleFallback(
    cacheKey: string,
    mode: "trending" | "search",
    q: string,
    source: SourceFilter,
    limit: number,
  ): Promise<ProductListResult | null> {
    const cached = this.cache.get(cacheKey);
    if (cached && cached.result.products.length > 0) {
      const products = this.labelStale(cached.result.products);
      return {
        ...cached.result,
        products,
        cache: {
          stale: true,
          ageSeconds: Math.max(0, Math.round((Date.now() - cached.storedAt) / 1000)),
        },
      };
    }
    const fromDb = await this.loadStaleFromDb(mode, q, source, limit).catch(() => null);
    if (fromDb && fromDb.length > 0) {
      const products = this.labelStale(fromDb);
      const oldest = Math.max(...products.map((p) => p.ageSeconds ?? 0));
      return {
        dataSource: "real",
        fetchedAt: this.now().toISOString(),
        products,
        sources: this.sourcesStatus(),
        cache: { stale: true, ageSeconds: oldest },
      };
    }
    return null;
  }

  // ── DB persistence (only when DATABASE_URL is configured) ──────────

  private dbConfigured(): boolean {
    return Boolean(this.env["DATABASE_URL"]?.trim());
  }

  private async persist(products: NormalisedProduct[]): Promise<void> {
    if (!this.dbConfigured() || products.length === 0) return;
    const { db, products: productsTable, productSnapshots } = await import("@workspace/db");
    for (const p of products) {
      const { score: _score, stale: _stale, ageSeconds: _age, ...fields } = p;
      const fetchedAt = new Date(p.provenance.fetchedAt);
      const [row] = await db
        .insert(productsTable)
        .values({
          source: p.source,
          externalId: p.sourceId,
          title: p.title,
          sourceUrl: p.sourceUrl,
          imageUrl: p.imageUrl,
          category: p.category,
          fields,
          provenance: p.provenance,
          fetchedAt,
        })
        .onConflictDoUpdate({
          target: [productsTable.source, productsTable.externalId],
          set: {
            title: p.title,
            sourceUrl: p.sourceUrl,
            imageUrl: p.imageUrl,
            category: p.category,
            fields,
            provenance: p.provenance,
            fetchedAt,
            updatedAt: new Date(),
          },
        })
        .returning({ id: productsTable.id });
      if (row) {
        await db.insert(productSnapshots).values({
          productId: row.id,
          source: p.source,
          externalId: p.sourceId,
          fields,
          provenance: p.provenance,
          fetchedAt,
        });
      }
    }
  }

  private async loadStaleFromDb(
    mode: "trending" | "search",
    q: string,
    source: SourceFilter,
    limit: number,
  ): Promise<NormalisedProduct[] | null> {
    if (!this.dbConfigured()) return null;
    const { db, products: productsTable } = await import("@workspace/db");
    const { and, desc, eq, ilike } = await import("drizzle-orm");
    const conditions = [];
    if (source !== "all") conditions.push(eq(productsTable.source, source));
    if (mode === "search" && q) conditions.push(ilike(productsTable.title, `%${q}%`));
    const rows = await db
      .select()
      .from(productsTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(productsTable.fetchedAt))
      .limit(limit);
    return rows.map((r) => {
      const fields = r.fields as Omit<NormalisedProduct, "score">;
      return { ...fields, score: scoreProduct(fields) };
    });
  }

  /**
   * Dashboard counts computed only from our own fetched-product store.
   * Without a database every count is null — no invented totals.
   */
  async dashboardStats(): Promise<{
    productsTracked: number | null;
    snapshotsLast24h: number | null;
    bySource: Record<string, number> | null;
    lastFetchedAt: string | null;
    database: "ok" | "not_configured" | "error";
  }> {
    if (!this.dbConfigured()) {
      return {
        productsTracked: null,
        snapshotsLast24h: null,
        bySource: null,
        lastFetchedAt: null,
        database: "not_configured",
      };
    }
    try {
      const { db, products: productsTable, productSnapshots } = await import("@workspace/db");
      const { count, gte, max } = await import("drizzle-orm");
      const [total] = await db.select({ value: count() }).from(productsTable);
      const grouped = await db
        .select({ source: productsTable.source, value: count() })
        .from(productsTable)
        .groupBy(productsTable.source);
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [snaps] = await db
        .select({ value: count() })
        .from(productSnapshots)
        .where(gte(productSnapshots.fetchedAt, since));
      const [last] = await db
        .select({ value: max(productsTable.fetchedAt) })
        .from(productsTable);
      return {
        productsTracked: total?.value ?? 0,
        snapshotsLast24h: snaps?.value ?? 0,
        bySource: Object.fromEntries(grouped.map((g) => [g.source, g.value])),
        lastFetchedAt: last?.value ? new Date(last.value).toISOString() : null,
        database: "ok",
      };
    } catch (err) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "dashboard stats DB query failed (schema pushed?)",
      );
      return {
        productsTracked: null,
        snapshotsLast24h: null,
        bySource: null,
        lastFetchedAt: null,
        database: "error",
      };
    }
  }
}

/** Shared instance for routes (env read at construction; eBay token cached). */
export const productService = new ProductService();
