import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { getApiErrorMessage } from '@/utils/errorMessage';
import { useProductSearch, useTrendingProducts } from '@/hooks/useProducts';
import { SearchBar } from '@/components/SearchBar';
import { ProductCard } from '@/components/ProductCard';
import { FilterSheet, DEFAULT_PRODUCT_FILTERS } from '@/components/FilterSheet';
import { CategoryPills } from '@/components/CategoryPills';
import { SectionHeader } from '@/components/SectionHeader';
import {
  ProvenanceBanner,
  ProductsEmptyState,
  SourceStatusChips,
} from '@/components/SourceStatus';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import { grossMarginPct, isPresentNumber } from '@/utils/productFormat';
import type { Product, ProductFilters } from '@/types';

export default function DiscoverScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  // Empty submitted query = fetched trending listings; a category pill or
  // typed search becomes a real source search term.
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [filterVisible, setFilterVisible] = useState(false);
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_PRODUCT_FILTERS);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const effectiveQuery =
    submittedQuery || (selectedCategory === 'all' ? '' : selectedCategory);
  const trendingQuery = useTrendingProducts(20);
  const searchQuery = useProductSearch(effectiveQuery, filters.source, 20);
  const activeQuery = effectiveQuery ? searchQuery : trendingQuery;

  const { data, isLoading, refetch, isFetching, isError, error } = activeQuery;

  // Client-side filters over fetched fields only. A product missing the
  // filtered field is excluded — its value is never guessed.
  const products = useMemo(() => {
    const all = data?.products ?? [];
    return all.filter((product: Product) => {
      if (!effectiveQuery && filters.source !== 'all' && product.source !== filters.source) {
        return false;
      }
      if (filters.minScore > 0) {
        if (!product.score || product.score.total < filters.minScore) return false;
      }
      if (filters.maxPrice !== null) {
        if (!isPresentNumber(product.price?.amount) || product.price.amount > filters.maxPrice) {
          return false;
        }
      }
      if (filters.minMarginPct > 0) {
        const margin = grossMarginPct(product);
        if (margin === null || margin < filters.minMarginPct) return false;
      }
      return true;
    });
  }, [data, filters, effectiveQuery]);

  const handleSearch = useCallback(() => {
    setSubmittedQuery(query.trim());
  }, [query]);

  const handleCategory = useCallback((category: string) => {
    setSelectedCategory(category);
    setSubmittedQuery('');
    setQuery('');
  }, []);

  const handleApplyFilters = useCallback((f: ProductFilters) => {
    setFilters(f);
    setFilterVisible(false);
  }, []);

  const hasActiveFilters =
    filters.source !== 'all' ||
    filters.minScore > 0 ||
    filters.maxPrice !== null ||
    filters.minMarginPct > 0;

  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  const renderHeader = () => (
    <View>
      <View style={[styles.stickyHeader, { paddingTop: topInset + 8, backgroundColor: colors.background }]}>
        <View style={styles.headerTop}>
          <Text style={[styles.screenTitle, { color: colors.foreground }]}>{t('discover.title')}</Text>
          {hasActiveFilters && (
            <View style={[styles.filterActiveDot, { backgroundColor: colors.primary }]} />
          )}
        </View>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onSubmit={handleSearch}
          placeholder={t('discover.search_placeholder')}
          onFilterPress={() => setFilterVisible(true)}
          filterActive={hasActiveFilters}
        />
        <View style={styles.categoryWrap}>
          <CategoryPills selected={selectedCategory} onSelect={handleCategory} />
        </View>
      </View>

      <ProvenanceBanner fetchedAt={data?.fetchedAt} />
      <SourceStatusChips sources={data?.sources} />

      <View style={styles.resultsHeader}>
        <SectionHeader
          title={
            effectiveQuery
              ? t('discover.results_for', { query: effectiveQuery })
              : t('discover.all_products', 'Fetched listings')
          }
          badge={products.length > 0 ? products.length : undefined}
        />
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <View>
          {[0, 1, 2].map((i) => (
            <SkeletonProductCard key={i} />
          ))}
        </View>
      );
    }
    if (isError) {
      return (
        <View style={styles.emptyState}>
          <Feather name="wifi-off" size={40} color={colors.destructive} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {t('discover.error_title')}
          </Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            {getApiErrorMessage(error)}
          </Text>
        </View>
      );
    }
    // Distinguish "filters hid everything" from "nothing was fetched".
    if ((data?.products.length ?? 0) > 0 && hasActiveFilters) {
      return (
        <View style={styles.emptyState}>
          <Feather name="filter" size={40} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {t('discover.no_results_title')}
          </Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            {t(
              'discover.filtered_out_description',
              'Fetched listings exist, but none match your filters. Listings missing a filtered field are excluded.',
            )}
          </Text>
        </View>
      );
    }
    return <ProductsEmptyState sources={data?.sources} message={data?.message} />;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={isLoading ? [] : products}
        keyExtractor={(item: Product) => item.id}
        renderItem={({ item }) => <ProductCard product={item} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={refetch}
            tintColor={colors.primary}
          />
        }
      />

      <FilterSheet
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        filters={filters}
        onApply={handleApplyFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 100 },
  stickyHeader: { paddingBottom: 12, gap: 12 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  screenTitle: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  filterActiveDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  categoryWrap: { marginTop: 4 },
  resultsHeader: { marginTop: 8, marginBottom: 4 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  emptyDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40 },
});
