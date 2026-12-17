/**
 * Real-data contract (Phase 2).
 *
 * Every product field below is either fetched from a named source or
 * explicitly null. Null means "the source did not provide this" — the UI
 * hides null fields and must never substitute 0 or an invented value.
 * The only modelled number is `score`, an estimate computed from the
 * fetched fields listed in `provenance.fieldsUsed`.
 */

export type ProductSource = 'aliexpress' | 'ebay' | 'etsy';

export interface Money {
  amount: number;
  currency: string;
}

export interface ProductProvenance {
  source: ProductSource | string;
  fetchedAt: string;
  sourceUrl: string | null;
  fieldsUsed: string[];
}

export interface ProductScore {
  total: number;
  /** 0–1 or 0–100 depending on backend; UI normalises for display. */
  confidence: number;
  breakdown: {
    demand: number | null;
    competition: number | null;
    margin: number | null;
    quality: number | null;
  };
  formulaVersion: string;
}

export interface Product {
  id: string;
  source: ProductSource | string;
  sourceId: string;
  title: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  price: Money | null;
  supplierPrice: Money | null;
  rating: number | null;
  reviewCount: number | null;
  orders: number | null;
  competitionCount: number | null;
  category: string | null;
  provenance: ProductProvenance;
  score: ProductScore | null;
}

export type SourceStatusValue =
  | 'ok'
  | 'not_configured'
  | 'disabled'
  | 'unavailable'
  | 'error';

export interface SourceStatus {
  status: SourceStatusValue | string;
  count?: number;
  message?: string;
  reason?: string;
}

export interface SourcesStatus {
  aliexpress?: SourceStatus;
  ebay?: SourceStatus;
  etsy?: SourceStatus;
  tiktok?: SourceStatus;
  [key: string]: SourceStatus | undefined;
}

export interface ProductsResponse {
  dataSource: 'real' | string;
  fetchedAt: string | null;
  products: Product[];
  sources: SourcesStatus;
  /** Present when the backend answered a structured 503 (no source configured). */
  unavailable?: boolean;
  message?: string;
}

/**
 * Dashboard stats may be entirely unavailable, or individual fields null.
 * Only non-null numbers returned by the backend may be displayed, and they
 * describe what was actually fetched — never global totals.
 */
export interface DashboardStats {
  productsFetched: number | null;
  sourcesOk: number | null;
  avgScore: number | null;
  avgPrice: Money | null;
  hotCategories: string[] | null;
  // Legacy field names, accepted only when the backend returns real values.
  productsTracked: number | null;
  trendingToday: number | null;
  newOpportunities: number | null;
  avgProfitMargin: number | null;
}

export interface DashboardStatsResponse {
  dataSource: 'real' | string | null;
  fetchedAt: string | null;
  stats: DashboardStats | null;
  sources: SourcesStatus;
  unavailable: boolean;
  message?: string;
}

/** Ads / competitors: structured unavailable until a real source exists. */
export interface UnavailableFeatureResponse {
  status: 'unavailable' | string;
  reason?: string;
  message?: string;
  sources?: SourcesStatus;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface SavedProduct {
  productId: string;
  savedAt: string;
  notes?: string;
}

export type FilterSource = 'all' | ProductSource;

export interface ProductFilters {
  source: FilterSource;
  category: string;
  /** Minimum estimated score (client-side filter over fetched products). */
  minScore: number;
  /** Maximum listing price amount; null = any. Client-side filter. */
  maxPrice: number | null;
  /** Minimum gross margin % where both prices are present. Client-side. */
  minMarginPct: number;
}
