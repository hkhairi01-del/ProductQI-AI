import { useQuery } from '@tanstack/react-query';
import { apiFetch, type ApiError } from '@/utils/apiFetch';
import { apiUrl } from '@/utils/apiBase';
import type { Product } from '@/types';

const getBase = () => apiUrl('/api/intelligence');

/**
 * AI explanation of a fetched product. The request carries only the real
 * fetched fields (nulls included) so the model explains evidence instead
 * of inventing metrics. The response is labelled AI explanation in the UI.
 */
export interface ProductRecommendation {
  verdict: 'sell' | 'watch' | 'avoid';
  confidence: number;
  reasons: string[];
  analysis: string;
  keyRisks: string[];
}

export type RecommendationResult =
  | { status: 'ok'; recommendation: ProductRecommendation }
  | { status: 'unavailable'; message?: string };

export function useProductRecommendation(product: Partial<Product>) {
  return useQuery({
    queryKey: ['recommendation', product.id],
    enabled: !!product.id,
    queryFn: async (): Promise<RecommendationResult> => {
      try {
        const rec = await apiFetch<ProductRecommendation>(
          `${getBase()}/products/recommendation`,
          {
            method: 'POST',
            body: JSON.stringify({
              id: product.id,
              source: product.source,
              sourceId: product.sourceId,
              title: product.title,
              category: product.category ?? null,
              price: product.price ?? null,
              supplierPrice: product.supplierPrice ?? null,
              rating: product.rating ?? null,
              reviewCount: product.reviewCount ?? null,
              orders: product.orders ?? null,
              competitionCount: product.competitionCount ?? null,
              sourceUrl: product.sourceUrl ?? null,
              provenance: product.provenance ?? null,
              score: product.score ?? null,
            }),
          },
        );
        if (!rec || typeof rec.analysis !== 'string') {
          return { status: 'unavailable' };
        }
        return {
          status: 'ok',
          recommendation: {
            verdict: rec.verdict,
            confidence: typeof rec.confidence === 'number' ? rec.confidence : 0,
            reasons: Array.isArray(rec.reasons) ? rec.reasons : [],
            analysis: rec.analysis,
            keyRisks: Array.isArray(rec.keyRisks) ? rec.keyRisks : [],
          },
        };
      } catch (err) {
        const apiErr = err as ApiError;
        if (apiErr.status === 503) {
          return {
            status: 'unavailable',
            message:
              typeof apiErr.body?.message === 'string'
                ? (apiErr.body.message as string)
                : undefined,
          };
        }
        throw err;
      }
    },
    staleTime: 60 * 60 * 1000,
    retry: 0,
  });
}
