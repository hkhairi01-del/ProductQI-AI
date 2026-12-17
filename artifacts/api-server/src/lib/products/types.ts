/**
 * Normalised real-product model (Phase 2).
 *
 * Every field below is either copied from an upstream marketplace API
 * response or null. Nothing is estimated, defaulted, or AI-generated.
 * `provenance.fieldsUsed` lists the upstream field names that were
 * actually present and mapped, so any number in the UI can be traced
 * back to a fetched field + timestamp + source URL.
 */

export type ProductSource = "aliexpress" | "ebay" | "etsy" | "tiktok";

export interface Money {
  amount: number;
  currency: string;
}

export interface Provenance {
  source: ProductSource;
  /** ISO timestamp of when we fetched this from the source. */
  fetchedAt: string;
  sourceUrl: string | null;
  /** Upstream field names actually present and used for this product. */
  fieldsUsed: string[];
}

export interface ScoreBreakdown {
  demand: number | null;
  competition: number | null;
  margin: number | null;
  quality: number | null;
}

export interface ProductScore {
  /** 0-100, or null when no component could be computed from fetched fields. */
  total: number | null;
  /** 0-1: share of the formula's weight backed by fetched fields. */
  confidence: number;
  breakdown: ScoreBreakdown;
  formulaVersion: string;
}

export interface NormalisedProduct {
  /** `${source}:${sourceId}` */
  id: string;
  source: ProductSource;
  sourceId: string;
  title: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  /**
   * Retail/listing price where the source is a selling marketplace
   * (eBay, Etsy). Null for AliExpress, whose price is the supplier cost.
   */
  price: Money | null;
  /**
   * Supplier cost where the source is a supply marketplace (AliExpress
   * sale price). Null for eBay/Etsy listings.
   */
  supplierPrice: Money | null;
  /** Product rating on a 0-5 scale, only when the source returns one. */
  rating: number | null;
  reviewCount: number | null;
  /**
   * Orders/sales volume only where the source returns it
   * (AliExpress `lastest_volume` = sales in the last 30 days).
   */
  orders: number | null;
  /**
   * Number of competing listings for the query that produced this
   * product (eBay `total`, Etsy `count`), when the source returns it.
   * This is a property of the search, shared by its results.
   */
  competitionCount: number | null;
  category: string | null;
  /** Extra fetched signals, present only when the source returns them. */
  favorites?: number | null;
  commissionRatePercent?: number | null;
  evaluateRatePercent?: number | null;
  sellerFeedbackPercent?: number | null;
  provenance: Provenance;
  score: ProductScore;
  /** True when served from cache/DB after an upstream failure or TTL expiry. */
  stale?: boolean;
  /** Age of the fetched data in seconds, set when stale. */
  ageSeconds?: number;
}

export type SourceStatusKind =
  | "ok"
  | "not_configured"
  | "error"
  | "disabled"
  | "unavailable";

export interface SourceStatus {
  status: SourceStatusKind;
  /** Products from this source in the response (when ok). */
  count?: number;
  message?: string;
  reason?: string;
}

export type SourcesStatus = Record<ProductSource, SourceStatus>;

export interface ProductListResult {
  dataSource: "real";
  fetchedAt: string;
  products: NormalisedProduct[];
  sources: SourcesStatus;
  cache: { stale: boolean; ageSeconds: number | null };
}

export interface AdapterResult {
  products: Omit<NormalisedProduct, "score">[];
  /** Total matches reported by the source, when it reports one. */
  total: number | null;
}

export type FetchFn = typeof fetch;

/** Thrown by adapters for upstream failures; message is safe to surface. */
export class SourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceError";
  }
}

export function numOrNull(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v.replace(/[% ,]/g, ""));
    return Number.isFinite(n) && v.trim() !== "" ? n : null;
  }
  return null;
}

export function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}
