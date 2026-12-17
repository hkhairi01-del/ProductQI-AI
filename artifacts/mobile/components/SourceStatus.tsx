import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { formatFetchedAt, sourceLabel } from '@/utils/productFormat';
import type { SourcesStatus } from '@/types';

/**
 * Honest data-source labelling for real fetched data:
 * provenance banner, per-source status chips, TikTok/Etsy notices, and
 * empty / no-source-configured states naming the Vercel env vars to add
 * (names only — never values).
 */

const SOURCE_ORDER = ['aliexpress', 'ebay', 'etsy', 'tiktok'] as const;

/** Env var names (only) an operator must set in Vercel per source. */
export const SOURCE_ENV_KEYS: Record<string, string[]> = {
  aliexpress: ['ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET'],
  ebay: ['EBAY_CLIENT_ID', 'EBAY_CLIENT_SECRET'],
  etsy: ['ETSY_ENABLED', 'ETSY_API_KEY'],
};

export function anySourceOk(sources?: SourcesStatus): boolean {
  if (!sources) return false;
  return SOURCE_ORDER.some((key) => sources[key]?.status === 'ok');
}

export function ProvenanceBanner({ fetchedAt }: { fetchedAt?: string | null }) {
  const colors = useColors();
  const { t } = useTranslation();
  const date = formatFetchedAt(fetchedAt);
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: `${colors.success}10`, borderColor: `${colors.success}40` },
      ]}
    >
      <Feather name="check-circle" size={14} color={colors.success} />
      <View style={styles.bannerTextWrap}>
        <Text style={[styles.bannerTitle, { color: colors.success }]}>
          {t('real_data.banner_title', 'Real listings, fetched from source')}
        </Text>
        <Text style={[styles.bannerBody, { color: colors.mutedForeground }]}>
          {date
            ? t('real_data.banner_body_fetched', {
                date,
                defaultValue:
                  'Prices and counts come from the named marketplace (fetched {{date}}). The score is an estimate computed from those fetched fields — not a sales guarantee.',
              })
            : t(
                'real_data.banner_body',
                'Prices and counts come from the named marketplace. The score is an estimate computed from those fetched fields — not a sales guarantee.',
              )}
        </Text>
      </View>
    </View>
  );
}

function statusLabel(status: string, t: (key: string, fallback: string) => string): string {
  switch (status) {
    case 'ok':
      return t('real_data.status_ok', 'Connected');
    case 'not_configured':
      return t('real_data.status_not_configured', 'Not configured');
    case 'disabled':
      return t('real_data.status_disabled', 'Disabled');
    case 'unavailable':
      return t('real_data.status_unavailable', 'Unavailable');
    case 'error':
      return t('real_data.status_error', 'Error');
    default:
      return status;
  }
}

export function SourceStatusChips({ sources }: { sources?: SourcesStatus }) {
  const colors = useColors();
  const { t } = useTranslation();
  if (!sources) return null;
  const entries = SOURCE_ORDER.filter((key) => sources[key]);
  if (entries.length === 0) return null;

  const chipColor = (status: string) =>
    status === 'ok'
      ? colors.success
      : status === 'error'
        ? colors.destructive
        : colors.warning;

  return (
    <View style={styles.chipsWrap}>
      <View style={styles.chipsRow}>
        {entries.map((key) => {
          const entry = sources[key]!;
          const color = chipColor(entry.status);
          return (
            <View
              key={key}
              style={[
                styles.chip,
                { backgroundColor: `${color}14`, borderColor: `${color}45` },
              ]}
            >
              <View style={[styles.chipDot, { backgroundColor: color }]} />
              <Text style={[styles.chipText, { color: colors.foreground }]}>
                {sourceLabel(key)}
                {typeof entry.count === 'number' && entry.status === 'ok'
                  ? ` · ${entry.count}`
                  : ''}
              </Text>
              <Text style={[styles.chipStatus, { color }]}>
                {statusLabel(entry.status, t)}
              </Text>
            </View>
          );
        })}
      </View>
      {sources.tiktok && sources.tiktok.status !== 'ok' ? (
        <Text style={[styles.notice, { color: colors.mutedForeground }]}>
          {t(
            'real_data.tiktok_unavailable',
            'TikTok data is unavailable: there is no public TikTok trending-products API. It needs a licensed data provider (e.g. FastMoss/EchoTik) before it can be shown.',
          )}
          {sources.tiktok.reason ? ` ${sources.tiktok.reason}` : ''}
        </Text>
      ) : null}
      {sources.etsy && sources.etsy.status === 'disabled' ? (
        <Text style={[styles.notice, { color: colors.mutedForeground }]}>
          {t(
            'real_data.etsy_disabled',
            'Etsy is disabled: commercial cross-seller research access is restricted by Etsy, so Etsy listings are not shown.',
          )}
          {sources.etsy.message ? ` ${sources.etsy.message}` : ''}
        </Text>
      ) : null}
      {entries
        .filter((key) => sources[key]?.status === 'error' && sources[key]?.message)
        .map((key) => (
          <Text key={`${key}-error`} style={[styles.notice, { color: colors.destructive }]}>
            {sourceLabel(key)}: {sources[key]!.message}
          </Text>
        ))}
    </View>
  );
}

/**
 * Empty state. When no source is configured, name exactly which API keys
 * to add in Vercel (names only). Otherwise a plain no-results message.
 */
export function ProductsEmptyState({
  sources,
  message,
}: {
  sources?: SourcesStatus;
  message?: string;
}) {
  const colors = useColors();
  const { t } = useTranslation();
  const configured = anySourceOk(sources);
  const hasError =
    !!sources && Object.values(sources).some((entry) => entry?.status === 'error');
  const missing = SOURCE_ORDER.filter(
    (key) => key !== 'tiktok' && sources?.[key]?.status === 'not_configured',
  );
  // No status information at all (e.g. bare 503): list every source's keys.
  const keysToShow =
    !configured && missing.length === 0 && !sources
      ? (['aliexpress', 'ebay', 'etsy'] as const)
      : missing;

  return (
    <View
      style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <Feather
        name={configured ? 'search' : 'key'}
        size={32}
        color={colors.mutedForeground}
      />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
        {configured
          ? t('discover.no_results_title', 'No products found')
          : hasError
            ? t('real_data.sources_error_title', 'Data sources returned an error')
            : t('real_data.no_sources_title', 'No data source configured yet')}
      </Text>
      <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>
        {configured
          ? t(
              'discover.no_results_description',
              'Try a different search term or adjust your filters',
            )
          : hasError
            ? t(
                'real_data.sources_error_body',
                'Connected sources could not be fetched right now. No listings are shown rather than invented ones — try again shortly.',
              )
            : t(
              'real_data.no_sources_body',
              'This app only shows real fetched listings, so nothing is displayed until a marketplace API is connected. Add these environment variables in Vercel (Project Settings → Environment Variables), then redeploy:',
            )}
      </Text>
      {!configured && !hasError
        ? keysToShow.map((key) => (
            <View key={key} style={styles.keyBlock}>
              <Text style={[styles.keySource, { color: colors.foreground }]}>
                {sourceLabel(key)}
              </Text>
              {(SOURCE_ENV_KEYS[key] ?? []).map((name) => (
                <Text key={name} style={[styles.keyName, { color: colors.primary }]}>
                  {name}
                </Text>
              ))}
            </View>
          ))
        : null}
      {message ? (
        <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>{message}</Text>
      ) : null}
      <SourceStatusChips sources={sources} />
    </View>
  );
}

/** Full-screen honest unavailable state for ads / competitors. */
export function UnavailableState({
  title,
  body,
  reason,
  sources,
}: {
  title: string;
  body: string;
  reason?: string;
  sources?: SourcesStatus;
}) {
  const colors = useColors();
  return (
    <View
      style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <Feather name="slash" size={32} color={colors.mutedForeground} />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>{body}</Text>
      {reason ? (
        <Text style={[styles.emptyBody, { color: colors.mutedForeground }]}>{reason}</Text>
      ) : null}
      <SourceStatusChips sources={sources} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  bannerTextWrap: { flex: 1, gap: 2 },
  bannerTitle: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  bannerBody: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 17 },
  chipsWrap: { gap: 8, marginBottom: 12 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  chipStatus: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  notice: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 17 },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 17, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  emptyBody: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 19,
    textAlign: 'center',
  },
  keyBlock: { alignItems: 'center', gap: 2 },
  keySource: { fontSize: 12, fontFamily: 'Inter_700Bold', textTransform: 'uppercase' },
  keyName: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
});
