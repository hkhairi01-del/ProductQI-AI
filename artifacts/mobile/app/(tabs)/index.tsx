import React, { useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import {
  useTrendingProducts,
  useProductSearch,
  useDashboardStats,
} from '@/hooks/useProducts';
import { ProductCard } from '@/components/ProductCard';
import { StatCard } from '@/components/StatCard';
import { SectionHeader } from '@/components/SectionHeader';
import { CategoryPills } from '@/components/CategoryPills';
import { SkeletonProductCard, SkeletonStatCard } from '@/components/SkeletonCard';
import {
  ProvenanceBanner,
  ProductsEmptyState,
  SourceStatusChips,
} from '@/components/SourceStatus';
import { getApiErrorMessage } from '@/utils/errorMessage';
import { formatCount, formatMoney, isPresentNumber } from '@/utils/productFormat';
import type { Product } from '@/types';

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [refreshing, setRefreshing] = React.useState(false);

  const statsQuery = useDashboardStats();
  const trendingQuery = useTrendingProducts(20);
  // A category pill is a real search term against the sources, not a
  // pre-baked feed.
  const categoryQuery = useProductSearch(
    selectedCategory === 'all' ? '' : selectedCategory,
    'all',
    20,
  );
  const productsQuery = selectedCategory === 'all' ? trendingQuery : categoryQuery;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([statsQuery.refetch(), productsQuery.refetch()]);
    setRefreshing(false);
  }, [statsQuery, productsQuery]);

  const stats = statsQuery.data?.stats ?? null;
  const products = productsQuery.data?.products ?? [];
  const sources = productsQuery.data?.sources ?? statsQuery.data?.sources;
  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  // Only non-null values the backend actually returned. Labels describe
  // fetched data, never global totals.
  const statCards: { label: string; value: string; icon: string; accent: string }[] = [];
  if (stats) {
    const fetched = stats.productsFetched ?? stats.productsTracked;
    if (isPresentNumber(fetched)) {
      statCards.push({
        label: t('dashboard.products_fetched', 'Listings fetched'),
        value: formatCount(fetched) ?? '',
        icon: 'package',
        accent: colors.primary,
      });
    }
    if (isPresentNumber(stats.sourcesOk)) {
      statCards.push({
        label: t('dashboard.sources_connected', 'Sources connected'),
        value: String(stats.sourcesOk),
        icon: 'link',
        accent: colors.accent,
      });
    }
    if (isPresentNumber(stats.avgScore)) {
      statCards.push({
        label: t('dashboard.avg_score', 'Avg score (est.)'),
        value: stats.avgScore.toFixed(0),
        icon: 'bar-chart-2',
        accent: colors.hot,
      });
    }
    const avgPrice = formatMoney(stats.avgPrice);
    if (avgPrice) {
      statCards.push({
        label: t('dashboard.avg_price', 'Avg fetched price'),
        value: avgPrice,
        icon: 'tag',
        accent: colors.success,
      });
    }
    if (isPresentNumber(stats.avgProfitMargin)) {
      statCards.push({
        label: t('dashboard.avg_profit_margin', 'Avg gross margin*'),
        value: `${stats.avgProfitMargin.toFixed(0)}%`,
        icon: 'percent',
        accent: colors.success,
      });
    }
  }

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 16 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
            {t(`dashboard.greeting_${getTimeOfDay()}`)}
          </Text>
          <Text style={[styles.appName, { color: colors.foreground }]}>ProductIntel</Text>
        </View>
        <TouchableOpacity
          style={[styles.profileBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          onPress={() => router.push('/profile')}
          activeOpacity={0.8}
        >
          {user ? (
            <View style={[styles.avatarCircle, { backgroundColor: `${colors.primary}22` }]}>
              <Text style={[styles.avatarInitial, { color: colors.primary }]}>
                {(user.name || user.email).charAt(0).toUpperCase()}
              </Text>
            </View>
          ) : (
            <Feather name="user" size={16} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>
      </View>

      <ProvenanceBanner fetchedAt={productsQuery.data?.fetchedAt} />
      <SourceStatusChips sources={sources} />

      {/* Stats: rendered only from non-null backend values */}
      {statsQuery.isLoading ? (
        <View style={styles.statsRow}>
          <SkeletonStatCard />
          <SkeletonStatCard />
          <SkeletonStatCard />
        </View>
      ) : statCards.length > 0 ? (
        <View style={styles.statsRow}>
          {statCards.slice(0, 3).map((card) => (
            <StatCard
              key={card.label}
              label={card.label}
              value={card.value}
              icon={card.icon}
              accent={card.accent}
            />
          ))}
        </View>
      ) : statsQuery.isError ? (
        <View style={[styles.errorBanner, { backgroundColor: `${colors.destructive}12`, borderColor: `${colors.destructive}30` }]}>
          <Feather name="wifi-off" size={14} color={colors.destructive} />
          <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
            {getApiErrorMessage(statsQuery.error)}
          </Text>
        </View>
      ) : (
        <View style={[styles.unavailableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="bar-chart-2" size={16} color={colors.mutedForeground} />
          <Text style={[styles.unavailableText, { color: colors.mutedForeground }]}>
            {t(
              'dashboard.stats_unavailable',
              'No summary statistics yet — they are computed only from real fetched listings once a source is connected.',
            )}
          </Text>
        </View>
      )}

      <View style={styles.section}>
        <SectionHeader
          title={
            selectedCategory === 'all'
              ? t('dashboard.trending_now', 'Fetched listings')
              : t('discover.results_for', { query: selectedCategory })
          }
          subtitle={t(
            'dashboard.trending_subtitle',
            'Real listings from connected sources, scored from fetched fields',
          )}
          icon="zap"
          iconColor={colors.hot}
          badge={products.length > 0 ? products.length : undefined}
        />
        <CategoryPills selected={selectedCategory} onSelect={setSelectedCategory} />
      </View>

      <View style={styles.section}>
        {productsQuery.isLoading ? (
          [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
        ) : productsQuery.isError ? (
          <View style={[styles.errorBanner, { backgroundColor: `${colors.destructive}12`, borderColor: `${colors.destructive}30` }]}>
            <Feather name="wifi-off" size={14} color={colors.destructive} />
            <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
              {getApiErrorMessage(productsQuery.error)}
            </Text>
          </View>
        ) : products.length === 0 ? (
          <ProductsEmptyState
            sources={sources}
            message={productsQuery.data?.message}
          />
        ) : (
          <>
            {products.map((product: Product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </>
        )}
      </View>

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

function getTimeOfDay() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  greeting: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  appName: { fontSize: 26, fontFamily: 'Inter_700Bold', lineHeight: 32 },
  profileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20, flexWrap: 'wrap' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginBottom: 20,
  },
  errorBannerText: { fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  unavailableCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 20,
  },
  unavailableText: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19, flex: 1 },
  section: { marginBottom: 24 },
});
