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
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useTrendingProducts, useDailyPicks, useDashboardStats } from '@/hooks/useProducts';
import { ProductCard } from '@/components/ProductCard';
import { StatCard } from '@/components/StatCard';
import { SectionHeader } from '@/components/SectionHeader';
import { CategoryPills } from '@/components/CategoryPills';
import { SkeletonProductCard, SkeletonStatCard } from '@/components/SkeletonCard';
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
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [refreshing, setRefreshing] = React.useState(false);

  const { data: statsData, refetch: refetchStats, isFetching: statsFetching } = useDashboardStats();
  const {
    data: trendingData,
    refetch: refetchTrending,
    isFetching: trendingFetching,
    isLoading: trendingLoading,
  } = useTrendingProducts('US', selectedCategory);
  const {
    data: picksData,
    refetch: refetchPicks,
    isLoading: picksLoading,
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
            Good {getTimeOfDay()}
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
        {!stats || statsFetching ? (
          <>
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
          </>
        ) : (
          <>
            <StatCard
              label="Products Tracked"
              value={fmtNum(stats.productsTracked as number)}
              icon="package"
              accent={colors.primary}
              trend="up"
              trendValue={`+${stats.marketGrowthPct}%`}
            />
            <StatCard
              label="Trending Today"
              value={fmtNum(stats.trendingToday as number)}
              icon="trending-up"
              accent={colors.hot}
              trend="up"
              trendValue="vs yesterday"
            />
            <StatCard
              label="New Opportunities"
              value={fmtNum(stats.newOpportunities as number)}
              icon="zap"
              accent={colors.accent}
              trend="up"
              trendValue="this week"
            />
          </>
        )}
      </View>

      {/* Market Insights */}
      {insights.length > 0 && (
        <View style={styles.section}>
          <SectionHeader title="Market Insights" icon="bar-chart-2" />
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
          title="Daily AI Picks"
          subtitle="Updated every morning"
          icon="star"
          iconColor={colors.warning}
          badge={picks.length || undefined}
        />
        {picksLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.pickCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <SkeletonStatCard />
              </View>
            ))}
          </ScrollView>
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
                    <Text style={[styles.aiPickText, { color: colors.warning }]}>PICK</Text>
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
        <SectionHeader title="Trending Now" icon="zap" iconColor={colors.hot} />
        <CategoryPills selected={selectedCategory} onSelect={setSelectedCategory} />
      </View>

      {/* Trending Products */}
      <View style={styles.section}>
        {isLoading || trendingFetching ? (
          [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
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
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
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
});
