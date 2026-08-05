import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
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
import { useAds } from '@/hooks/useAds';
import { AdCard } from '@/components/AdCard';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import { AIDisclaimerNote } from '@/components/AIDisclaimerNote';
import { SampleDataBanner } from '@/components/SampleDataBanner';
import { useSubscription } from '@/context/SubscriptionContext';
import type { Ad } from '@/types';

type Platform_Filter = 'all' | 'facebook' | 'tiktok' | 'instagram';

const PLATFORM_TABS: { value: Platform_Filter; label: string; icon: string; color: string }[] = [
  { value: 'all', label: 'All', icon: 'grid', color: '#8892A4' },
  { value: 'facebook', label: 'Facebook', icon: 'facebook', color: '#1877F2' },
  { value: 'tiktok', label: 'TikTok', icon: 'music', color: '#010101' },
  { value: 'instagram', label: 'Instagram', icon: 'instagram', color: '#E1306C' },
];

export default function AdsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { features, isPro } = useSubscription();
  const [platform, setPlatform] = useState<Platform_Filter>('all');

  // Only fetch if user has Pro access
  const { data, isLoading, isFetching, refetch, isError } = useAds(platform);
  const ads = data?.ads ?? [];
  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: topInset + 8 }]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: colors.foreground }]}>{t('ads.title')}</Text>
        <View style={[styles.liveBadge, { backgroundColor: `${colors.hot}22` }]}>
          <View style={[styles.liveDot, { backgroundColor: colors.hot }]} />
          <Text style={[styles.liveText, { color: colors.hot }]}>{t('ads.live_badge')}</Text>
        </View>
      </View>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        {t('ads.tracking_stats', { count: ads.length > 0 ? `${ads.length}` : '1000' })}
      </Text>

      {/* AI data disclaimer */}
      <AIDisclaimerNote variant="inline" />
      {data?.isSampleData && <SampleDataBanner />}

      {/* Platform Tabs */}
      <View style={[styles.platformTabs, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
        {PLATFORM_TABS.map((tab) => (
          <TouchableOpacity
            key={tab.value}
            style={[
              styles.platformTab,
              {
                backgroundColor:
                  platform === tab.value ? colors.card : 'transparent',
              },
            ]}
            onPress={() => setPlatform(tab.value)}
            activeOpacity={0.8}
          >
            <Feather
              name={tab.icon as never}
              size={14}
              color={platform === tab.value ? (tab.value === 'all' ? colors.primary : tab.color) : colors.mutedForeground}
            />
            <Text
              style={[
                styles.tabLabel,
                {
                  color:
                    platform === tab.value
                      ? tab.value === 'all'
                        ? colors.primary
                        : tab.color
                      : colors.mutedForeground,
                },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Stats Row */}
      {ads.length > 0 && !isLoading && (
        <View style={styles.adStatsRow}>
          <View style={[styles.adStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.adStatValue, { color: colors.foreground }]}>
              {ads.filter((a: Ad) => a.isStillRunning).length}
            </Text>
            <Text style={[styles.adStatLabel, { color: colors.mutedForeground }]}>{t('ads.running')}</Text>
          </View>
          <View style={[styles.adStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.adStatValue, { color: colors.foreground }]}>
              {ads.filter((a: Ad) => a.adType === 'video').length}
            </Text>
            <Text style={[styles.adStatLabel, { color: colors.mutedForeground }]}>{t('ads.videos')}</Text>
          </View>
          <View style={[styles.adStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.adStatValue, { color: colors.foreground }]}>
              ${(ads.reduce((s: number, a: Ad) => s + (a.estimatedSpend ?? 0), 0) / 1000).toFixed(0)}K
            </Text>
            <Text style={[styles.adStatLabel, { color: colors.mutedForeground }]}>{t('ads.est_spend')}</Text>
          </View>
          <View style={[styles.adStat, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.adStatValue, { color: colors.foreground }]}>
              {Math.round(ads.reduce((s: number, a: Ad) => s + (a.runningDays ?? 0), 0) / Math.max(ads.length, 1))}d
            </Text>
            <Text style={[styles.adStatLabel, { color: colors.mutedForeground }]}>{t('ads.avg_duration')}</Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderEmpty = () => {
    if (isLoading || isFetching) {
      return (
        <>
          {[0, 1, 2].map((i) => (
            <SkeletonProductCard key={i} />
          ))}
        </>
      );
    }
    if (isError) {
      return (
        <View style={styles.empty}>
          <Feather name="wifi-off" size={40} color={colors.destructive} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('ads.error_title')}</Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            {t('errors.network')}
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.empty}>
        <Feather name="play-circle" size={40} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('ads.no_ads_title')}</Text>
        <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
          {t('common.retry')}
        </Text>
      </View>
    );
  };

  // Pro gate — shown inline when user doesn't have Pro
  if (!features.adsIntelligence) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.gateHeader, { paddingTop: topInset + 8 }]}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.foreground }]}>{t('ads.title')}</Text>
          </View>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {t('ads.tracking_stats', { count: '1000' })}
          </Text>
        </View>
        <View style={[styles.proGate, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.gateIcon, { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}28` }]}>
            <Feather name="lock" size={28} color={colors.warning} />
          </View>
          <Text style={[styles.gateTitle, { color: colors.foreground }]}>{t('ads.pro_title')}</Text>
          <Text style={[styles.gateDesc, { color: colors.mutedForeground }]}>
            {t('paywall.unlock_feature')}
          </Text>
          <View style={styles.gateFeatures}>
            {[t('ads.pro_track_viral'), t('ads.pro_see_spend'), t('ads.pro_find_creatives'), t('ads.pro_spy_campaigns')].map((f) => (
              <View key={f} style={styles.gateFeatureRow}>
                <Feather name="check" size={13} color={colors.primary} />
                <Text style={[styles.gateFeatureText, { color: colors.foreground }]}>{f}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.upgradeBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/upgrade')}
            activeOpacity={0.85}
          >
            <Feather name="zap" size={16} color={colors.primaryForeground} />
            <Text style={[styles.upgradeBtnText, { color: colors.primaryForeground }]}>
              {t('ads.pro_upgrade_btn')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={isLoading || isFetching ? [] : ads}
        keyExtractor={(item: Ad) => item.id}
        renderItem={({ item }) => <AdCard ad={item} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={refetch}
            tintColor={colors.primary}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  gateHeader: { paddingHorizontal: 16, marginBottom: 16, gap: 6 },
  proGate: {
    margin: 16,
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  gateIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  gateTitle: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  gateDesc: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  gateFeatures: { width: '100%', gap: 8, marginTop: 4 },
  gateFeatureRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gateFeatureText: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
    marginTop: 8,
    width: '100%',
  },
  upgradeBtnText: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  list: { paddingHorizontal: 16, paddingBottom: 100 },
  header: { marginBottom: 16, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  subtitle: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  platformTabs: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  platformTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabLabel: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  adStatsRow: { flexDirection: 'row', gap: 8 },
  adStat: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 3,
  },
  adStatValue: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  adStatLabel: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  emptyDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40 },
});
