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
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useCompetitors } from '@/hooks/useAds';
import { useDashboardStats } from '@/hooks/useProducts';
import { SectionHeader } from '@/components/SectionHeader';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import {
  ProvenanceBanner,
  SourceStatusChips,
  UnavailableState,
} from '@/components/SourceStatus';
import { getApiErrorMessage } from '@/utils/errorMessage';
import { formatCount, formatMoney, isPresentNumber } from '@/utils/productFormat';

/**
 * Competitor store data (traffic/revenue) has no legitimate real source
 * connected, so that tab is an honest unavailable state. The summary tab
 * shows only non-null statistics computed from fetched listings.
 */
export default function IntelScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'competitors' | 'summary'>('competitors');
  const [refreshing, setRefreshing] = useState(false);

  const compQuery = useCompetitors();
  const statsQuery = useDashboardStats();
  const stats = statsQuery.data?.stats ?? null;
  const sources = compQuery.data?.sources ?? statsQuery.data?.sources;

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([compQuery.refetch(), statsQuery.refetch()]);
    setRefreshing(false);
  };

  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  const summaryCards: { label: string; value: string }[] = [];
  if (stats) {
    const fetched = stats.productsFetched ?? stats.productsTracked;
    if (isPresentNumber(fetched)) {
      summaryCards.push({
        label: t('dashboard.products_fetched', 'Listings fetched'),
        value: formatCount(fetched) ?? '',
      });
    }
    if (isPresentNumber(stats.sourcesOk)) {
      summaryCards.push({
        label: t('dashboard.sources_connected', 'Sources connected'),
        value: String(stats.sourcesOk),
      });
    }
    if (isPresentNumber(stats.avgScore)) {
      summaryCards.push({
        label: t('dashboard.avg_score', 'Avg score (est.)'),
        value: stats.avgScore.toFixed(0),
      });
    }
    const avgPrice = formatMoney(stats.avgPrice);
    if (avgPrice) {
      summaryCards.push({
        label: t('dashboard.avg_price', 'Avg fetched price'),
        value: avgPrice,
      });
    }
    if (isPresentNumber(stats.avgProfitMargin)) {
      summaryCards.push({
        label: t('dashboard.avg_profit_margin', 'Avg gross margin*'),
        value: `${stats.avgProfitMargin.toFixed(0)}%`,
      });
    }
  }
  const categories = stats?.hotCategories?.filter(Boolean) ?? [];

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>{t('intel.title')}</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          {t('intel.subtitle', 'Source status and statistics from fetched listings')}
        </Text>
      </View>

      <ProvenanceBanner fetchedAt={statsQuery.data?.fetchedAt} />
      <SourceStatusChips sources={sources} />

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
          style={[styles.switchTab, activeTab === 'summary' && { backgroundColor: colors.card }]}
          onPress={() => setActiveTab('summary')}
          activeOpacity={0.8}
        >
          <Feather
            name="bar-chart-2"
            size={14}
            color={activeTab === 'summary' ? colors.primary : colors.mutedForeground}
          />
          <Text
            style={[
              styles.switchTabText,
              { color: activeTab === 'summary' ? colors.primary : colors.mutedForeground },
            ]}
          >
            {t('intel.tab_summary', 'Fetched summary')}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'competitors' ? (
        compQuery.isLoading ? (
          [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
        ) : compQuery.isError ? (
          <View style={styles.empty}>
            <Feather name="wifi-off" size={36} color={colors.destructive} />
            <Text style={[styles.emptyText, { color: colors.foreground }]}>
              {t('intel.error_title')}
            </Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground, fontSize: 12 }]}>
              {getApiErrorMessage(compQuery.error)}
            </Text>
          </View>
        ) : (
          <UnavailableState
            title={t('intel.unavailable_title', 'Competitor data unavailable')}
            body={t(
              'intel.unavailable_body',
              'Competitor traffic, revenue and ad spend cannot be fetched from a legitimate public source, and this app does not invent them. Use Discover to compare real competing listings and competition counts from connected sources instead.',
            )}
            reason={compQuery.data?.reason ?? compQuery.data?.message}
            sources={compQuery.data?.sources}
          />
        )
      ) : (
        <View style={styles.section}>
          {statsQuery.isLoading ? (
            [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
          ) : statsQuery.isError ? (
            <View style={styles.empty}>
              <Feather name="wifi-off" size={36} color={colors.destructive} />
              <Text style={[styles.emptyText, { color: colors.foreground }]}>
                {t('intel.error_title')}
              </Text>
              <Text style={[styles.emptyText, { color: colors.mutedForeground, fontSize: 12 }]}>
                {getApiErrorMessage(statsQuery.error)}
              </Text>
            </View>
          ) : summaryCards.length === 0 && categories.length === 0 ? (
            <UnavailableState
              title={t('intel.summary_unavailable_title', 'No fetched summary yet')}
              body={t(
                'dashboard.stats_unavailable',
                'No summary statistics yet — they are computed only from real fetched listings once a source is connected.',
              )}
              reason={statsQuery.data?.message}
              sources={statsQuery.data?.sources}
            />
          ) : (
            <>
              <SectionHeader
                title={t('intel.summary_title', 'Summary of fetched listings')}
                icon="bar-chart-2"
              />
              <View style={styles.grid}>
                {summaryCards.map((card) => (
                  <View
                    key={card.label}
                    style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <Text style={[styles.cardValue, { color: colors.foreground }]}>{card.value}</Text>
                    <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>
                      {card.label}
                    </Text>
                  </View>
                ))}
              </View>
              {categories.length > 0 ? (
                <>
                  <SectionHeader
                    title={t('intel.fetched_categories', 'Categories in fetched listings')}
                    icon="tag"
                  />
                  {categories.map((cat) => (
                    <View
                      key={cat}
                      style={[styles.catRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Text style={[styles.catName, { color: colors.foreground }]}>{cat}</Text>
                    </View>
                  ))}
                </>
              ) : null}
            </>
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
  section: { gap: 12 },
  empty: { alignItems: 'center', paddingTop: 40, gap: 10 },
  emptyText: { fontSize: 14, fontFamily: 'Inter_500Medium', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '47%', borderRadius: 12, borderWidth: 1, padding: 14, gap: 6 },
  cardValue: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  cardLabel: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  catRow: { borderRadius: 12, borderWidth: 1, padding: 14 },
  catName: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
});
