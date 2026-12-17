import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import type { FilterSource, ProductFilters } from '@/types';

interface Props {
  visible: boolean;
  onClose: () => void;
  filters: ProductFilters;
  onApply: (filters: ProductFilters) => void;
}

export const DEFAULT_PRODUCT_FILTERS: ProductFilters = {
  source: 'all',
  category: 'all',
  minScore: 0,
  maxPrice: null,
  minMarginPct: 0,
};

const SCORE_OPTIONS = [0, 40, 60, 70, 80];
const MARGIN_OPTIONS = [0, 30, 50, 60, 70];
const MAX_PRICE_OPTIONS: (number | null)[] = [null, 10, 25, 50, 100];

/**
 * Filters over real fetched listings: source is sent to the search API;
 * score/price/margin are applied client-side to fetched fields only
 * (products missing a field are excluded by that filter, never guessed).
 */
export function FilterSheet({ visible, onClose, filters, onApply }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [local, setLocal] = useState<ProductFilters>(filters);

  useEffect(() => {
    if (visible) setLocal(filters);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => {
    onApply(local);
    onClose();
  };

  const bottomInset = Platform.OS === 'web' ? 34 : insets.bottom;

  const sources: { value: FilterSource; label: string }[] = [
    { value: 'all', label: t('filter.all_sources', 'All sources') },
    { value: 'aliexpress', label: 'AliExpress' },
    { value: 'ebay', label: 'eBay' },
    { value: 'etsy', label: 'Etsy' },
  ];

  const chip = (active: boolean) => ({
    backgroundColor: active ? `${colors.primary}22` : colors.card,
    borderColor: active ? colors.primary : colors.border,
  });
  const chipText = (active: boolean) => ({
    color: active ? colors.primary : colors.foreground,
  });

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        <View style={styles.handleArea}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
        </View>

        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => setLocal(DEFAULT_PRODUCT_FILTERS)} activeOpacity={0.7}>
            <Text style={[styles.resetText, { color: colors.mutedForeground }]}>{t('filter.reset')}</Text>
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.foreground }]}>{t('filter.title')}</Text>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7}>
            <Feather name="x" size={22} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.source', 'Source')}
            </Text>
            <View style={styles.optionGrid}>
              {sources.map((s) => (
                <TouchableOpacity
                  key={s.value}
                  style={[styles.optionChip, chip(local.source === s.value)]}
                  onPress={() => setLocal((f) => ({ ...f, source: s.value }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.optionText, chipText(local.source === s.value)]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.sectionNote, { color: colors.mutedForeground }]}>
              {t(
                'real_data.filter_source_note',
                'TikTok is not listed: it has no public trending-products API and needs a licensed provider. Etsy may be disabled by access restrictions.',
              )}
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.minimum_score', 'Minimum estimated score')}
            </Text>
            <View style={styles.optionRow}>
              {SCORE_OPTIONS.map((score) => (
                <TouchableOpacity
                  key={score}
                  style={[styles.scoreChip, chip(local.minScore === score)]}
                  onPress={() => setLocal((f) => ({ ...f, minScore: score }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.scoreText, chipText(local.minScore === score)]}>
                    {score === 0 ? t('filter.any') : `${score}+`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.max_price', 'Max listing price')}
            </Text>
            <View style={styles.optionRow}>
              {MAX_PRICE_OPTIONS.map((price) => (
                <TouchableOpacity
                  key={price === null ? 'any' : price}
                  style={[styles.scoreChip, chip(local.maxPrice === price)]}
                  onPress={() => setLocal((f) => ({ ...f, maxPrice: price }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.scoreText, chipText(local.maxPrice === price)]}>
                    {price === null ? t('filter.any') : `≤ ${price}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.min_margin', 'Min gross margin*')}
            </Text>
            <View style={styles.optionRow}>
              {MARGIN_OPTIONS.map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[styles.scoreChip, chip(local.minMarginPct === p)]}
                  onPress={() => setLocal((f) => ({ ...f, minMarginPct: p }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.scoreText, chipText(local.minMarginPct === p)]}>
                    {p === 0 ? t('filter.any') : `${p}%+`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.sectionNote, { color: colors.mutedForeground }]}>
              {t(
                'real_data.margin_note',
                '* Gross margin is computed from fetched listing and supplier prices in the same currency, before fees and shipping. Listings without both prices are excluded by this filter.',
              )}
            </Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border, paddingBottom: bottomInset + 16 }]}>
          <TouchableOpacity
            style={[styles.applyBtn, { backgroundColor: colors.primary }]}
            onPress={apply}
            activeOpacity={0.85}
          >
            <Text style={[styles.applyText, { color: colors.primaryForeground }]}>{t('filter.apply')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  handleArea: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 36, height: 4, borderRadius: 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  resetText: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  content: { padding: 20, gap: 24, paddingBottom: 8 },
  section: { gap: 12 },
  sectionTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  sectionNote: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 17 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  optionChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  optionText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  scoreChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 55,
  },
  scoreText: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  footer: { paddingHorizontal: 20, paddingTop: 16, borderTopWidth: 1 },
  applyBtn: { borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
});
