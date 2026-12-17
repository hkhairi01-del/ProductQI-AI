import { useQuery } from '@tanstack/react-query';
import { apiFetch, type ApiError } from '@/utils/apiFetch';
import { apiUrl } from '@/utils/apiBase';
import type { UnavailableFeatureResponse } from '@/types';

const getBase = () => apiUrl('/api/intelligence');

/**
 * Ads and competitor data have no legitimate real source wired up yet, so
 * the backend returns a structured "unavailable" response (200 or 503).
 * Normalise every outcome — including a Pro-gate 403 — to that honest
 * state; never render an invented list.
 */
async function fetchUnavailable(url: string): Promise<UnavailableFeatureResponse> {
  try {
    const body = (await apiFetch<unknown>(url)) as Record<string, any>;
    return {
      status: typeof body.status === 'string' ? body.status : 'unavailable',
      reason: typeof body.reason === 'string' ? body.reason : undefined,
      message: typeof body.message === 'string' ? body.message : undefined,
      sources:
        body.sources && typeof body.sources === 'object' ? body.sources : undefined,
    };
  } catch (err) {
    const apiErr = err as ApiError;
    if (apiErr.status === 503 || apiErr.status === 403) {
      const body = apiErr.body ?? {};
      return {
        status: 'unavailable',
        reason: typeof body.reason === 'string' ? body.reason : undefined,
        message: typeof body.message === 'string' ? body.message : undefined,
        sources:
          body.sources && typeof body.sources === 'object'
            ? (body.sources as UnavailableFeatureResponse['sources'])
            : undefined,
      };
    }
    throw err;
  }
}

export function useAds() {
  return useQuery({
    queryKey: ['ads', 'unavailable'],
    queryFn: () => fetchUnavailable(`${getBase()}/ads`),
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });
}

export function useCompetitors() {
  return useQuery({
    queryKey: ['competitors', 'unavailable'],
    queryFn: () => fetchUnavailable(`${getBase()}/competitors`),
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });
}
