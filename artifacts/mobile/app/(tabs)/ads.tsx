import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAds } from '@/hooks/useAds';
import { SkeletonProductCard } from '@/components/SkeletonCard';
import { UnavailableState } from '@/components/SourceStatus';
import { getApiErrorMessage } from '@/utils/errorMessage';

/**
 * Ads intelligence has no legitimate real data source connected (no public
 * TikTok/Meta commercial ad API for this use), so this screen shows an
 * honest unavailable state instead of invented ads — for every plan.
 */
export default function AdsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { data, isLoading, isFetching, refetch, isError, error } = useAds();
  const topInset = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !isLoading}
          onRefresh={refetch}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={[styles.title, { color: colors.foreground }]}>{t('ads.title')}</Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        {t('ads.subtitle_unavailable', 'Not available yet — no real ads data source is connected')}
      </Text>

      {isLoading ? (
        [0, 1, 2].map((i) => <SkeletonProductCard key={i} />)
      ) : isError ? (
        <View style={styles.empty}>
          <Feather name="wifi-off" size={40} color={colors.destructive} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {t('ads.error_title')}
          </Text>
          <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]}>
            {getApiErrorMessage(error)}
          </Text>
        </View>
      ) : (
        <UnavailableState
          title={t('ads.unavailable_title', 'Ads data unavailable')}
          body={t(
            'ads.unavailable_body',
            'There is no public API for other advertisers’ TikTok, Facebook or Instagram ads, spend or conversions, and this app does not invent them. This section will only appear when a licensed, legitimate ads data source is connected.',
          )}
          reason={data?.reason ?? data?.message}
          sources={data?.sources}
        />
      )}
      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  subtitle: { fontSize: 13, fontFamily: 'Inter_400Regular', marginBottom: 8 },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  emptyDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center', paddingHorizontal: 40 },
});
