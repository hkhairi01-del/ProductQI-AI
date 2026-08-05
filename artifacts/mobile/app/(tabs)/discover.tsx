import React, { useState, useCallback } from 'react';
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
import { useColors } from '@/hooks/useColors';
import { useProductSearch } from '@/hooks/useProducts';
import { SearchBar } from '@/components/SearchBar';
import { SampleDataBanner } from '@/components/SampleDataBanner';
import { ProductCard } from '@/components/ProductCard';
import { FilterSheet } from '@/components/FilterSheet';
import { CategoryPills } from '@/components/CategoryPills';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import { useApp } from '@/context/AppContext';
import type { Product, ProductFilters } from '@/types';
import { Feather } from '@expo/vector-icons';

const DEFAULT_FILTERS: ProductFilters = {
  platform: 'all',
  category: 'all',
  minAiScore: 0,
  maxPrice: 9999,
  minProfit: 0,
  saturation: 'all',
  country: 'US',
};

export default function DiscoverScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('trending dropshipping products');
  const [filterVisible, setFilterVisible] = useState(false);
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_FILTERS);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const { data, isLoading, refetch, isFetching, isError } = useProductSearch(submittedQuery, {
    ...filters,
    category: selectedCategory,
  });

  const products = data?.products ?? [];

  const handleSearch = useCallback(() => {
    if (query.trim()) setSubmittedQuery(query.trim());
  }, [query]);

  const handleApplyFilters = useCallback((f: ProductFilters) => {
    setFilters(f);
    setFilterVisible(false);
  }, []);

  const hasActiveFilters =
    filters.platform !== 'all' ||
    filters.minAiScore > 0 ||
    filters.minProfit > 0 ||
    filters.saturation !== 'all';

  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  const renderHeader = () => (
    <View>
      {/* Sticky Header */}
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
          <CategoryPills
            selected={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </View>
      </View>

      {/* Results header */}
      {data?.isSampleData && <SampleDataBanner />}
      <View style={styles.resultsHeader}>
        <SectionHeader
          title={submittedQuery === 'trending dropshipping products' ? t('discover.all_products') : t('discover.results_for', { query: submittedQuery })}
          badge={products.length > 0 ? products.length : undefined}
        />
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (isLoading || isFetching) {
      return (
        <View style={styles.listContent}>
          {[0, 1, 2].map((i) => <SkeletonProductCard key={i} />)}
        </View>
      );
    }
    if (isError) {
      return (
        <View style={styles.emptyState}>
          <Feather name="wifi-off" size={40} color={colors.destructive} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('discover.error_title')}</Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            {t('discover.error_description')}
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyState}>
        <Feather name="search" size={40} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('discover.no_results_title')}</Text>
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
          {t('discover.no_results_description')}
        </Text>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={isLoading || isFetching ? [] : products}
        keyExtractor={(item: Product) => item.id}
        renderItem={({ item }) => (
          <ProductCard product={item} style={styles.cardPadding} />
        )}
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
  stickyHeader: { paddingHorizontal: 0, paddingBottom: 12, gap: 12 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  screenTitle: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  filterActiveDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  categoryWrap: { marginTop: 4 },
  resultsHeader: { marginTop: 8, marginBottom: 4 },
  cardPadding: {},
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  emptyDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40 },
});
