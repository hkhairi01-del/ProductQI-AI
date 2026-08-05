import React, { useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  FlatList,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useTrendingProducts, useDailyPicks, useDashboardStats } from '@/hooks/useProducts';
import { ProductCard } from '@/components/ProductCard';
import { StatCard } from '@/components/StatCard';
import { SectionHeader } from '@/components/SectionHeader';
import { CategoryPills } from '@/components/CategoryPills';
import { SkeletonProductCard, SkeletonStatCard } from '@/components/SkeletonCard';
import { AIDisclaimerNote } from '@/components/AIDisclaimerNote';
import { getApiErrorMessage } from '@/utils/errorMessage';
import type { Product } from '@/types';

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { features } = useSubscription();
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [refreshing, setRefreshing] = React.useState(false);

  const { data: statsData, refetch: refetchStats, isFetching: statsFetching, isError: statsError, error: statsErrorObj } = useDashboardStats();
  const {
    data: trendingData,
    refetch: refetchTrending,
    isFetching: trendingFetching,
    isLoading: trendingLoading,
    isError: trendingError,
    error: trendingErrorObj,
  } = useTrendingProducts('US', selectedCategory);
  const {
    data: picksData,
    refetch: refetchPicks,
    isLoading: picksLoading,
    isError: picksError,
    error: picksErrorObj,
  } = useDailyPicks();

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchStats(), refetchTrending(), refetchPicks()]);
    setRefreshing(false);
  }, [refetchStats, refetchTrending, refetchPicks]);

  const stats = statsData?.stats;
  const insights = statsData?.marketInsights ?? [];
  const trending = trendingData?.products ?? [];
  const picks = picksData?.picks ?? [];

  const isLoading = trendingLoading || picksLoading;
  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  const urgencyColor = (u: string) => {
    if (u === 'high') return colors.hot;
    if (u === 'medium') return colors.warning;
    return colors.mutedForeground;
  };

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 16 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
    >
      {/* Header */}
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

      {/* Stats Row */}
      <View style={styles.statsRow}>
        {statsFetching || (!stats && !statsError) ? (
          <>
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
          </>
        ) : statsError || !stats ? (
          <View style={[styles.errorBanner, { backgroundColor: `${colors.destructive}12`, borderColor: `${colors.destructive}30` }]}>
            <Feather name="wifi-off" size={14} color={colors.destructive} />
            <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
              {statsErrorObj ? getApiErrorMessage(statsErrorObj) : t('dashboard.error_stats')}
            </Text>
          </View>
        ) : (
          <>
            <StatCard
              label={t('dashboard.products_tracked')}
              value={fmtNum(stats.productsTracked as number)}
              icon="package"
              accent={colors.primary}
              trend="up"
              trendValue={`+${stats.marketGrowthPct}%`}
            />
            <StatCard
              label={t('dashboard.trending_today')}
              value={fmtNum(stats.trendingToday as number)}
              icon="trending-up"
              accent={colors.hot}
              trend="up"
              trendValue={t('dashboard.vs_yesterday')}
            />
            <StatCard
              label={t('dashboard.new_opportunities')}
              value={fmtNum(stats.newOpportunities as number)}
              icon="zap"
              accent={colors.accent}
              trend="up"
              trendValue={t('dashboard.this_week')}
            />
          </>
        )}
      </View>
      <View style={styles.disclaimerRow}>
        <AIDisclaimerNote variant="inline" />
      </View>
      {/* Market Insights */}
      {insights.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title={t('dashboard.market_insights')} icon="bar-chart-2" />
          <View style={styles.insightsCol}>
            {insights.slice(0, 2).map((ins, i) => (
              <View
                key={i}
                style={[styles.insightCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.insightTop}>
                  <View
                    style={[
                      styles.urgencyDot,
                      { backgroundColor: urgencyColor(ins.urgency) },
                    ]}
                  />
                  <Text
                    style={[styles.insightTitle, { color: colors.foreground }]}
                    numberOfLines={1}
                  >
                    {ins.title}
                  </Text>
                  <View
                    style={[
                      styles.trendBadge,
                      {
                        backgroundColor:
                          ins.trend === 'up'
                            ? `${colors.success}22`
                            : ins.trend === 'down'
                            ? `${colors.destructive}22`
                            : colors.secondary,
                      },
                    ]}
                  >
                    <Feather
                      name={ins.trend === 'up' ? 'trending-up' : ins.trend === 'down' ? 'trending-down' : 'minus'}
                      size={12}
                      color={
                        ins.trend === 'up'
                          ? colors.success
                          : ins.trend === 'down'
                          ? colors.destructive
                          : colors.mutedForeground
                      }
                    />
                  </View>
                </View>
                <Text style={[styles.insightDesc, { color: colors.mutedForeground }]}>
                  {ins.description}
                </Text>
                <Text style={[styles.insightCategory, { color: colors.primary }]}>
                  {ins.category}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Daily AI Picks */}
      <View style={styles.section}>
        <SectionHeader
          title={t('dashboard.daily_picks_title')}
          subtitle={features.dailyPicks ? t('dashboard.daily_picks_subtitle') : t('dashboard.daily_picks_pro_label')}
          icon="star"
          iconColor={colors.warning}
          badge={features.dailyPicks && picks.length ? picks.length : undefined}
        />
        {!features.dailyPicks ? (
          /* Locked state for free users */
          <TouchableOpacity
            style={[styles.picksLocked, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => router.push('/upgrade')}
            activeOpacity={0.85}
          >
            <View style={[styles.picksLockedIcon, { backgroundColor: `${colors.warning}18` }]}>
              <Feather name="lock" size={16} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.picksLockedTitle, { color: colors.foreground }]}>{t('dashboard.daily_picks_title')} — Pro</Text>
              <Text style={[styles.picksLockedDesc, { color: colors.mutedForeground }]}>
                {t('dashboard.daily_picks_pro_desc')}
              </Text>
            </View>
            <View style={[styles.picksUpgradeBadge, { backgroundColor: colors.primary }]}>
              <Text style={[styles.picksUpgradeBadgeText, { color: colors.primaryForeground }]}>{t('common.upgrade')}</Text>
            </View>
          </TouchableOpacity>
        ) : picksLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.pickCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <SkeletonStatCard />
              </View>
            ))}
          </ScrollView>
        ) : picksError ? (
          <View style={[styles.errorBanner, { backgroundColor: `${colors.destructive}12`, borderColor: `${colors.destructive}30` }]}>
            <Feather name="wifi-off" size={14} color={colors.destructive} />
            <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
              {picksErrorObj ? getApiErrorMessage(picksErrorObj) : t('dashboard.error_stats')}
            </Text>
          </View>
        ) : picks.length === 0 ? (
          <View style={[styles.picksEmpty, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="star" size={22} color={colors.mutedForeground} />
            <Text style={[styles.picksEmptyText, { color: colors.mutedForeground }]}>{t('dashboard.daily_picks_subtitle')}</Text>
          </View>
        ) : (
          <FlatList
            data={picks.slice(0, 6)}
            keyExtractor={(item) => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.pickCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.pickTop}>
                  <View style={[styles.aiPickBadge, { backgroundColor: `${colors.warning}22` }]}>
                    <Feather name="star" size={10} color={colors.warning} />
                    <Text style={[styles.aiPickText, { color: colors.warning }]}>{t('dashboard.pick_badge')}</Text>
                  </View>
                  <Text style={[styles.pickScore, { color: colors.primary }]}>{item.aiScore}</Text>
                </View>
                <Text style={[styles.pickTitle, { color: colors.foreground }]} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.pickReason && (
                  <Text style={[styles.pickReason, { color: colors.mutedForeground }]} numberOfLines={2}>
                    {item.pickReason}
                  </Text>
                )}
                <View style={styles.pickMeta}>
                  <Text style={[styles.pickPrice, { color: colors.foreground }]}>
                    ${item.price.toFixed(2)}
                  </Text>
                  <Text style={[styles.pickGrowth, { color: colors.success }]}>
                    +{item.growthPercent.toFixed(0)}%
                  </Text>
                </View>
              </View>
            )}
          />
        )}
      </View>

      {/* Category Filter */}
      <View style={styles.section}>
        <SectionHeader title={t('dashboard.trending_now')} icon="zap" iconColor={colors.hot} />
        <CategoryPills selected={selectedCategory} onSelect={setSelectedCategory} />
      </View>

      {/* Trending Products */}
      <View style={styles.section}>
        {isLoading || trendingFetching ? (
          [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
        ) : trendingError ? (
          <View style={[styles.errorBanner, { backgroundColor: `${colors.destructive}12`, borderColor: `${colors.destructive}30` }]}>
            <Feather name="wifi-off" size={14} color={colors.destructive} />
            <Text style={[styles.errorBannerText, { color: colors.destructive }]}>
              {trendingErrorObj ? getApiErrorMessage(trendingErrorObj) : t('dashboard.error_stats')}
            </Text>
          </View>
        ) : trending.length === 0 ? (
          <View style={[styles.trendingEmpty, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="zap" size={24} color={colors.mutedForeground} />
            <Text style={[styles.trendingEmptyText, { color: colors.mutedForeground }]}>{t('discover.no_results_description')}</Text>
          </View>
        ) : (
          trending.map((product: Product) => (
            <ProductCard key={product.id} product={product} />
          ))
        )}
      </View>

      {/* Bottom Padding */}
      <View style={{ height: Platform.OS === 'web' ? 100 : 100 }} />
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
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 8, flexWrap: 'wrap' },
  disclaimerRow: { marginBottom: 20 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    flex: 1,
  },
  errorBannerText: { fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  picksEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  picksEmptyText: { fontSize: 13, fontFamily: 'Inter_400Regular', flex: 1 },
  trendingEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 32,
  },
  trendingEmptyText: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  section: { marginBottom: 24 },
  insightsCol: { gap: 10 },
  insightCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  insightTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  urgencyDot: { width: 7, height: 7, borderRadius: 4 },
  insightTitle: { flex: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  trendBadge: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  insightDesc: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },
  insightCategory: { fontSize: 11, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.3 },
  pickCard: {
    width: 180,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  pickTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  aiPickBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  aiPickText: { fontSize: 10, fontFamily: 'Inter_700Bold' },
  pickScore: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  pickTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold', lineHeight: 20 },
  pickReason: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 17 },
  pickMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  pickPrice: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  pickGrowth: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  picksLocked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  picksLockedIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picksLockedTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  picksLockedDesc: { fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2 },
  picksUpgradeBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  picksUpgradeBadgeText: { fontSize: 12, fontFamily: 'Inter_700Bold' },
});
