import { useQuery } from '@tanstack/react-query';
import type { Ad } from '@/types';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/intelligence`;

export function useAds(platform = 'all') {
  return useQuery({
    queryKey: ['ads', platform],
    queryFn: async () => {
      const res = await fetch(
        `${getBase()}/ads?platform=${platform}&limit=20`
      );
      if (!res.ok) throw new Error(`Ads API error ${res.status}`);
      const data = await res.json() as { ads: Ad[] };
      return data;
    },
    staleTime: 5 * 60 * 1000,
    retry: 2,
  });
}

export function useCompetitors(category = 'all') {
  return useQuery({
    queryKey: ['competitors', category],
    queryFn: async () => {
      const res = await fetch(
        `${getBase()}/competitors?category=${encodeURIComponent(category)}&limit=15`
      );
      if (!res.ok) throw new Error(`Competitors API error ${res.status}`);
      const data = await res.json() as { competitors: import('@/types').Competitor[] };
      return data;
    },
    staleTime: 10 * 60 * 1000,
    retry: 2,
  });
}
