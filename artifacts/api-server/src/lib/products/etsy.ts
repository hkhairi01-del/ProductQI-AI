import {
  numOrNull,
  strOrNull,
  SourceError,
  type AdapterResult,
  type FetchFn,
  type NormalisedProduct,
} from "./types";

/**
 * Etsy Open API v3 — public active-listing search (PROTOTYPE ONLY).
 *
 * Official docs (verified 2026-12-17):
 *   https://developer.etsy.com/documentation/essentials/requests/
 *   GET https://openapi.etsy.com/v3/application/listings/active
 *     ?keywords=..&limit=..&includes=Images,Shop   (findAllListingsActive)
 *   Header: x-api-key: <keystring>:<shared_secret>
 *   (Etsy requires the colon-joined pair since Jan 2026; a bare
 *   keystring is rejected.)
 * Response: { count, results: [{ listing_id, title, url,
 *   price:{amount, divisor, currency_code}, num_favorers, quantity,
 *   taxonomy_id, tags, images:[{url_570xN}], shop:{review_average,
 *   review_count} }] }
 *
 * ACCESS WARNING: new Etsy apps are Seller Apps (own shop only,
 * commercial cross-seller research not permitted); Commercial Access
 * requires a pre-existing approved Personal App. This adapter is
 * therefore disabled by default (ETSY_ENABLED=false) and must only be
 * enabled for prototyping with the owner's own Seller App key, or
 * after written commercial clarification from Etsy. When disabled it
 * makes NO calls and reports status "disabled".
 *
 * Env: ETSY_ENABLED (default false), ETSY_API_KEY (keystring, or the
 *      full "keystring:shared_secret" pair), ETSY_SHARED_SECRET
 *      (optional, composed with ETSY_API_KEY when the key has no colon).
 */

export interface EtsyConfig {
  enabled: boolean;
  apiKeyHeader: string | null;
}

export function etsyConfigFromEnv(env: NodeJS.ProcessEnv = process.env): EtsyConfig {
  const enabled = (env["ETSY_ENABLED"]?.trim().toLowerCase() ?? "false") === "true";
  const key = env["ETSY_API_KEY"]?.trim();
  const secret = env["ETSY_SHARED_SECRET"]?.trim();
  let apiKeyHeader: string | null = null;
  if (key && key.includes(":")) apiKeyHeader = key;
  else if (key && secret) apiKeyHeader = `${key}:${secret}`;
  else if (key) apiKeyHeader = key; // bare keystring: Etsy will reject; surfaced as error
  return { enabled, apiKeyHeader };
}

type RawListing = Record<string, unknown>;

export function mapEtsyListing(
  raw: RawListing,
  competitionCount: number | null,
  fetchedAt: string,
): Omit<NormalisedProduct, "score"> | null {
  const listingId = numOrNull(raw["listing_id"]);
  const sourceId = listingId != null ? String(listingId) : strOrNull(raw["listing_id"]);
  const title = strOrNull(raw["title"]);
  if (!sourceId || !title) return null;

  const fieldsUsed: string[] = ["listing_id", "title"];
  const sourceUrl = strOrNull(raw["url"]);
  if (sourceUrl) fieldsUsed.push("url");

  const images = raw["images"] as Record<string, unknown>[] | undefined;
  const imageUrl =
    Array.isArray(images) && images[0]
      ? (strOrNull(images[0]["url_570xN"]) ?? strOrNull(images[0]["url_fullxfull"]))
      : null;
  if (imageUrl) fieldsUsed.push("images[0].url_570xN");

  const priceNode = raw["price"] as Record<string, unknown> | undefined;
  const amount = priceNode ? numOrNull(priceNode["amount"]) : null;
  const divisor = priceNode ? numOrNull(priceNode["divisor"]) : null;
  const currency = priceNode ? strOrNull(priceNode["currency_code"]) : null;
  const price =
    amount != null && divisor != null && divisor > 0 && currency
      ? { amount: Math.round((amount / divisor) * 100) / 100, currency }
      : null;
  if (price) fieldsUsed.push("price.amount", "price.divisor", "price.currency_code");

  const favorites = numOrNull(raw["num_favorers"]);
  if (favorites != null) fieldsUsed.push("num_favorers");

  // Shop association (includes=Shop) may carry review aggregates; map
  // only when actually present. These are shop-level, not listing-level.
  const shop = raw["shop"] as Record<string, unknown> | undefined;
  const rating = shop ? numOrNull(shop["review_average"]) : null;
  const reviewCount = shop ? numOrNull(shop["review_count"]) : null;
  if (rating != null) fieldsUsed.push("shop.review_average");
  if (reviewCount != null) fieldsUsed.push("shop.review_count");
  if (competitionCount != null) fieldsUsed.push("count");

  return {
    id: `etsy:${sourceId}`,
    source: "etsy",
    sourceId,
    title,
    imageUrl,
    sourceUrl,
    price,
    supplierPrice: null,
    rating: rating != null && rating >= 0 && rating <= 5 ? rating : null,
    reviewCount,
    orders: null, // Etsy does not expose per-listing sales
    competitionCount,
    category: null, // taxonomy_id is numeric; no name without a taxonomy call
    favorites,
    provenance: { source: "etsy", fetchedAt, sourceUrl, fieldsUsed },
  };
}

export class EtsyAdapter {
  constructor(
    private config: EtsyConfig,
    private fetchFn: FetchFn = fetch,
    private now: () => Date = () => new Date(),
  ) {}

  async search(keywords: string, limit: number): Promise<AdapterResult> {
    if (!this.config.enabled) {
      throw new SourceError("Etsy source is disabled (ETSY_ENABLED=false)");
    }
    if (!this.config.apiKeyHeader) {
      throw new SourceError("Etsy API key is not configured");
    }
    const url = new URL("https://openapi.etsy.com/v3/application/listings/active");
    url.searchParams.set("keywords", keywords);
    url.searchParams.set("limit", String(Math.min(100, Math.max(1, limit))));
    url.searchParams.set("includes", "Images,Shop");
    let res: Response;
    try {
      res = await this.fetchFn(url.toString(), {
        headers: { "x-api-key": this.config.apiKeyHeader, accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SourceError("Etsy API unreachable");
    }
    if (!res.ok) throw new SourceError(`Etsy API HTTP ${res.status}`);
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload) throw new SourceError("Etsy API returned invalid JSON");
    const total = numOrNull(payload["count"]);
    const items = Array.isArray(payload["results"]) ? (payload["results"] as RawListing[]) : [];
    const fetchedAt = this.now().toISOString();
    return {
      products: items
        .map((i) => mapEtsyListing(i, total, fetchedAt))
        .filter((p): p is Omit<NormalisedProduct, "score"> => p !== null),
      total,
    };
  }
}
