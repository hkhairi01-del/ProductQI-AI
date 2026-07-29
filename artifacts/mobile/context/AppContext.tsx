import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SavedProduct, ProductFilters } from '@/types';

interface AppContextValue {
  savedProductIds: Set<string>;
  savedProducts: SavedProduct[];
  saveProduct: (id: string) => Promise<void>;
  unsaveProduct: (id: string) => Promise<void>;
  isProductSaved: (id: string) => boolean;

  trackedCompetitorIds: Set<string>;
  trackCompetitor: (id: string) => Promise<void>;
  untrackCompetitor: (id: string) => Promise<void>;
  isCompetitorTracked: (id: string) => boolean;

  activeFilters: ProductFilters;
  setActiveFilters: (filters: ProductFilters) => void;
  resetFilters: () => void;

  pendingAIQuery: string | null;
  setPendingAIQuery: (query: string | null) => void;
}

const DEFAULT_FILTERS: ProductFilters = {
  platform: 'all',
  category: 'all',
  minAiScore: 0,
  maxPrice: 9999,
  minProfit: 0,
  saturation: 'all',
  country: 'US',
};

const AppContext = createContext<AppContextValue | null>(null);

const SAVED_KEY = 'productintel:saved_products';
const COMPETITORS_KEY = 'productintel:tracked_competitors';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [savedProductIds, setSavedProductIds] = useState<Set<string>>(new Set());
  const [trackedCompetitorIds, setTrackedCompetitorIds] = useState<Set<string>>(new Set());
  const [activeFilters, setActiveFiltersState] = useState<ProductFilters>(DEFAULT_FILTERS);
  const [pendingAIQuery, setPendingAIQuery] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [savedRaw, competitorsRaw] = await Promise.all([
          AsyncStorage.getItem(SAVED_KEY),
          AsyncStorage.getItem(COMPETITORS_KEY),
        ]);
        if (savedRaw) {
          const parsed: SavedProduct[] = JSON.parse(savedRaw);
          setSavedProducts(parsed);
          setSavedProductIds(new Set(parsed.map((p) => p.productId)));
        }
        if (competitorsRaw) {
          setTrackedCompetitorIds(new Set(JSON.parse(competitorsRaw)));
        }
      } catch {}
    })();
  }, []);

  const saveProduct = useCallback(async (id: string) => {
    const entry: SavedProduct = { productId: id, savedAt: new Date().toISOString() };
    setSavedProducts((prev) => {
      const next = [entry, ...prev.filter((p) => p.productId !== id)];
      AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setSavedProductIds((prev) => new Set([...prev, id]));
  }, []);

  const unsaveProduct = useCallback(async (id: string) => {
    setSavedProducts((prev) => {
      const next = prev.filter((p) => p.productId !== id);
      AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setSavedProductIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const isProductSaved = useCallback((id: string) => savedProductIds.has(id), [savedProductIds]);

  const trackCompetitor = useCallback(async (id: string) => {
    setTrackedCompetitorIds((prev) => {
      const next = new Set([...prev, id]);
      AsyncStorage.setItem(COMPETITORS_KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  const untrackCompetitor = useCallback(async (id: string) => {
    setTrackedCompetitorIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      AsyncStorage.setItem(COMPETITORS_KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  const isCompetitorTracked = useCallback(
    (id: string) => trackedCompetitorIds.has(id),
    [trackedCompetitorIds]
  );

  const setActiveFilters = useCallback((filters: ProductFilters) => {
    setActiveFiltersState(filters);
  }, []);

  const resetFilters = useCallback(() => {
    setActiveFiltersState(DEFAULT_FILTERS);
  }, []);

  return (
    <AppContext.Provider
      value={{
        savedProductIds,
        savedProducts,
        saveProduct,
        unsaveProduct,
        isProductSaved,
        trackedCompetitorIds,
        trackCompetitor,
        untrackCompetitor,
        isCompetitorTracked,
        activeFilters,
        setActiveFilters,
        resetFilters,
        pendingAIQuery,
        setPendingAIQuery,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
