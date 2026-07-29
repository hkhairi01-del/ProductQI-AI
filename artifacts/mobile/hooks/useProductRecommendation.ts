import { useQuery } from '@tanstack/react-query';
import type { Product } from '@/types';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/intelligence`;

export interface ProductRecommendation {
  verdict: 'sell' | 'watch' | 'avoid';
  confidence: number;
  reasons: string[];
  analysis: string;
  keyRisks: string[];
}

export function useProductRecommendation(product: Partial<Product>) {
  return useQuery({
    queryKey: ['recommendation', product.id],
    enabled: !!product.id,
    queryFn: async (): Promise<ProductRecommendation> => {
      const res = await fetch(`${getBase()}/products/recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: product.id,
          title: product.title,
          category: product.category,
          platform: product.platform,
          aiScore: product.aiScore,
          trendScore: product.trendScore,
          saturationScore: product.saturationScore,
          growthPercent: product.growthPercent,
          profitMarginEst: product.profitMarginEst,
          competitorCount: product.competitorCount,
          saturationLevel: product.saturationLevel,
          trendDirection: product.trendDirection,
          price: product.price,
          priceMin: product.priceMin,
          priceMax: product.priceMax,
          monthlyOrders: product.monthlyOrders,
          revenueEstimate: product.revenueEstimate,
          reviewAvg: product.reviewAvg,
          reviewCount: product.reviewCount,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `Recommendation error ${res.status}`);
      }
      return res.json() as Promise<ProductRecommendation>;
    },
    staleTime: 60 * 60 * 1000, // 1 hour — verdict won't change often
    retry: 2,
  });
}
