import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/utils/apiFetch';
import type { Ad, Competitor } from '@/types';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/intelligence`;

export function useAds(platform = 'all') {
  return useQuery({
    queryKey: ['ads', platform],
    queryFn: () =>
      apiFetch<{ ads: Ad[]; isSampleData?: boolean }>(
        `${getBase()}/ads?platform=${platform}&limit=20`
      ),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useCompetitors(category = 'all') {
  return useQuery({
    queryKey: ['competitors', category],
    queryFn: () =>
      apiFetch<{ competitors: Competitor[]; isSampleData?: boolean }>(
        `${getBase()}/competitors?category=${encodeURIComponent(category)}&limit=15`
      ),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}
