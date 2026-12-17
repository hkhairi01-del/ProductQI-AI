import {
  numOrNull,
  strOrNull,
  SourceError,
  type AdapterResult,
  type FetchFn,
  type NormalisedProduct,
} from "./types";

/**
 * eBay Browse API client.
 *
 * Official docs (verified 2026-12-17):
 *   https://developer.ebay.com/api-docs/buy/api-browse.html
 *   https://developer.ebay.com/develop/api/buy/browse_api.md
 * Auth: OAuth 2.0 client-credentials grant (application token) —
 *   POST https://api.ebay.com/identity/v1/oauth2/token
 *   Authorization: Basic base64(clientId:clientSecret)
 *   body: grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope
 * Search:
 *   GET https://api.ebay.com/buy/browse/v1/item_summary/search?q=..&limit=..
 *   Authorization: Bearer <token>, X-EBAY-C-MARKETPLACE-ID: EBAY_US
 * Response: { total, itemSummaries: [{ itemId, title, price:{value,
 *   currency}, image:{imageUrl}, itemWebUrl, categories:[{categoryName}],
 *   seller:{username, feedbackPercentage, feedbackScore} }] }
 *
 * Active listings only — Browse has no sold/demand data, so orders,
 * rating and reviewCount stay null. `total` is the competing-listing
 * count for the query. Seller feedback % is seller quality, exposed as
 * sellerFeedbackPercent, never as a product rating.
 *
 * Env: EBAY_CLIENT_ID, EBAY_CLIENT_SECRET,
 *      EBAY_MARKETPLACE_ID (default EBAY_US).
 */

export interface EbayConfig {
  clientId: string;
  clientSecret: string;
  marketplaceId: string;
}

export function ebayConfigFromEnv(env: NodeJS.ProcessEnv = process.env): EbayConfig | null {
  const clientId = env["EBAY_CLIENT_ID"]?.trim();
  const clientSecret = env["EBAY_CLIENT_SECRET"]?.trim();
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    marketplaceId: env["EBAY_MARKETPLACE_ID"]?.trim() || "EBAY_US",
  };
}

type RawItem = Record<string, unknown>;

export function mapEbayItem(
  raw: RawItem,
  competitionCount: number | null,
  fetchedAt: string,
): Omit<NormalisedProduct, "score"> | null {
  const sourceId = strOrNull(raw["itemId"]);
  const title = strOrNull(raw["title"]);
  if (!sourceId || !title) return null;

  const fieldsUsed: string[] = ["itemId", "title"];
  const sourceUrl = strOrNull(raw["itemWebUrl"]);
  if (sourceUrl) fieldsUsed.push("itemWebUrl");

  const image = raw["image"] as Record<string, unknown> | undefined;
  const imageUrl = image ? strOrNull(image["imageUrl"]) : null;
  if (imageUrl) fieldsUsed.push("image.imageUrl");

  const priceNode = raw["price"] as Record<string, unknown> | undefined;
  const priceAmount = priceNode ? numOrNull(priceNode["value"]) : null;
  const priceCurrency = priceNode ? strOrNull(priceNode["currency"]) : null;
  const price =
    priceAmount != null && priceCurrency
      ? { amount: priceAmount, currency: priceCurrency }
      : null;
  if (price) fieldsUsed.push("price.value", "price.currency");

  const categories = raw["categories"] as Record<string, unknown>[] | undefined;
  const category =
    Array.isArray(categories) && categories[0]
      ? strOrNull(categories[0]["categoryName"])
      : null;
  if (category) fieldsUsed.push("categories[0].categoryName");

  const seller = raw["seller"] as Record<string, unknown> | undefined;
  const sellerFeedbackPercent = seller ? numOrNull(seller["feedbackPercentage"]) : null;
  if (sellerFeedbackPercent != null) fieldsUsed.push("seller.feedbackPercentage");
  if (competitionCount != null) fieldsUsed.push("total");

  return {
    id: `ebay:${sourceId}`,
    source: "ebay",
    sourceId,
    title,
    imageUrl,
    sourceUrl,
    price,
    supplierPrice: null,
    rating: null, // Browse item summaries carry no product rating
    reviewCount: null,
    orders: null, // active listings only; no sold data in Browse
    competitionCount,
    category,
    sellerFeedbackPercent,
    provenance: { source: "ebay", fetchedAt, sourceUrl, fieldsUsed },
  };
}

export class EbayAdapter {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private config: EbayConfig,
    private fetchFn: FetchFn = fetch,
    private now: () => Date = () => new Date(),
  ) {}

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return this.token.value;
    }
    let res: Response;
    try {
      res = await this.fetchFn("https://api.ebay.com/identity/v1/oauth2/token", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization:
            "Basic " +
            Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64"),
        },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          scope: "https://api.ebay.com/oauth/api_scope",
        }).toString(),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SourceError("eBay OAuth endpoint unreachable");
    }
    if (!res.ok) throw new SourceError(`eBay OAuth HTTP ${res.status}`);
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const value = payload ? strOrNull(payload["access_token"]) : null;
    if (!value) throw new SourceError("eBay OAuth returned no access token");
    const expiresIn = (payload ? numOrNull(payload["expires_in"]) : null) ?? 7200;
    this.token = { value, expiresAt: Date.now() + expiresIn * 1000 };
    return value;
  }

  async search(keywords: string, limit: number): Promise<AdapterResult> {
    const token = await this.accessToken();
    const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
    url.searchParams.set("q", keywords);
    url.searchParams.set("limit", String(Math.min(200, Math.max(1, limit))));
    let res: Response;
    try {
      res = await this.fetchFn(url.toString(), {
        headers: {
          authorization: `Bearer ${token}`,
          "x-ebay-c-marketplace-id": this.config.marketplaceId,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SourceError("eBay Browse API unreachable");
    }
    if (res.status === 401) this.token = null; // force re-auth next call
    if (!res.ok) throw new SourceError(`eBay Browse API HTTP ${res.status}`);
    const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload) throw new SourceError("eBay Browse API returned invalid JSON");
    const total = numOrNull(payload["total"]);
    const items = Array.isArray(payload["itemSummaries"])
      ? (payload["itemSummaries"] as RawItem[])
      : [];
    const fetchedAt = this.now().toISOString();
    return {
      products: items
        .map((i) => mapEbayItem(i, total, fetchedAt))
        .filter((p): p is Omit<NormalisedProduct, "score"> => p !== null),
      total,
    };
  }
}
