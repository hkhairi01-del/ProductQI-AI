import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  ActivityIndicator,
  LayoutChangeEvent,
  I18nManager,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { useProductRecommendation } from '@/hooks/useProductRecommendation';
import { TrendSparkline } from '@/components/TrendSparkline';
import { AIScoreBadge } from '@/components/AIScoreBadge';
import { AIDisclaimerNote } from '@/components/AIDisclaimerNote';
import type { Product } from '@/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}
function fmtNum(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

const PLATFORM_COLORS: Record<string, string> = {
  aliexpress: '#E62831', amazon: '#FF9900', shopify: '#96BF48', tiktok: '#010101',
};
const PLATFORM_LABELS: Record<string, string> = {
  aliexpress: 'AliExpress', amazon: 'Amazon', shopify: 'Shopify', tiktok: 'TikTok',
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SaturationBar({ level, score, colors }: {
  level: 'low' | 'medium' | 'high';
  score: number;
  colors: ReturnType<typeof useColors>;
}) {
  const segments = [
    { key: 'low', label: 'LOW', color: colors.success },
    { key: 'medium', label: 'MEDIUM', color: colors.warning },
    { key: 'high', label: 'HIGH', color: colors.destructive },
  ] as const;

  return (
    <View style={satStyles.wrap}>
      {segments.map((seg) => {
        const active = seg.key === level;
        return (
          <View
            key={seg.key}
            style={[
              satStyles.seg,
              {
                backgroundColor: active ? `${seg.color}22` : colors.secondary,
                borderColor: active ? seg.color : colors.border,
                borderWidth: active ? 1.5 : 1,
              },
            ]}
          >
            <View style={[satStyles.dot, { backgroundColor: active ? seg.color : colors.border }]} />
            <Text style={[satStyles.label, { color: active ? seg.color : colors.mutedForeground }]}>
              {seg.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
const satStyles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 8 },
  seg: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingVertical: 10 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontSize: 11, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
});

function VerdictSkeleton({ colors }: { colors: ReturnType<typeof useColors> }) {
  return (
    <View style={[vStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.verdictLoading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={[styles.verdictLoadingText, { color: colors.mutedForeground }]}>
          Analyzing product metrics...
        </Text>
      </View>
    </View>
  );
}

function VerdictCard({ verdict, confidence, reasons, analysis, keyRisks, colors }: {
  verdict: 'sell' | 'watch' | 'avoid';
  confidence: number;
  reasons: string[];
  analysis: string;
  keyRisks: string[];
  colors: ReturnType<typeof useColors>;
}) {
  const config = {
    sell: { label: 'SELL', icon: 'trending-up', color: colors.success, bg: `${colors.success}18`, border: `${colors.success}44` },
    watch: { label: 'WATCH', icon: 'eye', color: colors.warning, bg: `${colors.warning}18`, border: `${colors.warning}44` },
    avoid: { label: 'AVOID', icon: 'x-circle', color: colors.destructive, bg: `${colors.destructive}18`, border: `${colors.destructive}44` },
  }[verdict];

  return (
    <View style={[vStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {/* Verdict badge */}
      <View style={[vStyles.verdictRow, { backgroundColor: config.bg, borderColor: config.border, borderWidth: 1, borderRadius: 12, padding: 14 }]}>
        <View style={vStyles.verdictLeft}>
          <View style={[vStyles.verdictIcon, { backgroundColor: `${config.color}22` }]}>
            <Feather name={config.icon as never} size={22} color={config.color} />
          </View>
          <View>
            <Text style={[vStyles.verdictLabel, { color: config.color }]}>{config.label}</Text>
            <Text style={[vStyles.verdictSub, { color: colors.mutedForeground }]}>AI Verdict</Text>
          </View>
        </View>
        <View style={vStyles.confidenceArea}>
          <Text style={[vStyles.confidenceNum, { color: config.color }]}>{confidence}%</Text>
          <Text style={[vStyles.confidenceSub, { color: colors.mutedForeground }]}>confidence</Text>
        </View>
      </View>

      {/* Analysis */}
      <Text style={[vStyles.analysis, { color: colors.foreground }]}>{analysis}</Text>

      {/* Reasons */}
      <View style={vStyles.reasonsList}>
        {reasons.map((r, i) => (
          <View key={i} style={vStyles.reasonRow}>
            <View style={[vStyles.reasonDot, { backgroundColor: config.color }]} />
            <Text style={[vStyles.reasonText, { color: colors.foreground }]}>{r}</Text>
          </View>
        ))}
      </View>

      {/* Key risks */}
      {keyRisks.length > 0 && (
        <View style={[vStyles.riskBox, { backgroundColor: `${colors.warning}10`, borderColor: `${colors.warning}33` }]}>
          <View style={vStyles.riskHeader}>
            <Feather name="alert-triangle" size={13} color={colors.warning} />
            <Text style={[vStyles.riskTitle, { color: colors.warning }]}>Key Risks</Text>
          </View>
          {keyRisks.map((r, i) => (
            <Text key={i} style={[vStyles.riskText, { color: colors.mutedForeground }]}>
              • {r}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const vStyles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 16 },
  verdictRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  verdictLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  verdictIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  verdictLabel: { fontSize: 26, fontFamily: 'Inter_700Bold', letterSpacing: 1 },
  verdictSub: { fontSize: 11, fontFamily: 'Inter_500Medium', marginTop: 2 },
  confidenceArea: { alignItems: 'flex-end' },
  confidenceNum: { fontSize: 28, fontFamily: 'Inter_700Bold' },
  confidenceSub: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  analysis: { fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 22 },
  reasonsList: { gap: 10 },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reasonDot: { width: 7, height: 7, borderRadius: 4, marginTop: 7, flexShrink: 0 },
  reasonText: { flex: 1, fontSize: 14, fontFamily: 'Inter_500Medium', lineHeight: 21 },
  riskBox: { borderRadius: 10, borderWidth: 1, padding: 12, gap: 6 },
  riskHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  riskTitle: { fontSize: 12, fontFamily: 'Inter_700Bold', letterSpacing: 0.3 },
  riskText: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },
});

// ─── MetricCard ───────────────────────────────────────────────────────────────

function MetricCard({ icon, label, value, sub, accent, colors }: {
  icon: string; label: string; value: string; sub?: string; accent: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[mStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[mStyles.icon, { backgroundColor: `${accent}18` }]}>
        <Feather name={icon as never} size={16} color={accent} />
      </View>
      <Text style={[mStyles.value, { color: colors.foreground }]}>{value}</Text>
      {sub ? <Text style={[mStyles.sub, { color: accent }]}>{sub}</Text> : null}
      <Text style={[mStyles.label, { color: colors.mutedForeground }]}>{label}</Text>
    </View>
  );
}
const mStyles = StyleSheet.create({
  card: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 14, gap: 4, minWidth: 0 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  value: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  sub: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },
  label: { fontSize: 11, fontFamily: 'Inter_500Medium' },
});

// ─── Detail Screen ────────────────────────────────────────────────────────────

export default function ProductDetailScreen() {
  const { data: rawData } = useLocalSearchParams<{ id: string; data: string }>();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isProductSaved, saveProduct, unsaveProduct, setPendingAIQuery } = useApp();

  const product: Product = React.useMemo(() => {
    try { return JSON.parse(rawData ?? '{}') as Product; }
    catch { return {} as Product; }
  }, [rawData]);

  const saved = isProductSaved(product.id ?? '');
  const { data: rec, isLoading: recLoading, error: recError } = useProductRecommendation(product);
  const [sparkWidth, setSparkWidth] = useState(300);
  const onSparkLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setSparkWidth(w);
  };

  const topInset = Platform.OS === 'web' ? 16 : insets.top;
  const botInset = Platform.OS === 'web' ? 32 : insets.bottom;

  if (!product.id) {
    return (
      <View style={[styles.errorWrap, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>Product not found.</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backLink}>
          <Text style={[styles.backLinkText, { color: colors.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSave = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    saved ? unsaveProduct(product.id) : saveProduct(product.id);
  };

  const handleAskAI = () => {
    const margin = typeof product.profitMarginEst === 'number' ? product.profitMarginEst.toFixed(0) : 'N/A';
    const growth = typeof product.growthPercent === 'number' ? product.growthPercent.toFixed(0) : 'N/A';
    const score = product.aiScore ?? 'N/A';
    const query = `Analyze the dropshipping product "${product.title}" in the ${product.category ?? 'general'} niche. It has an AI score of ${score}/100, ${margin}% estimated profit margin, and ${growth}% growth. Should I sell this? What are the best marketing strategies?`;
    setPendingAIQuery(query);
    router.push('/(tabs)/ai');
  };

  const platformColor = PLATFORM_COLORS[product.platform] ?? colors.accent;
  const imageUri = `https://picsum.photos/seed/${product.id}/800/600`;

  // Use supplier midpoint for a conservative profit estimate; fall back to margin-based calculation
  const supplierMidpoint = ((product.priceMin ?? 0) + (product.priceMax ?? 0)) / 2;
  const profitPerUnit = product.price > 0 && supplierMidpoint > 0
    ? product.price - supplierMidpoint
    : product.price * ((product.profitMarginEst ?? 0) / 100);
  const marginPct = product.profitMarginEst ?? 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Floating header bar */}
      <View style={[styles.headerBar, { paddingTop: topInset + 4, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={[styles.iconBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]} onPress={() => router.back()} activeOpacity={0.8}>
          <Feather name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
          {product.title}
        </Text>
        <TouchableOpacity
          style={[styles.iconBtn, {
            backgroundColor: saved ? `${colors.primary}22` : colors.secondary,
            borderColor: saved ? colors.primary : colors.border,
          }]}
          onPress={handleSave}
          activeOpacity={0.8}
        >
          <Feather name="bookmark" size={17} color={saved ? colors.primary : colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, { paddingBottom: botInset + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero image */}
        <View style={styles.heroWrap}>
          <Image source={{ uri: imageUri }} style={styles.heroImage} resizeMode="cover" />
          {/* Overlay badges */}
          <View style={styles.heroBadges}>
            <View style={[styles.platformTag, { backgroundColor: platformColor }]}>
              <Text style={styles.platformTagText}>{PLATFORM_LABELS[product.platform] ?? product.platform}</Text>
            </View>
            {product.isHot && (
              <View style={[styles.hotTag, { backgroundColor: colors.hot }]}>
                <Feather name="zap" size={10} color="#FFF" />
                <Text style={styles.hotTagText}>HOT</Text>
              </View>
            )}
          </View>
          {/* AI Score floated over image */}
          <View style={styles.heroScore}>
            <AIScoreBadge score={product.aiScore} size="lg" />
          </View>
        </View>

        {/* Product identity */}
        <View style={styles.identity}>
          <Text style={[styles.productTitle, { color: colors.foreground }]}>{product.title}</Text>
          <View style={styles.metaRow}>
            <Text style={[styles.categoryText, { color: colors.mutedForeground }]}>{product.category}</Text>
            {product.saturationLevel === 'low' && (
              <View style={[styles.lowSatBadge, { backgroundColor: `${colors.success}22` }]}>
                <Text style={[styles.lowSatText, { color: colors.success }]}>LOW SATURATION</Text>
              </View>
            )}
          </View>
          {product.description ? (
            <Text style={[styles.description, { color: colors.mutedForeground }]} numberOfLines={3}>
              {product.description}
            </Text>
          ) : null}
        </View>

        {/* ─── AI Recommendation ─────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.primary}18` }]}>
              <Feather name="cpu" size={14} color={colors.primary} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>AI Recommendation</Text>
          </View>
          <View style={styles.disclaimerWrap}>
            <AIDisclaimerNote variant="banner" />
          </View>

          {recLoading ? (
            <VerdictSkeleton colors={colors} />
          ) : recError ? (
            <View style={[styles.recError, { backgroundColor: `${colors.destructive}10`, borderColor: `${colors.destructive}33` }]}>
              <Feather name="alert-circle" size={16} color={colors.destructive} />
              <Text style={[styles.recErrorText, { color: colors.destructive }]}>
                Could not load AI recommendation. Pull down to retry.
              </Text>
            </View>
          ) : rec ? (
            <VerdictCard {...rec} colors={colors} />
          ) : null}
        </View>

        {/* ─── Performance Metrics ───────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.accent}18` }]}>
              <Feather name="bar-chart-2" size={14} color={colors.accent} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Performance Metrics</Text>
            <View style={{ marginStart: 'auto' }}>
              <AIDisclaimerNote variant="inline" />
            </View>
          </View>
          <View style={styles.metricsGrid}>
            <MetricCard icon="shopping-cart" label="Monthly Orders" value={fmtNum(product.monthlyOrders ?? 0)} colors={colors} accent={colors.primary} />
            <MetricCard icon="dollar-sign" label="Est. Revenue / mo" value={fmt(product.revenueEstimate ?? 0)} colors={colors} accent={colors.success} />
          </View>
          <View style={[styles.metricsGrid, { marginTop: 10 }]}>
            <MetricCard icon="trending-up" label="Growth Rate" value={`+${(product.growthPercent ?? 0).toFixed(0)}%`} colors={colors} accent={colors.hot} />
            <MetricCard icon="percent" label="Profit Margin" value={`${(product.profitMarginEst ?? 0).toFixed(0)}%`} sub="estimated" colors={colors} accent={colors.accent} />
          </View>
        </View>

        {/* ─── Trend Analysis ────────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.hot}18` }]}>
              <Feather name="trending-up" size={14} color={colors.hot} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Trend Analysis</Text>
          </View>
          <View style={[styles.trendCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.trendTopRow}>
              <View>
                <Text style={[styles.trendGrowth, { color: product.trendDirection === 'up' ? colors.success : product.trendDirection === 'down' ? colors.destructive : colors.mutedForeground }]}>
                  {product.trendDirection === 'up' ? '+' : product.trendDirection === 'down' ? '−' : ''}
                  {(product.growthPercent ?? 0).toFixed(0)}% growth
                </Text>
                <Text style={[styles.trendLabel, { color: colors.mutedForeground }]}>7-day trend history</Text>
              </View>
              <View style={[styles.directionBadge, {
                backgroundColor: product.trendDirection === 'up' ? `${colors.success}22` : product.trendDirection === 'down' ? `${colors.destructive}22` : colors.secondary,
              }]}>
                <Feather
                  name={product.trendDirection === 'up' ? 'trending-up' : product.trendDirection === 'down' ? 'trending-down' : 'minus'}
                  size={14}
                  color={product.trendDirection === 'up' ? colors.success : product.trendDirection === 'down' ? colors.destructive : colors.mutedForeground}
                />
                <Text style={[styles.directionText, {
                  color: product.trendDirection === 'up' ? colors.success : product.trendDirection === 'down' ? colors.destructive : colors.mutedForeground,
                }]}>
                  {(product.trendDirection ?? 'stable').toUpperCase()}
                </Text>
              </View>
            </View>
            <View style={styles.sparklineContainer} onLayout={onSparkLayout}>
              <TrendSparkline
                data={product.trendHistory ?? [50, 55, 65, 72, 80, 90, 100]}
                width={sparkWidth}
                height={60}
                color={product.trendDirection === 'up' ? colors.success : product.trendDirection === 'down' ? colors.destructive : colors.primary}
                showFill
              />
            </View>
            <View style={styles.trendFooter}>
              <View style={styles.trendStat}>
                <Text style={[styles.trendStatVal, { color: colors.foreground }]}>{product.trendScore ?? 0}</Text>
                <Text style={[styles.trendStatLabel, { color: colors.mutedForeground }]}>Trend Score</Text>
              </View>
              <View style={[styles.trendDivider, { backgroundColor: colors.border }]} />
              <View style={styles.trendStat}>
                <Text style={[styles.trendStatVal, { color: colors.foreground }]}>{fmtNum(product.totalOrders ?? 0)}</Text>
                <Text style={[styles.trendStatLabel, { color: colors.mutedForeground }]}>Total Orders</Text>
              </View>
              <View style={[styles.trendDivider, { backgroundColor: colors.border }]} />
              <View style={styles.trendStat}>
                <Text style={[styles.trendStatVal, { color: colors.foreground }]}>{product.shippingDays ?? '—'}d</Text>
                <Text style={[styles.trendStatLabel, { color: colors.mutedForeground }]}>Avg Shipping</Text>
              </View>
            </View>
          </View>
        </View>

        {/* ─── Competition & Saturation ──────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.warning}18` }]}>
              <Feather name="users" size={14} color={colors.warning} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Competition Analysis</Text>
          </View>
          <View style={[styles.compCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <SaturationBar level={product.saturationLevel} score={product.saturationScore} colors={colors} />
            <View style={styles.compStats}>
              <View style={styles.compStat}>
                <Text style={[styles.compStatVal, { color: colors.foreground }]}>{product.competitorCount}</Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>Known competitors</Text>
              </View>
              <View style={[styles.compDivider, { backgroundColor: colors.border }]} />
              <View style={styles.compStat}>
                <Text style={[styles.compStatVal, { color: colors.foreground }]}>{product.saturationScore}/100</Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>Saturation score</Text>
              </View>
              <View style={[styles.compDivider, { backgroundColor: colors.border }]} />
              <View style={styles.compStat}>
                <Text style={[styles.compStatVal, {
                  color: (product.reviewAvg ?? 0) >= 4.5 ? colors.success : (product.reviewAvg ?? 0) >= 4.0 ? colors.warning : colors.destructive,
                }]}>
                  {(product.reviewAvg ?? 0).toFixed(1)} ★
                </Text>
                <Text style={[styles.compStatLabel, { color: colors.mutedForeground }]}>{fmtNum(product.reviewCount ?? 0)} reviews</Text>
              </View>
            </View>
          </View>
        </View>

        {/* ─── Profit Breakdown ─────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.success}18` }]}>
              <Feather name="dollar-sign" size={14} color={colors.success} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Profit Breakdown</Text>
          </View>
          <View style={[styles.profitCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ProfitRow label="Supplier cost (range)" value={`$${(product.priceMin ?? 0).toFixed(2)} – $${(product.priceMax ?? 0).toFixed(2)}`} colors={colors} />
            <View style={[styles.profitDivider, { backgroundColor: colors.border }]} />
            <ProfitRow label="Selling price" value={`$${(product.price ?? 0).toFixed(2)}`} colors={colors} />
            <View style={[styles.profitDivider, { backgroundColor: colors.border }]} />
            <ProfitRow label="Est. profit margin" value={`${marginPct.toFixed(0)}%`} accent={colors.success} colors={colors} />
            <View style={[styles.profitDivider, { backgroundColor: colors.border }]} />
            <ProfitRow label="Est. profit / unit" value={fmt(Math.max(profitPerUnit, product.price * (marginPct / 100)))} accent={colors.success} colors={colors} />
            <View style={[styles.profitHighlight, { backgroundColor: `${colors.success}10`, borderColor: `${colors.success}30` }]}>
              <Text style={[styles.profitHighlightLabel, { color: colors.mutedForeground }]}>Est. monthly profit at current orders</Text>
              <Text style={[styles.profitHighlightVal, { color: colors.success }]}>
                {fmt(product.monthlyOrders * product.price * (marginPct / 100))}
              </Text>
            </View>
          </View>
        </View>

        {/* ─── Product Details ───────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: `${colors.mutedForeground}18` }]}>
              <Feather name="package" size={14} color={colors.mutedForeground} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Supplier & Logistics</Text>
          </View>
          <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <DetailRow icon="truck" label="Supplier" value={product.supplierName} colors={colors} />
            <DetailRow icon="globe" label="Origin" value={product.countryOrigin} colors={colors} />
            <DetailRow icon="clock" label="Avg. shipping" value={`${product.shippingDays} days`} colors={colors} />
            <DetailRow icon="star" label="Rating" value={`${(product.reviewAvg ?? 0).toFixed(1)} / 5 (${fmtNum(product.reviewCount ?? 0)} reviews)`} colors={colors} isLast />
          </View>
        </View>

        {/* ─── Tags ─────────────────────────────────────────────────── */}
        {product.tags?.length > 0 && (
          <View style={styles.tagsWrap}>
            {product.tags.map((tag) => (
              <View key={tag} style={[styles.tag, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <Text style={[styles.tagText, { color: colors.mutedForeground }]}>#{tag}</Text>
              </View>
            ))}
          </View>
        )}

        {/* ─── Ask AI CTA ────────────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.aiBtn, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}44` }]}
          onPress={handleAskAI}
          activeOpacity={0.85}
        >
          <View style={[styles.aiBtnIcon, { backgroundColor: `${colors.primary}22` }]}>
            <Feather name="cpu" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.aiBtnTitle, { color: colors.foreground }]}>Discuss with ProductIntel AI</Text>
            <Text style={[styles.aiBtnSub, { color: colors.mutedForeground }]}>Get a deeper analysis, marketing strategy, and supplier tips</Text>
          </View>
          <Feather name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={16} color={colors.primary} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function ProfitRow({ label, value, accent, colors }: { label: string; value: string; accent?: string; colors: ReturnType<typeof useColors> }) {
  return (
    <View style={styles.profitRow}>
      <Text style={[styles.profitLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.profitValue, { color: accent ?? colors.foreground }]}>{value}</Text>
    </View>
  );
}

function DetailRow({ icon, label, value, colors, isLast = false }: { icon: string; label: string; value: string; colors: ReturnType<typeof useColors>; isLast?: boolean }) {
  return (
    <View style={[styles.detailRow, !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <View style={[styles.detailIcon, { backgroundColor: colors.secondary }]}>
        <Feather name={icon as never} size={14} color={colors.mutedForeground} />
      </View>
      <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 0 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorText: { fontSize: 15, fontFamily: 'Inter_500Medium' },
  backLink: { paddingVertical: 8 },
  backLinkText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  // Header
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 10, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  headerTitle: { flex: 1, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  // Hero
  heroWrap: { height: 220, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  heroBadges: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 },
  platformTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  platformTagText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#FFF' },
  hotTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7 },
  hotTagText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#FFF' },
  heroScore: { position: 'absolute', bottom: 12, right: 14 },
  // Identity
  identity: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 6 },
  productTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', lineHeight: 28 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  categoryText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  lowSatBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 5 },
  lowSatText: { fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 0.5 },
  description: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 20 },
  // Sections
  section: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  disclaimerWrap: { marginBottom: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  // Verdict loading
  verdictLoading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  verdictLoadingText: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  // Recommendation error
  recError: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, padding: 14 },
  recErrorText: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium' },
  // Metrics
  metricsGrid: { flexDirection: 'row', gap: 10 },
  // Trend
  trendCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  trendTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  trendGrowth: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  trendLabel: { fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2 },
  directionBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  directionText: { fontSize: 11, fontFamily: 'Inter_700Bold' },
  sparklineContainer: { height: 60, overflow: 'hidden' },
  trendFooter: { flexDirection: 'row', paddingTop: 8 },
  trendStat: { flex: 1, alignItems: 'center', gap: 3 },
  trendStatVal: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  trendStatLabel: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  trendDivider: { width: 1, marginHorizontal: 4 },
  // Competition
  compCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  compStats: { flexDirection: 'row', paddingTop: 4 },
  compStat: { flex: 1, alignItems: 'center', gap: 3 },
  compStatVal: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  compStatLabel: { fontSize: 11, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  compDivider: { width: 1, marginHorizontal: 4 },
  // Profit
  profitCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  profitRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13 },
  profitLabel: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  profitValue: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  profitDivider: { height: 1 },
  profitHighlight: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 14 },
  profitHighlightLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', flex: 1 },
  profitHighlightVal: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  // Details
  detailCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  detailIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  detailLabel: { width: 90, fontSize: 12, fontFamily: 'Inter_500Medium' },
  detailValue: { flex: 1, fontSize: 13, fontFamily: 'Inter_600SemiBold', textAlign: I18nManager.isRTL ? 'left' : 'right' },
  // Tags
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  tag: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  tagText: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  // AI CTA
  aiBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 20, borderRadius: 16, borderWidth: 1, padding: 16 },
  aiBtnIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  aiBtnTitle: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  aiBtnSub: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 18, marginTop: 2 },
});
