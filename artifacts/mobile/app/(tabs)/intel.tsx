import React, { useState } from 'react';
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
import { useCompetitors } from '@/hooks/useAds';
import { useDashboardStats } from '@/hooks/useProducts';
import { CompetitorCard } from '@/components/CompetitorCard';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import { CategoryPills } from '@/components/CategoryPills';
import { AIDisclaimerNote } from '@/components/AIDisclaimerNote';
import { useSubscription } from '@/context/SubscriptionContext';
import { getApiErrorMessage } from '@/utils/errorMessage';
import type { Competitor } from '@/types';

const CATEGORIES = ['All', 'Beauty', 'Home & Kitchen', 'Pet Supplies', 'Fitness', 'Tech', 'Fashion'];

export default function IntelScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { features } = useSubscription();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeTab, setActiveTab] = useState<'competitors' | 'market'>('competitors');
  const [refreshing, setRefreshing] = useState(false);

  const { data: compData, isLoading: compLoading, isError: compError, error: compErrorObj, refetch: refetchComp } = useCompetitors(selectedCategory);
  const { data: statsData, isLoading: statsLoading, isError: statsError, error: statsErrorObj, refetch: refetchStats } = useDashboardStats();

  const competitors = compData?.competitors ?? [];
  const stats = statsData?.stats;
  const insights = statsData?.marketInsights ?? [];

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchComp(), refetchStats()]);
    setRefreshing(false);
  };

  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>{t('intel.title')}</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {t('intel.subtitle')}
        </Text>
      </View>

      {/* Tab Switch */}
      <View style={[styles.tabSwitch, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.switchTab, activeTab === 'competitors' && { backgroundColor: colors.card }]}
          onPress={() => setActiveTab('competitors')}
          activeOpacity={0.8}
        >
          <Feather
            name="eye"
            size={14}
            color={activeTab === 'competitors' ? colors.primary : colors.mutedForeground}
          />
          <Text
            style={[
              styles.switchTabText,
              { color: activeTab === 'competitors' ? colors.primary : colors.mutedForeground },
            ]}
          >
            {t('intel.tab_competitors')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.switchTab, activeTab === 'market' && { backgroundColor: colors.card }]}
          onPress={() => setActiveTab('market')}
          activeOpacity={0.8}
        >
          <Feather
            name="bar-chart-2"
            size={14}
            color={activeTab === 'market' ? colors.primary : colors.mutedForeground}
          />
          <Text
            style={[
              styles.switchTabText,
              { color: activeTab === 'market' ? colors.primary : colors.mutedForeground },
            ]}
          >
            {t('intel.tab_market')}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'competitors' ? (
        <View style={styles.section}>
          {/* Summary */}
          {competitors.length > 0 && (
            <View style={styles.compSummaryRow}>
              <View style={[styles.compStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.compStatVal, { color: colors.foreground }]}>{competitors.length}</Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>{t('intel.tracked')}</Text>
              </View>
              <View style={[styles.compStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.compStatVal, { color: colors.foreground }]}>
                  ${(competitors.reduce((s: number, c: Competitor) => s + c.monthlyRevenueEst, 0) / 1_000_000).toFixed(1)}M
                </Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>{t('intel.combined_rev')}</Text>
              </View>
              <View style={[styles.compStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.compStatVal, { color: colors.success }]}>
                  +{(competitors.reduce((s: number, c: Competitor) => s + c.trafficGrowth30d, 0) / Math.max(competitors.length, 1)).toFixed(1)}%
                </Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>{t('intel.avg_growth')}</Text>
              </View>
            </View>
          )}

          <SectionHeader
            title={t('intel.store_intelligence')}
            subtitle={t('intel.store_intelligence_desc')}
            icon="globe"
          />

          <CategoryPills
            selected={selectedCategory}
            onSelect={setSelectedCategory}
            categories={CATEGORIES}
          />

          <View style={{ marginTop: 12 }}>
            {!features.competitorAnalysis ? (
              /* Pro gate for competitor data */
              <View style={[styles.proGate, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.gateIcon, { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}28` }]}>
                  <Feather name="lock" size={26} color={colors.warning} />
                </View>
                <Text style={[styles.gateTitle, { color: colors.foreground }]}>{t('intel.pro_title')}</Text>
                <Text style={[styles.gateDesc, { color: colors.mutedForeground }]}>
                  {t('intel.pro_description')}
                </Text>
                <TouchableOpacity
                  style={[styles.upgradeBtn, { backgroundColor: colors.primary }]}
                  onPress={() => router.push('/upgrade')}
                  activeOpacity={0.85}
                >
                  <Feather name="zap" size={14} color={colors.primaryForeground} />
                  <Text style={[styles.upgradeBtnText, { color: colors.primaryForeground }]}>{t('intel.pro_upgrade_btn')}</Text>
                </TouchableOpacity>
              </View>
            ) : compLoading ? (
              [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
            ) : compError ? (
              <View style={styles.empty}>
                <Feather name="wifi-off" size={36} color={colors.destructive} />
                <Text style={[styles.emptyText, { color: colors.foreground }]}>
                  {t('intel.error_title')}
                </Text>
                <Text style={[styles.emptyText, { color: colors.mutedForeground, fontSize: 12 }]}>
                  {getApiErrorMessage(compErrorObj)}
                </Text>
              </View>
            ) : competitors.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="globe" size={36} color={colors.mutedForeground} />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                  {t('intel.no_competitors_title')}
                </Text>
              </View>
            ) : (
              competitors.map((c: Competitor) => (
                <CompetitorCard key={c.id} competitor={c} />
              ))
            )}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          {/* Market Overview — loading/error states */}
          {statsLoading && (
            <View>
              {[0, 1, 2].map((i) => <SkeletonProductCard key={i} />)}
            </View>
          )}
          {statsError && !statsLoading && (
            <View style={styles.empty}>
              <Feather name="wifi-off" size={36} color={colors.destructive} />
              <Text style={[styles.emptyText, { color: colors.foreground }]}>
                {t('intel.error_title')}
              </Text>
              <Text style={[styles.emptyText, { color: colors.mutedForeground, fontSize: 12 }]}>
                {getApiErrorMessage(statsErrorObj)}
              </Text>
            </View>
          )}
          {stats && (
            <>
              <SectionHeader title={t('intel.market_overview')} icon="trending-up" />
              <View style={styles.disclaimerWrap}>
                <AIDisclaimerNote variant="banner" />
              </View>
              <View style={styles.marketGrid}>
                <View style={[styles.marketCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.marketCardValue, { color: colors.primary }]}>
                    {typeof stats.avgProfitMargin === 'number' ? `${stats.avgProfitMargin}%` : '—'}
                  </Text>
                  <Text style={[styles.marketCardLabel, { color: colors.mutedForeground }]}>
                    {t('intel.avg_profit_margin_label')}
                  </Text>
                </View>
                <View style={[styles.marketCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.marketCardValue, { color: colors.foreground }]}>
                    {typeof stats.activeStores === 'number' ? `${(stats.activeStores as number / 1000).toFixed(0)}K` : '—'}
                  </Text>
                  <Text style={[styles.marketCardLabel, { color: colors.mutedForeground }]}>
                    {t('intel.active_stores')}
                  </Text>
                </View>
                <View style={[styles.marketCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.marketCardValue, { color: colors.success }]}>
                    +{typeof stats.marketGrowthPct === 'number' ? `${stats.marketGrowthPct}%` : '—'}
                  </Text>
                  <Text style={[styles.marketCardLabel, { color: colors.mutedForeground }]}>
                    {t('intel.market_growth')}
                  </Text>
                </View>
                <View style={[styles.marketCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.marketCardValue, { color: colors.foreground }]}>
                    {typeof stats.totalAdsTracked === 'number' ? `${(stats.totalAdsTracked as number / 1000).toFixed(0)}K` : '—'}
                  </Text>
                  <Text style={[styles.marketCardLabel, { color: colors.mutedForeground }]}>
                    {t('intel.ads_tracked')}
                  </Text>
                </View>
              </View>
            </>
          )}

          {/* Hot Categories */}
          {stats?.hotCategories && (
            <View style={styles.hotSection}>
              <SectionHeader title={t('intel.hot_categories')} icon="zap" iconColor={colors.hot} />
              {(stats.hotCategories as string[]).map((cat: string, i: number) => (
                <View
                  key={cat}
                  style={[styles.hotCatRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={[styles.rankBadge, { backgroundColor: i < 3 ? `${colors.hot}22` : colors.secondary }]}>
                    <Text style={[styles.rankText, { color: i < 3 ? colors.hot : colors.mutedForeground }]}>
                      #{i + 1}
                    </Text>
                  </View>
                  <Text style={[styles.hotCatName, { color: colors.foreground }]}>{cat}</Text>
                  <Feather name="trending-up" size={14} color={colors.success} />
                </View>
              ))}
            </View>
          )}

          {/* Market Insights */}
          {insights.length > 0 && (
            <View style={styles.insightsSection}>
              <SectionHeader title={t('intel.ai_insights')} icon="cpu" />
              {insights.map((ins, i) => (
                <View
                  key={i}
                  style={[styles.insightCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.insightHeader}>
                    <Text style={[styles.insightTitle, { color: colors.foreground }]}>
                      {ins.title}
                    </Text>
                    <View
                      style={[
                        styles.urgencyBadge,
                        {
                          backgroundColor:
                            ins.urgency === 'high'
                              ? `${colors.hot}22`
                              : ins.urgency === 'medium'
                              ? `${colors.warning}22`
                              : colors.secondary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.urgencyText,
                          {
                            color:
                              ins.urgency === 'high'
                                ? colors.hot
                                : ins.urgency === 'medium'
                                ? colors.warning
                                : colors.mutedForeground,
                          },
                        ]}
                      >
                        {ins.urgency.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.insightDesc, { color: colors.mutedForeground }]}>
                    {ins.description}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16 },
  header: { marginBottom: 16, gap: 4 },
  title: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  subtitle: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  tabSwitch: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    marginBottom: 20,
    gap: 4,
  },
  switchTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
  },
  switchTabText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  section: { gap: 16 },
  disclaimerWrap: { marginTop: -4 },
  compSummaryRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  compStat: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  compStatVal: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  compStatLabel: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  proGate: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  gateIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  gateTitle: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  gateDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    marginTop: 4,
    paddingHorizontal: 24,
  },
  upgradeBtnText: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  empty: { alignItems: 'center', paddingTop: 40, gap: 10 },
  emptyText: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  marketGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  marketCard: {
    width: '47%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  marketCardValue: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  marketCardLabel: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  hotSection: { gap: 8 },
  hotCatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  rankBadge: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  hotCatName: { flex: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  insightsSection: { gap: 10 },
  insightCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  insightHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  insightTitle: { flex: 1, fontSize: 14, fontFamily: 'Inter_600SemiBold', lineHeight: 20 },
  urgencyBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5 },
  urgencyText: { fontSize: 10, fontFamily: 'Inter_700Bold' },
  insightDesc: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },
});
