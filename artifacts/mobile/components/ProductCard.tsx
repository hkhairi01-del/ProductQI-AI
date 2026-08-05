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
import { TrendSparkline } from './TrendSparkline';
import { useApp } from '@/context/AppContext';
import type { Product } from '@/types';

const PLATFORM_LABELS: Record<string, string> = {
  aliexpress: 'AliExpress',
  amazon: 'Amazon',
  shopify: 'Shopify',
  tiktok: 'TikTok',
};

const PLATFORM_COLORS: Record<string, string> = {
  aliexpress: '#E62831',
  amazon: '#FF9900',
  shopify: '#96BF48',
  tiktok: '#010101',
};

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

interface Props {
  product: Product;
  onPress?: (product: Product) => void;
  style?: object;
  variant?: 'default' | 'compact';
}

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

  const imageUri = `https://picsum.photos/seed/${product.id}/400/400`;

  if (variant === 'compact') {
    return (
      <TouchableOpacity
        style={[styles.compact, { backgroundColor: colors.card, borderColor: colors.border }, style]}
        onPress={handlePress}
        activeOpacity={0.8}
      >
        <Image source={{ uri: imageUri }} style={styles.compactImage} />
        <View style={styles.compactBody}>
          <Text style={[styles.compactTitle, { color: colors.foreground }]} numberOfLines={2}>
            {product.title}
          </Text>
          <View style={styles.compactMeta}>
            <Text style={[styles.compactPrice, { color: colors.primary }]}>
              ${(product.price ?? 0).toFixed(2)}
            </Text>
            <Text style={[styles.compactGrowth, { color: colors.success }]}>
              +{(product.growthPercent ?? 0).toFixed(0)}%
            </Text>
          </View>
        </View>
        <AIScoreBadge score={product.aiScore} size="sm" />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}
      onPress={handlePress}
      activeOpacity={0.85}
    >
      {/* Header Row */}
      <View style={styles.header}>
        <Image source={{ uri: imageUri }} style={styles.image} />

        <View style={styles.headerContent}>
          {/* Badges Row */}
          <View style={styles.badgeRow}>
            <View style={[styles.platformBadge, { backgroundColor: `${PLATFORM_COLORS[product.platform] ?? '#888'}22` }]}>
              <Text style={[styles.platformText, { color: PLATFORM_COLORS[product.platform] ?? colors.mutedForeground }]}>
                {PLATFORM_LABELS[product.platform] ?? product.platform}
              </Text>
            </View>
            {product.isHot && (
              <View style={[styles.hotBadge, { backgroundColor: `${colors.hot}22` }]}>
                <Feather name="zap" size={10} color={colors.hot} />
                <Text style={[styles.hotText, { color: colors.hot }]}>{t('product.hot')}</Text>
              </View>
            )}
            {product.saturationLevel === 'low' && (
              <View style={[styles.lowBadge, { backgroundColor: `${colors.success}22` }]}>
                <Text style={[styles.lowText, { color: colors.success }]}>LOW SAT</Text>
              </View>
            )}
          </View>

          <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={2}>
            {product.title}
          </Text>

          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.foreground }]}>
              ${(product.price ?? 0).toFixed(2)}
            </Text>
            <Text style={[styles.margin, { color: colors.success }]}>
              {(product.profitMarginEst ?? 0).toFixed(0)}% margin
            </Text>
          </View>
        </View>

        <AIScoreBadge score={product.aiScore} size="md" />
      </View>

      {/* Stats Row */}
      <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
        <View style={styles.stat}>
          <Feather name="trending-up" size={12} color={colors.success} />
          <Text style={[styles.statValue, { color: colors.success }]}>
            +{(product.growthPercent ?? 0).toFixed(0)}%
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>growth</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Feather name="shopping-cart" size={12} color={colors.mutedForeground} />
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {fmtNum(product.monthlyOrders)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>orders/mo</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Feather name="dollar-sign" size={12} color={colors.mutedForeground} />
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {fmt(product.revenueEstimate)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>revenue/mo</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Feather name="users" size={12} color={colors.mutedForeground} />
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {product.competitorCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>competitors</Text>
        </View>
      </View>

      {/* AI data disclaimer */}
      <View style={styles.disclaimer}>
        <AIDisclaimerNote variant="inline" />
      </View>

      {/* Sparkline + Actions */}
      <View style={styles.footer}>
        <View>
          <Text style={[styles.sparkLabel, { color: colors.mutedForeground }]}>7-day trend</Text>
          <TrendSparkline
            data={product.trendHistory ?? [50, 55, 60, 70, 80, 90, 100]}
            width={80}
            height={28}
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, { borderColor: saved ? colors.primary : colors.border }]}
          onPress={handleSave}
          activeOpacity={0.7}
        >
          <Feather
            name={saved ? 'bookmark' : 'bookmark'}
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
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  image: {
    width: 72,
    height: 72,
    borderRadius: 10,
  },
  headerContent: {
    flex: 1,
    gap: 5,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  platformBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  platformText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  hotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hotText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  lowBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  lowText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  title: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    lineHeight: 20,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  price: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  margin: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 0,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  statLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
  },
  statDivider: {
    width: 1,
    marginHorizontal: 4,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  disclaimer: {
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  sparkLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    marginBottom: 4,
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
  saveBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  // Compact variant
  compact: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
    marginBottom: 8,
  },
  compactImage: {
    width: 52,
    height: 52,
    borderRadius: 8,
  },
  compactBody: {
    flex: 1,
    gap: 4,
  },
  compactTitle: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    lineHeight: 18,
  },
  compactMeta: {
    flexDirection: 'row',
    gap: 8,
  },
  compactPrice: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  compactGrowth: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
});
