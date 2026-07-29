import { useQuery } from '@tanstack/react-query';
import type { Product, ProductFilters } from '@/types';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/intelligence`;

async function apiFetch<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`API error ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export function useTrendingProducts(country = 'US', category = 'all') {
  return useQuery({
    queryKey: ['products', 'trending', country, category],
    queryFn: () =>
      apiFetch<{ products: Product[] }>(
        `${getBase()}/products/trending?country=${country}&category=${encodeURIComponent(category)}&limit=20`
      ),
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
}

export function useDailyPicks() {
  return useQuery({
    queryKey: ['products', 'daily-picks'],
    queryFn: () =>
      apiFetch<{ picks: Product[] }>(`${getBase()}/products/daily-picks`),
    staleTime: 60 * 60 * 1000,
    retry: 2,
  });
}

export function useProductSearch(query: string, filters: Partial<ProductFilters> = {}) {
  const params = new URLSearchParams({
    q: query,
    category: filters.category ?? 'all',
    platform: filters.platform ?? 'all',
    minScore: String(filters.minAiScore ?? 0),
    maxPrice: String(filters.maxPrice ?? 9999),
    minProfit: String(filters.minProfit ?? 0),
    limit: '20',
  });

  return useQuery({
    queryKey: ['products', 'search', query, filters],
    queryFn: () =>
      apiFetch<{ products: Product[]; total: number; query: string }>(
        `${getBase()}/products/search?${params.toString()}`
      ),
    staleTime: 3 * 60 * 1000,
    enabled: true,
    retry: 2,
  });
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () =>
      apiFetch<{
        stats: {
          productsTracked: number;
          trendingToday: number;
          newOpportunities: number;
          avgProfitMargin: number;
          hotCategories: string[];
          totalAdsTracked: number;
          activeStores: number;
          marketGrowthPct: number;
        };
        marketInsights: {
          title: string;
          description: string;
          trend: 'up' | 'down' | 'neutral';
          category: string;
          urgency: 'high' | 'medium' | 'low';
        }[];
      }>(`${getBase()}/dashboard-stats`),
    staleTime: 30 * 60 * 1000,
    retry: 2,
  });
}
