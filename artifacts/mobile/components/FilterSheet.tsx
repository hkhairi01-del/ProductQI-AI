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
import type { ProductFilters, FilterPlatform, FilterSaturation } from '@/types';

interface Props {
  visible: boolean;
  onClose: () => void;
  filters: ProductFilters;
  onApply: (filters: ProductFilters) => void;
}

const PLATFORM_VALUES: FilterPlatform[] = ['all', 'aliexpress', 'amazon', 'shopify', 'tiktok'];
const PLATFORM_DISPLAY: Record<FilterPlatform, string> = {
  all: '', // filled at render time
  aliexpress: 'AliExpress',
  amazon: 'Amazon',
  shopify: 'Shopify',
  tiktok: 'TikTok Shop',
};

const SATURATION_VALUES: FilterSaturation[] = ['all', 'low', 'medium', 'high'];
const AI_SCORE_OPTIONS = [0, 40, 60, 70, 80];
const MIN_PROFIT_OPTIONS = [0, 30, 50, 60, 70];

export function FilterSheet({ visible, onClose, filters, onApply }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [local, setLocal] = useState<ProductFilters>(filters);

  // Sync local state every time the sheet opens so stale selections aren't shown
  useEffect(() => {
    if (visible) {
      setLocal(filters);
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => {
    onApply(local);
    onClose();
  };

  const reset = () => {
    setLocal({
      platform: 'all',
      category: 'all',
      minAiScore: 0,
      maxPrice: 9999,
      minProfit: 0,
      saturation: 'all',
      country: 'US',
    });
  };

  const bottomInset = Platform.OS === 'web' ? 34 : insets.bottom;

  const platforms: { value: FilterPlatform; label: string }[] = [
    { value: 'all', label: t('filter.all_platforms') },
    { value: 'aliexpress', label: PLATFORM_DISPLAY.aliexpress },
    { value: 'amazon', label: PLATFORM_DISPLAY.amazon },
    { value: 'shopify', label: PLATFORM_DISPLAY.shopify },
    { value: 'tiktok', label: PLATFORM_DISPLAY.tiktok },
  ];

  const saturationOpts: { value: FilterSaturation; label: string; desc: string }[] = [
    { value: 'all', label: t('filter.any'), desc: '' },
    { value: 'low', label: t('filter.all') === 'All' ? 'Low' : t('filter.all'), desc: t('filter.few_competitors') },
    { value: 'medium', label: 'Medium', desc: t('filter.moderate_competition') },
    { value: 'high', label: 'High', desc: t('filter.saturated_market') },
  ];

  // Build saturation labels from i18n
  const satLabels: Record<FilterSaturation, string> = {
    all: t('filter.any'),
    low: 'Low',
    medium: 'Medium',
    high: 'High',
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
        {/* Handle */}
        <View style={styles.handleArea}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
        </View>

        {/* Header */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={reset} activeOpacity={0.7}>
            <Text style={[styles.resetText, { color: colors.mutedForeground }]}>{t('filter.reset')}</Text>
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.foreground }]}>{t('filter.title')}</Text>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7}>
            <Feather name="x" size={22} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Platform */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{t('filter.platform')}</Text>
            <View style={styles.optionGrid}>
              {platforms.map((p) => (
                <TouchableOpacity
                  key={p.value}
                  style={[
                    styles.optionChip,
                    {
                      backgroundColor: local.platform === p.value ? `${colors.primary}22` : colors.card,
                      borderColor: local.platform === p.value ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setLocal((f) => ({ ...f, platform: p.value }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.optionText, { color: local.platform === p.value ? colors.primary : colors.foreground }]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Min AI Score */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.minimum_ai_score')}
            </Text>
            <View style={styles.optionRow}>
              {AI_SCORE_OPTIONS.map((score) => (
                <TouchableOpacity
                  key={score}
                  style={[
                    styles.scoreChip,
                    {
                      backgroundColor: local.minAiScore === score ? colors.primary : colors.card,
                      borderColor: local.minAiScore === score ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setLocal((f) => ({ ...f, minAiScore: score }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.scoreText, { color: local.minAiScore === score ? colors.primaryForeground : colors.foreground }]}>
                    {score === 0 ? t('filter.any') : `${score}+`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Min Profit Margin */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.min_profit_margin')}
            </Text>
            <View style={styles.optionRow}>
              {MIN_PROFIT_OPTIONS.map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[
                    styles.scoreChip,
                    {
                      backgroundColor: local.minProfit === p ? colors.primary : colors.card,
                      borderColor: local.minProfit === p ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setLocal((f) => ({ ...f, minProfit: p }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.scoreText, { color: local.minProfit === p ? colors.primaryForeground : colors.foreground }]}>
                    {p === 0 ? t('filter.any') : `${p}%+`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Saturation */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              {t('filter.market_saturation')}
            </Text>
            <View style={styles.optionRow}>
              {saturationOpts.map((s) => (
                <TouchableOpacity
                  key={s.value}
                  style={[
                    styles.satChip,
                    {
                      backgroundColor: local.saturation === s.value ? `${colors.primary}22` : colors.card,
                      borderColor: local.saturation === s.value ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setLocal((f) => ({ ...f, saturation: s.value }))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.satLabel, { color: local.saturation === s.value ? colors.primary : colors.foreground }]}>
                    {s.label}
                  </Text>
                  {s.desc ? (
                    <Text style={[styles.satDesc, { color: colors.mutedForeground }]}>{s.desc}</Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>

        {/* Apply Button */}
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
  sheet: {
    flex: 1,
  },
  handleArea: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
  resetText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
  },
  content: {
    padding: 20,
    gap: 24,
    paddingBottom: 8,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  optionText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  scoreChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 55,
  },
  scoreText: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  satChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  satLabel: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  satDesc: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  applyBtn: {
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
});
