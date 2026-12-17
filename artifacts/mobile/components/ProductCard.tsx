import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { AIScoreBadge } from './AIScoreBadge';
import { AIDisclaimerNote } from './AIDisclaimerNote';
import { useApp } from '@/context/AppContext';
import {
  SOURCE_COLORS,
  formatConfidence,
  formatCount,
  formatFetchedAt,
  formatMoney,
  grossMarginPct,
  isPresentNumber,
  isPresentRating,
  sourceLabel,
} from '@/utils/productFormat';
import type { Product } from '@/types';

interface Props {
  product: Product;
  onPress?: (product: Product) => void;
  style?: object;
  variant?: 'default' | 'compact';
}

/**
 * Card for a real fetched listing. Only non-null fetched fields render —
 * a missing rating/orders/competition value is hidden, never shown as 0.
 * The score is labelled as an estimate from the fetched fields.
 */
export function ProductCard({ product, onPress, style, variant = 'default' }: Props) {
  const colors = useColors();
  const router = useRouter();
  const { t } = useTranslation();
  const { isProductSaved, saveProduct, unsaveProduct } = useApp();
  const saved = isProductSaved(product.id);

  const handleSave = async () => {
    if (Platform.OS !== 'web') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (saved) {
      await unsaveProduct(product.id);
    } else {
      await saveProduct(product.id);
    }
  };

  const handlePress = () => {
    if (onPress) {
      onPress(product);
    } else {
      router.push({
        pathname: '/product/[id]',
        params: { id: product.id, data: JSON.stringify(product) },
      });
    }
  };

  const imageUri = product.imageUrl?.trim() ? product.imageUrl : null;
  const placeholder = (placeholderStyle: object, iconSize: number) => (
    <View
      style={[
        placeholderStyle,
        styles.placeholder,
        { backgroundColor: colors.secondary, borderColor: colors.border },
      ]}
      accessibilityLabel={t('product.no_image', 'No product image')}
    >
      <Feather name="package" size={iconSize} color={colors.mutedForeground} />
    </View>
  );

  const price = formatMoney(product.price);
  const supplierPrice = formatMoney(product.supplierPrice);
  const margin = grossMarginPct(product);
  const fetchedDate = formatFetchedAt(product.provenance?.fetchedAt);
  const sourceColor = SOURCE_COLORS[product.source?.toLowerCase()] ?? colors.mutedForeground;

  const sourceBadge = (
    <View style={[styles.sourceBadge, { backgroundColor: `${sourceColor}22` }]}>
      <Text style={[styles.sourceText, { color: sourceColor }]}>
        {sourceLabel(product.source)}
      </Text>
    </View>
  );

  if (variant === 'compact') {
    return (
      <TouchableOpacity
        style={[styles.compact, { backgroundColor: colors.card, borderColor: colors.border }, style]}
        onPress={handlePress}
        activeOpacity={0.8}
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.compactImage} />
        ) : (
          placeholder(styles.compactImage, 20)
        )}
        <View style={styles.compactBody}>
          <Text style={[styles.compactTitle, { color: colors.foreground }]} numberOfLines={2}>
            {product.title}
          </Text>
          <View style={styles.compactMeta}>
            {sourceBadge}
            {price ? (
              <Text style={[styles.compactPrice, { color: colors.primary }]}>{price}</Text>
            ) : null}
          </View>
        </View>
        {product.score ? <AIScoreBadge score={Math.round(product.score.total)} size="sm" /> : null}
      </TouchableOpacity>
    );
  }

  // Stats row: only fetched, non-null values.
  const stats: { icon: string; value: string; label: string }[] = [];
  if (isPresentRating(product.rating)) {
    stats.push({
      icon: 'star',
      value: product.rating.toFixed(1),
      label: isPresentNumber(product.reviewCount)
        ? t('real_data.reviews_count', {
            count: formatCount(product.reviewCount),
            defaultValue: '{{count}} reviews',
          })
        : t('real_data.rating', 'rating'),
    });
  } else if (isPresentNumber(product.reviewCount)) {
    stats.push({
      icon: 'message-circle',
      value: formatCount(product.reviewCount) ?? '',
      label: t('real_data.reviews', 'reviews'),
    });
  }
  if (isPresentNumber(product.orders)) {
    stats.push({
      icon: 'shopping-cart',
      value: formatCount(product.orders) ?? '',
      label: t('real_data.orders', 'orders'),
    });
  }
  if (isPresentNumber(product.competitionCount)) {
    stats.push({
      icon: 'users',
      value: formatCount(product.competitionCount) ?? '',
      label: t('real_data.competing_listings', 'competing listings'),
    });
  }
  if (margin !== null) {
    stats.push({
      icon: 'percent',
      value: `${margin.toFixed(0)}%`,
      label: t('real_data.gross_margin', 'gross margin*'),
    });
  }

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}
      onPress={handlePress}
      activeOpacity={0.85}
    >
      <View style={styles.header}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.image} />
        ) : (
          placeholder(styles.image, 26)
        )}

        <View style={styles.headerContent}>
          <View style={styles.badgeRow}>
            {sourceBadge}
            {product.category ? (
              <Text style={[styles.categoryText, { color: colors.mutedForeground }]} numberOfLines={1}>
                {product.category}
              </Text>
            ) : null}
          </View>

          <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={2}>
            {product.title}
          </Text>

          <View style={styles.priceRow}>
            {price ? (
              <Text style={[styles.price, { color: colors.foreground }]}>{price}</Text>
            ) : null}
            {supplierPrice ? (
              <Text style={[styles.supplierPrice, { color: colors.mutedForeground }]}>
                {t('real_data.supplier_price', {
                  price: supplierPrice,
                  defaultValue: 'supplier {{price}}',
                })}
              </Text>
            ) : null}
          </View>
          {fetchedDate ? (
            <Text style={[styles.fetchedText, { color: colors.mutedForeground }]}>
              {t('real_data.fetched_on', {
                date: fetchedDate,
                defaultValue: 'Fetched {{date}}',
              })}
            </Text>
          ) : null}
        </View>

        {product.score ? (
          <View style={styles.scoreWrap}>
            <AIScoreBadge score={Math.round(product.score.total)} size="md" />
            {formatConfidence(product.score.confidence) ? (
              <Text style={[styles.confidenceText, { color: colors.mutedForeground }]}>
                {t('real_data.confidence', {
                  value: formatConfidence(product.score.confidence),
                  defaultValue: '{{value}} conf.',
                })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {stats.length > 0 ? (
        <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
          {stats.map((stat, i) => (
            <React.Fragment key={stat.label}>
              {i > 0 ? (
                <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
              ) : null}
              <View style={styles.stat}>
                <Feather name={stat.icon as never} size={12} color={colors.mutedForeground} />
                <Text style={[styles.statValue, { color: colors.foreground }]}>{stat.value}</Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                  {stat.label}
                </Text>
              </View>
            </React.Fragment>
          ))}
        </View>
      ) : null}

      <View style={styles.footer}>
        <AIDisclaimerNote variant="inline" kind="score" />
        <TouchableOpacity
          style={[styles.saveBtn, { borderColor: saved ? colors.primary : colors.border }]}
          onPress={handleSave}
          activeOpacity={0.7}
        >
          <Feather
            name="bookmark"
            size={14}
            color={saved ? colors.primary : colors.mutedForeground}
          />
          <Text style={[styles.saveBtnText, { color: saved ? colors.primary : colors.mutedForeground }]}>
            {saved ? t('product.saved') : t('product.save')}
          </Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 12 },
  header: { flexDirection: 'row', gap: 12, padding: 14 },
  image: { width: 72, height: 72, borderRadius: 10 },
  headerContent: { flex: 1, gap: 5 },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' },
  sourceBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4 },
  sourceText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  categoryText: { fontSize: 11, fontFamily: 'Inter_400Regular', flexShrink: 1 },
  title: { fontSize: 14, fontFamily: 'Inter_600SemiBold', lineHeight: 20 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  price: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  supplierPrice: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  fetchedText: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  scoreWrap: { alignItems: 'center', gap: 3 },
  confidenceText: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 13, fontFamily: 'Inter_700Bold' },
  statLabel: { fontSize: 10, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  statDivider: { width: 1, marginHorizontal: 4 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    gap: 8,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  saveBtnText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  compact: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
    marginBottom: 8,
  },
  compactImage: { width: 52, height: 52, borderRadius: 8 },
  placeholder: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  compactBody: { flex: 1, gap: 4 },
  compactTitle: { fontSize: 13, fontFamily: 'Inter_600SemiBold', lineHeight: 18 },
  compactMeta: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  compactPrice: { fontSize: 13, fontFamily: 'Inter_700Bold' },
});
