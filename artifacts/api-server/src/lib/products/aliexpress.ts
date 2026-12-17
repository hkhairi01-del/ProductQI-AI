import { createHmac } from "node:crypto";
import {
  numOrNull,
  strOrNull,
  SourceError,
  type AdapterResult,
  type FetchFn,
  type NormalisedProduct,
} from "./types";

/**
 * AliExpress Affiliate API client (AliExpress Open Platform).
 *
 * Official docs: https://open.aliexpress.com/ (API reference ->
 * AE-Affiliate -> aliexpress.affiliate.hotproduct.query /
 * aliexpress.affiliate.product.query). Verified 2026-12-17.
 *
 * Protocol (TOP v2.0, as documented for affiliate methods, authType=0 —
 * no user access token):
 *   POST https://api-sg.aliexpress.com/sync
 *   Common params: app_key, method, format=json, v=2.0,
 *     sign_method=sha256, timestamp "yyyy-MM-dd HH:mm:ss" (GMT+8), sign.
 *   Business params are form-encoded in the body.
 *   sign = uppercase hex HMAC-SHA256(app_secret, concat of
 *     key+value for every non-empty parameter except `sign`,
 *     sorted by parameter name in ASCII order).
 * NOTE: AliExpress also documents a newer GOP/IOP protocol with a
 * millisecond timestamp for other API families. Do not mix them; if the
 * approved app is provisioned for GOP instead of TOP, signing must be
 * revisited. This client has not been exercised against a live approved
 * app yet (no credentials available during development) — signing and
 * response mapping are unit-tested with fixtures.
 *
 * Env: ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET,
 *      ALIEXPRESS_TRACKING_ID (affiliate tracking id from Portals).
 */

export interface AliExpressConfig {
  appKey: string;
  appSecret: string;
  trackingId: string;
}

export function aliExpressConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): AliExpressConfig | null {
  const appKey = env["ALIEXPRESS_APP_KEY"]?.trim();
  const appSecret = env["ALIEXPRESS_APP_SECRET"]?.trim();
  const trackingId = env["ALIEXPRESS_TRACKING_ID"]?.trim();
  if (!appKey || !appSecret || !trackingId) return null;
  return { appKey, appSecret, trackingId };
}

const GATEWAY = "https://api-sg.aliexpress.com/sync";

/** Fields requested from the affiliate API; only these are ever mapped. */
const FIELDS = [
  "product_id",
  "product_title",
  "product_main_image_url",
  "product_detail_url",
  "promotion_link",
  "target_sale_price",
  "target_sale_price_currency",
  "target_original_price",
  "evaluate_rate",
  "lastest_volume",
  "commission_rate",
  "first_level_category_name",
  "second_level_category_name",
].join(",");

/** TOP timestamp: yyyy-MM-dd HH:mm:ss in GMT+8. */
export function aliExpressTimestamp(now: Date): string {
  const gmt8 = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return gmt8.toISOString().slice(0, 19).replace("T", " ");
}

/**
 * Sign TOP parameters: sort non-empty params (excluding `sign`) by name,
 * concatenate key+value, HMAC-SHA256 with the app secret, uppercase hex.
 */
export function signAliExpressParams(
  params: Record<string, string>,
  appSecret: string,
): string {
  const base = Object.keys(params)
    .filter((k) => k !== "sign" && params[k] !== "")
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join("");
  return createHmac("sha256", appSecret).update(base, "utf8").digest("hex").toUpperCase();
}

type RawProduct = Record<string, unknown>;

/**
 * Map one raw affiliate product. Only fields actually present are used
 * and recorded in provenance.fieldsUsed. AliExpress price is the
 * supplier cost, so it maps to supplierPrice and price stays null
 * (margin needs a retail price from elsewhere).
 */
export function mapAliExpressProduct(
  raw: RawProduct,
  fetchedAt: string,
): Omit<NormalisedProduct, "score"> | null {
  const sourceId = strOrNull(raw["product_id"]) ?? (numOrNull(raw["product_id"])?.toString() ?? null);
  const title = strOrNull(raw["product_title"]);
  if (!sourceId || !title) return null;

  const fieldsUsed: string[] = ["product_id", "product_title"];
  const take = <T>(name: string, value: T | null): T | null => {
    if (value != null) fieldsUsed.push(name);
    return value;
  };

  const imageUrl = take("product_main_image_url", strOrNull(raw["product_main_image_url"]));
  const sourceUrl =
    take("promotion_link", strOrNull(raw["promotion_link"])) ??
    take("product_detail_url", strOrNull(raw["product_detail_url"]));

  const salePrice = numOrNull(raw["target_sale_price"]);
  const currency = strOrNull(raw["target_sale_price_currency"]) ?? "USD";
  const supplierPrice =
    salePrice != null
      ? take("target_sale_price", { amount: salePrice, currency })
      : null;
  if (supplierPrice && raw["target_sale_price_currency"] != null) {
    fieldsUsed.push("target_sale_price_currency");
  }

  // evaluate_rate is documented as an evaluation rate; in practice it is
  // a percentage (e.g. "95.0%") on affiliate responses. Only treat it as
  // a 0-5 rating when it actually is one; percentages go to
  // evaluateRatePercent so the UI never shows a fake star rating.
  const evaluateRaw = raw["evaluate_rate"];
  const evaluateNum = numOrNull(evaluateRaw);
  let rating: number | null = null;
  let evaluateRatePercent: number | null = null;
  if (evaluateNum != null) {
    if (typeof evaluateRaw === "string" && evaluateRaw.includes("%")) {
      evaluateRatePercent = evaluateNum;
    } else if (evaluateNum > 0 && evaluateNum <= 5) {
      rating = evaluateNum;
    } else if (evaluateNum > 5 && evaluateNum <= 100) {
      evaluateRatePercent = evaluateNum;
    }
    if (rating != null || evaluateRatePercent != null) fieldsUsed.push("evaluate_rate");
  }

  // lastest_volume (API spelling) = sales volume in the last 30 days.
  const orders =
    take("lastest_volume", numOrNull(raw["lastest_volume"])) ??
    take("latest_volume", numOrNull(raw["latest_volume"]));

  const commissionRatePercent = take(
    "commission_rate",
    numOrNull(raw["commission_rate"]),
  );
  const category =
    take("second_level_category_name", strOrNull(raw["second_level_category_name"])) ??
    take("first_level_category_name", strOrNull(raw["first_level_category_name"]));

  return {
    id: `aliexpress:${sourceId}`,
    source: "aliexpress",
    sourceId,
    title,
    imageUrl,
    sourceUrl,
    price: null,
    supplierPrice,
    rating,
    reviewCount: null, // not returned by the affiliate query
    orders,
    competitionCount: null, // affiliate query total is catalogue matches, not sellers
    category,
    commissionRatePercent,
    evaluateRatePercent,
    provenance: { source: "aliexpress", fetchedAt, sourceUrl, fieldsUsed },
  };
}

/** Tolerantly extract the product array + total from TOP response envelopes. */
export function extractAliExpressProducts(payload: unknown): {
  items: RawProduct[];
  total: number | null;
} {
  const root = (payload ?? {}) as Record<string, unknown>;
  const errorResponse = root["error_response"] as Record<string, unknown> | undefined;
  if (errorResponse) {
    const code = strOrNull(errorResponse["code"]) ?? "unknown";
    throw new SourceError(`AliExpress API error (code ${code})`);
  }
  // Envelope variants: {aliexpress_affiliate_*_query_response:{resp_result:{...}}}
  // or simplified {resp_result:{...}}.
  let node: Record<string, unknown> = root;
  for (const v of Object.values(root)) {
    if (v && typeof v === "object" && "resp_result" in (v as object)) {
      node = v as Record<string, unknown>;
      break;
    }
  }
  const respResult = (node["resp_result"] ?? node) as Record<string, unknown>;
  const respCode = numOrNull(respResult["resp_code"]);
  if (respCode != null && respCode !== 200) {
    throw new SourceError(`AliExpress API error (resp_code ${respCode})`);
  }
  const result = (respResult["result"] ?? respResult) as Record<string, unknown>;
  const productsNode = result["products"] as Record<string, unknown> | unknown[] | undefined;
  let items: unknown[] = [];
  if (Array.isArray(productsNode)) items = productsNode;
  else if (productsNode && Array.isArray(productsNode["product"])) {
    items = productsNode["product"] as unknown[];
  }
  return {
    items: items.filter((i): i is RawProduct => !!i && typeof i === "object"),
    total: numOrNull(result["total_record_count"]),
  };
}

export class AliExpressAdapter {
  constructor(
    private config: AliExpressConfig,
    private fetchFn: FetchFn = fetch,
    private now: () => Date = () => new Date(),
  ) {}

  private async query(
    method: string,
    business: Record<string, string>,
  ): Promise<AdapterResult> {
    const params: Record<string, string> = {
      app_key: this.config.appKey,
      method,
      format: "json",
      v: "2.0",
      sign_method: "sha256",
      timestamp: aliExpressTimestamp(this.now()),
      ...business,
    };
    params["sign"] = signAliExpressParams(params, this.config.appSecret);

    const common = new URLSearchParams({
      app_key: params["app_key"]!,
      method,
      format: "json",
      v: "2.0",
      sign_method: "sha256",
      timestamp: params["timestamp"]!,
      sign: params["sign"]!,
    });
    let res: Response;
    try {
      res = await this.fetchFn(`${GATEWAY}?${common.toString()}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(business).toString(),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new SourceError("AliExpress API unreachable");
    }
    if (!res.ok) throw new SourceError(`AliExpress API HTTP ${res.status}`);
    const payload: unknown = await res.json().catch(() => null);
    if (!payload) throw new SourceError("AliExpress API returned invalid JSON");
    const { items, total } = extractAliExpressProducts(payload);
    const fetchedAt = this.now().toISOString();
    return {
      products: items
        .map((i) => mapAliExpressProduct(i, fetchedAt))
        .filter((p): p is Omit<NormalisedProduct, "score"> => p !== null),
      total,
    };
  }

  private baseBusiness(limit: number): Record<string, string> {
    return {
      tracking_id: this.config.trackingId,
      page_no: "1",
      page_size: String(Math.min(50, Math.max(1, limit))),
      target_currency: "USD",
      target_language: "EN",
      fields: FIELDS,
    };
  }

  /** Hot products (aliexpress.affiliate.hotproduct.query), best 30-day volume first. */
  async hotProducts(limit: number, keywords?: string): Promise<AdapterResult> {
    const business: Record<string, string> = { ...this.baseBusiness(limit), sort: "LAST_VOLUME_DESC" };
    if (keywords) business["keywords"] = keywords;
    return this.query("aliexpress.affiliate.hotproduct.query", business);
  }

  /** Keyword search (aliexpress.affiliate.product.query). */
  async search(keywords: string, limit: number): Promise<AdapterResult> {
    return this.query("aliexpress.affiliate.product.query", {
      ...this.baseBusiness(limit),
      keywords,
      sort: "LAST_VOLUME_DESC",
    });
  }
}
