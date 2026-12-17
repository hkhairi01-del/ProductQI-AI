import { useQuery } from '@tanstack/react-query';
import { apiFetch, type ApiError } from '@/utils/apiFetch';
import { apiUrl } from '@/utils/apiBase';
import type {
  DashboardStats,
  DashboardStatsResponse,
  FilterSource,
  Money,
  Product,
  ProductsResponse,
  SourcesStatus,
} from '@/types';

const getBase = () => apiUrl('/api/intelligence');

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function money(value: unknown): Money | null {
  if (!value || typeof value !== 'object') return null;
  const m = value as Record<string, unknown>;
  const amount = num(m.amount);
  if (amount === null) return null;
  return { amount, currency: typeof m.currency === 'string' ? m.currency : '' };
}

/** Defensive normalisation: anything absent/malformed becomes null, never 0. */
export function normalizeProduct(raw: unknown): Product | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, any>;
  const id = str(p.id) ?? (p.sourceId != null ? String(p.sourceId) : null);
  const title = str(p.title);
  if (!id || !title) return null;
  const source = str(p.source) ?? 'unknown';
  const provenance = (p.provenance ?? {}) as Record<string, any>;
  const scoreRaw = p.score && typeof p.score === 'object' ? p.score : null;
  const breakdown = (scoreRaw?.breakdown ?? {}) as Record<string, unknown>;
  return {
    id,
    source,
    sourceId: p.sourceId != null ? String(p.sourceId) : id,
    title,
    imageUrl: str(p.imageUrl),
    sourceUrl: str(p.sourceUrl) ?? str(provenance.sourceUrl),
    price: money(p.price),
    supplierPrice: money(p.supplierPrice),
    rating: num(p.rating),
    reviewCount: num(p.reviewCount),
    orders: num(p.orders),
    competitionCount: num(p.competitionCount),
    category: str(p.category),
    provenance: {
      source: str(provenance.source) ?? source,
      fetchedAt: str(provenance.fetchedAt) ?? '',
      sourceUrl: str(provenance.sourceUrl) ?? str(p.sourceUrl),
      fieldsUsed: Array.isArray(provenance.fieldsUsed)
        ? provenance.fieldsUsed.filter((f: unknown) => typeof f === 'string')
        : [],
    },
    score:
      scoreRaw && num(scoreRaw.total) !== null
        ? {
            total: num(scoreRaw.total) as number,
            confidence: num(scoreRaw.confidence) ?? 0,
            breakdown: {
              demand: num(breakdown.demand),
              competition: num(breakdown.competition),
              margin: num(breakdown.margin),
              quality: num(breakdown.quality),
            },
            formulaVersion:
              typeof scoreRaw.formulaVersion === 'string' ? scoreRaw.formulaVersion : '',
          }
        : null,
  };
}

function normalizeSources(raw: unknown): SourcesStatus {
  if (!raw || typeof raw !== 'object') return {};
  const out: SourcesStatus = {};
  for (const [key, value] of Object.entries(raw as Record<string, any>)) {
    if (value && typeof value === 'object' && typeof value.status === 'string') {
      out[key] = {
        status: value.status,
        count: num(value.count) ?? undefined,
        message: str(value.message) ?? undefined,
        reason: str(value.reason) ?? undefined,
      };
    }
  }
  return out;
}

export function normalizeProductsResponse(raw: unknown): ProductsResponse {
  const body = (raw ?? {}) as Record<string, any>;
  const products = Array.isArray(body.products)
    ? body.products
        .map(normalizeProduct)
        .filter((p: Product | null): p is Product => p !== null)
    : [];
  return {
    dataSource: typeof body.dataSource === 'string' ? body.dataSource : 'real',
    fetchedAt: str(body.fetchedAt),
    products,
    sources: normalizeSources(body.sources),
    unavailable: body.unavailable === true || body.status === 'unavailable',
    message: str(body.message) ?? str(body.reason) ?? undefined,
  };
}

/**
 * A structured 503 (no source configured) is an honest empty state, not a
 * crash: convert it to an empty response carrying the per-source statuses
 * when the body provides them. Other errors propagate.
 */
async function fetchProducts(url: string): Promise<ProductsResponse> {
  try {
    return normalizeProductsResponse(await apiFetch<unknown>(url));
  } catch (err) {
    const apiErr = err as ApiError;
    if (apiErr.status === 503 && apiErr.body) {
      const normalized = normalizeProductsResponse(apiErr.body);
      return { ...normalized, products: [], unavailable: true };
    }
    throw err;
  }
}

export function useTrendingProducts(limit = 20) {
  return useQuery({
    queryKey: ['products', 'trending', limit],
    queryFn: () => fetchProducts(`${getBase()}/products/trending?limit=${limit}`),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useProductSearch(query: string, source: FilterSource = 'all', limit = 20) {
  const params = new URLSearchParams({ q: query, source, limit: String(limit) });
  return useQuery({
    queryKey: ['products', 'search', query, source, limit],
    queryFn: () => fetchProducts(`${getBase()}/products/search?${params.toString()}`),
    staleTime: 3 * 60 * 1000,
    enabled: query.trim().length > 0,
    retry: 1,
  });
}

function normalizeStats(raw: unknown): DashboardStats | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, any>;
  return {
    productsFetched: num(s.productsFetched),
    sourcesOk: num(s.sourcesOk),
    avgScore: num(s.avgScore),
    avgPrice: money(s.avgPrice),
    hotCategories: Array.isArray(s.hotCategories)
      ? s.hotCategories.filter((c: unknown) => typeof c === 'string')
      : null,
    productsTracked: num(s.productsTracked),
    trendingToday: num(s.trendingToday),
    newOpportunities: num(s.newOpportunities),
    avgProfitMargin: num(s.avgProfitMargin),
  };
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async (): Promise<DashboardStatsResponse> => {
      try {
        const body = (await apiFetch<unknown>(`${getBase()}/dashboard-stats`)) as Record<
          string,
          any
        >;
        const stats = normalizeStats(body.stats ?? body);
        const hasAny =
          stats !== null &&
          Object.values(stats).some((v) => v !== null && !(Array.isArray(v) && v.length === 0));
        return {
          dataSource: typeof body.dataSource === 'string' ? body.dataSource : null,
          fetchedAt: str(body.fetchedAt),
          stats: hasAny ? stats : null,
          sources: normalizeSources(body.sources),
          unavailable: body.unavailable === true || body.status === 'unavailable' || !hasAny,
          message: str(body.message) ?? str(body.reason) ?? undefined,
        };
      } catch (err) {
        const apiErr = err as ApiError;
        if (apiErr.status === 503 && apiErr.body) {
          return {
            dataSource: null,
            fetchedAt: str(apiErr.body.fetchedAt),
            stats: null,
            sources: normalizeSources(apiErr.body.sources),
            unavailable: true,
            message:
              str(apiErr.body.message) ?? str(apiErr.body.reason) ?? undefined,
          };
        }
        throw err;
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
