import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  ActivityIndicator,
  I18nManager,
  Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import { useProductRecommendation } from '@/hooks/useProductRecommendation';
import { normalizeProduct } from '@/hooks/useProducts';
import { AIScoreBadge } from '@/components/AIScoreBadge';
import { AIDisclaimerNote } from '@/components/AIDisclaimerNote';
import { ProvenanceBanner } from '@/components/SourceStatus';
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

/**
 * Detail for a real fetched listing passed via route params.
 * Every number shown is either a fetched field (hidden when null),
 * arithmetic on fetched prices (gross margin), or the labelled
 * estimated score / AI explanation.
 */
export default function ProductDetailScreen() {
  const { data: rawData } = useLocalSearchParams<{ id: string; data: string }>();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { isProductSaved, saveProduct, unsaveProduct, setPendingAIQuery } = useApp();

  const product: Product | null = React.useMemo(() => {
    try {
      return normalizeProduct(JSON.parse(rawData ?? '{}'));
    } catch {
      return null;
    }
  }, [rawData]);

  const saved = isProductSaved(product?.id ?? '');
  const { data: recResult, isLoading: recLoading, error: recError } =
    useProductRecommendation(product ?? {});

  const topInset = Platform.OS === 'web' ? 16 : insets.top;
  const botInset = Platform.OS === 'web' ? 32 : insets.bottom;

  if (!product) {
    return (
      <View style={[styles.errorWrap, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
          {t('product.not_found', 'Product not found.')}
        </Text>
        <Text style={[styles.errorSub, { color: colors.mutedForeground }]}>
          {t(
            'product.not_found_hint',
            'Open a listing from Discover or the dashboard so its fetched data can be shown.',
          )}
        </Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backLink}>
          <Text style={[styles.backLinkText, { color: colors.primary }]}>
            {t('common.go_back', 'Go back')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSave = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (saved) {
      await unsaveProduct(product.id);
    } else {
      await saveProduct(product.id);
    }
  };

  const price = formatMoney(product.price);
  const supplierPrice = formatMoney(product.supplierPrice);
  const margin = grossMarginPct(product);
  const fetchedDate = formatFetchedAt(product.provenance.fetchedAt);
  const sourceColor = SOURCE_COLORS[product.source.toLowerCase()] ?? colors.accent;
  const imageUri = product.imageUrl?.trim() ? product.imageUrl : null;
  const sourceUrl = product.sourceUrl ?? product.provenance.sourceUrl;

  const handleAskAI = () => {
    const facts = [
      `source: ${sourceLabel(product.source)}`,
      price ? `listing price: ${price}` : null,
      supplierPrice ? `supplier price: ${supplierPrice}` : null,
      margin !== null ? `gross margin before fees/shipping: ${margin.toFixed(0)}%` : null,
      isPresentRating(product.rating) ? `rating: ${product.rating.toFixed(1)}` : null,
      isPresentNumber(product.reviewCount) ? `reviews: ${product.reviewCount}` : null,
      isPresentNumber(product.orders) ? `orders: ${product.orders}` : null,
      isPresentNumber(product.competitionCount)
        ? `competing listings: ${product.competitionCount}`
        : null,
      product.score
        ? `estimated score: ${Math.round(product.score.total)}/100 (estimate from fetched fields: ${product.provenance.fieldsUsed.join(', ') || 'not listed'})`
        : null,
      fetchedDate ? `fetched: ${fetchedDate}` : null,
    ]
      .filter(Boolean)
      .join('; ');
    setPendingAIQuery(
      `Explain this fetched ${sourceLabel(product.source)} listing "${product.title}"${product.category ? ` (${product.category})` : ''}. Fetched fields only: ${facts}. Do not invent sales, revenue or trend figures that are not listed. What should I verify before selling it?`,
    );
    router.push('/(tabs)/ai');
  };

  const fetchedStats: { icon: string; label: string; value: string }[] = [];
  if (price) {
    fetchedStats.push({
      icon: 'tag',
      label: t('real_data.listing_price', 'Listing price'),
      value: price,
    });
  }
  if (supplierPrice) {
    fetchedStats.push({
      icon: 'truck',
      label: t('real_data.supplier_price_label', 'Supplier price'),
      value: supplierPrice,
    });
  }
  if (margin !== null) {
    fetchedStats.push({
      icon: 'percent',
      label: t('real_data.gross_margin_label', 'Gross margin*'),
      value: `${margin.toFixed(0)}%`,
    });
  }
  if (isPresentRating(product.rating)) {
    fetchedStats.push({
      icon: 'star',
      label: t('real_data.rating', 'Rating'),
      value: `${product.rating.toFixed(1)} / 5`,
    });
  }
  if (isPresentNumber(product.reviewCount)) {
    fetchedStats.push({
      icon: 'message-circle',
      label: t('real_data.reviews', 'Reviews'),
      value: formatCount(product.reviewCount) ?? '',
    });
  }
  if (isPresentNumber(product.orders)) {
    fetchedStats.push({
      icon: 'shopping-cart',
      label: t('real_data.orders', 'Orders'),
      value: formatCount(product.orders) ?? '',
    });
  }
  if (isPresentNumber(product.competitionCount)) {
    fetchedStats.push({
      icon: 'users',
      label: t('real_data.competing_listings', 'Competing listings'),
      value: formatCount(product.competitionCount) ?? '',
    });
  }

  const breakdown = product.score
    ? ([
        ['demand', t('real_data.score_demand', 'Demand')],
        ['competition', t('real_data.score_competition', 'Competition')],
        ['margin', t('real_data.score_margin', 'Margin')],
        ['quality', t('real_data.score_quality', 'Quality')],
      ] as const)
        .map(([key, label]) => ({ label, value: product.score!.breakdown[key] }))
        .filter((row) => isPresentNumber(row.value))
    : [];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.headerBar,
          { paddingTop: topInset + 4, backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Feather name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
          {product.title}
        </Text>
        <TouchableOpacity
          style={[
            styles.iconBtn,
            {
              backgroundColor: saved ? `${colors.primary}22` : colors.secondary,
              borderColor: saved ? colors.primary : colors.border,
            },
          ]}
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
        <View style={styles.heroWrap}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.heroImage} resizeMode="cover" />
          ) : (
            <View
              style={[styles.heroImage, styles.heroPlaceholder, { backgroundColor: colors.secondary }]}
              accessibilityLabel={t('product.no_image', 'No product image')}
            >
              <Feather name="package" size={40} color={colors.mutedForeground} />
              <Text style={[styles.heroPlaceholderText, { color: colors.mutedForeground }]}>
                {t('product.no_image', 'No product image')}
              </Text>
            </View>
          )}
          <View style={styles.heroBadges}>
            <View style={[styles.sourceTag, { backgroundColor: sourceColor }]}>
              <Text style={styles.sourceTagText}>{sourceLabel(product.source)}</Text>
            </View>
          </View>
          {product.score ? (
            <View style={styles.heroScore}>
              <AIScoreBadge score={Math.round(product.score.total)} size="lg" />
            </View>
          ) : null}
        </View>

        <View style={styles.bannerWrap}>
          <ProvenanceBanner fetchedAt={product.provenance.fetchedAt} />
        </View>

        <View style={styles.identity}>
          <Text style={[styles.productTitle, { color: colors.foreground }]}>{product.title}</Text>
          <View style={styles.metaRow}>
            {product.category ? (
              <Text style={[styles.categoryText, { color: colors.mutedForeground }]}>
                {product.category}
              </Text>
            ) : null}
            {fetchedDate ? (
              <Text style={[styles.categoryText, { color: colors.mutedForeground }]}>
                {t('real_data.fetched_on', { date: fetchedDate, defaultValue: 'Fetched {{date}}' })}
              </Text>
            ) : null}
          </View>
          {sourceUrl ? (
            <TouchableOpacity
              style={styles.sourceLink}
              onPress={() => Linking.openURL(sourceUrl)}
              activeOpacity={0.8}
            >
              <Feather name="external-link" size={13} color={colors.primary} />
              <Text style={[styles.sourceLinkText, { color: colors.primary }]} numberOfLines={1}>
                {t('real_data.view_at_source', {
                  source: sourceLabel(product.source),
                  defaultValue: 'View listing at {{source}}',
                })}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Fetched fields */}
        <View style={styles.section}>
          <SectionTitle icon="database" title={t('real_data.fetched_fields', 'Fetched fields')} colors={colors} />
          {fetchedStats.length > 0 ? (
            <View style={styles.metricsGrid}>
              {fetchedStats.map((stat) => (
                <View
                  key={stat.label}
                  style={[styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Feather name={stat.icon as never} size={15} color={colors.primary} />
                  <Text style={[styles.metricValue, { color: colors.foreground }]}>{stat.value}</Text>
                  <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>{stat.label}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.bodyText, { color: colors.mutedForeground }]}>
              {t('real_data.no_fetched_fields', 'The source returned no price or count fields for this listing.')}
            </Text>
          )}
          {margin !== null ? (
            <Text style={[styles.noteText, { color: colors.mutedForeground }]}>
              {t(
                'real_data.margin_note_short',
                '* Gross margin is computed from the fetched listing and supplier prices, before fees and shipping.',
              )}
            </Text>
          ) : null}
        </View>

        {/* Estimated score */}
        {product.score ? (
          <View style={styles.section}>
            <SectionTitle icon="bar-chart-2" title={t('real_data.score_title', 'Estimated score')} colors={colors} />
            <AIDisclaimerNote variant="banner" kind="score" />
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.scoreHeader}>
                <Text style={[styles.scoreTotal, { color: colors.foreground }]}>
                  {Math.round(product.score.total)}
                  <Text style={[styles.scoreOutOf, { color: colors.mutedForeground }]}> / 100</Text>
                </Text>
                {formatConfidence(product.score.confidence) ? (
                  <Text style={[styles.confidence, { color: colors.mutedForeground }]}>
                    {t('real_data.confidence_label', {
                      value: formatConfidence(product.score.confidence),
                      defaultValue: 'Confidence {{value}}',
                    })}
                  </Text>
                ) : null}
              </View>
              {breakdown.map((row) => (
                <View key={row.label} style={styles.breakdownRow}>
                  <Text style={[styles.breakdownLabel, { color: colors.mutedForeground }]}>
                    {row.label}
                  </Text>
                  <View style={[styles.breakdownTrack, { backgroundColor: colors.secondary }]}>
                    <View
                      style={[
                        styles.breakdownFill,
                        {
                          backgroundColor: colors.primary,
                          width: `${Math.min(100, Math.max(0, row.value as number))}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.breakdownValue, { color: colors.foreground }]}>
                    {Math.round(row.value as number)}
                  </Text>
                </View>
              ))}
              <Text style={[styles.noteText, { color: colors.mutedForeground }]}>
                {t(
                  'real_data.score_explanation',
                  'This score is an estimate computed only from the fetched fields in provenance below. Missing fields lower confidence; it is not measured sales or revenue.',
                )}
                {product.score.formulaVersion
                  ? ` ${t('real_data.formula_version', {
                      version: product.score.formulaVersion,
                      defaultValue: 'Formula {{version}}.',
                    })}`
                  : ''}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Provenance */}
        <View style={styles.section}>
          <SectionTitle icon="link" title={t('real_data.provenance', 'Provenance')} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <DetailRow
              label={t('real_data.source', 'Source')}
              value={sourceLabel(product.provenance.source)}
              colors={colors}
            />
            {fetchedDate ? (
              <DetailRow
                label={t('real_data.fetched', 'Fetched')}
                value={fetchedDate}
                colors={colors}
              />
            ) : null}
            <DetailRow
              label={t('real_data.source_id', 'Source ID')}
              value={product.sourceId}
              colors={colors}
            />
            {product.provenance.fieldsUsed.length > 0 ? (
              <View style={styles.fieldsUsed}>
                <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>
                  {t('real_data.fields_used', 'Fields used for score')}
                </Text>
                <View style={styles.chipsRow}>
                  {product.provenance.fieldsUsed.map((field) => (
                    <View
                      key={field}
                      style={[styles.fieldChip, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                    >
                      <Text style={[styles.fieldChipText, { color: colors.mutedForeground }]}>{field}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {sourceUrl ? (
              <TouchableOpacity
                style={styles.sourceLink}
                onPress={() => Linking.openURL(sourceUrl)}
                activeOpacity={0.8}
              >
                <Feather name="external-link" size={13} color={colors.primary} />
                <Text style={[styles.sourceLinkText, { color: colors.primary }]} numberOfLines={2}>
                  {sourceUrl}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* AI explanation */}
        <View style={styles.section}>
          <SectionTitle icon="cpu" title={t('product.ai_recommendation', 'AI explanation')} colors={colors} />
          <AIDisclaimerNote variant="banner" kind="ai" />
          {recLoading ? (
            <View style={[styles.card, styles.loadingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.bodyText, { color: colors.mutedForeground }]}>
                {t('product.analyzing', 'Analyzing fetched fields...')}
              </Text>
            </View>
          ) : recError ? (
            <View style={[styles.card, { backgroundColor: `${colors.destructive}10`, borderColor: `${colors.destructive}33` }]}>
              <Text style={[styles.bodyText, { color: colors.destructive }]}>
                {t('product.error_ai_rec', 'Could not load the AI explanation.')}
              </Text>
            </View>
          ) : recResult?.status === 'unavailable' ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.bodyText, { color: colors.mutedForeground }]}>
                {recResult.message ??
                  t(
                    'product.ai_unavailable',
                    'AI explanation is unavailable right now (AI provider not configured). The fetched fields and estimated score above still apply.',
                  )}
              </Text>
            </View>
          ) : recResult?.status === 'ok' ? (
            <VerdictCard recommendation={recResult.recommendation} colors={colors} t={t} />
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.aiBtn, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}44` }]}
          onPress={handleAskAI}
          activeOpacity={0.85}
        >
          <View style={[styles.aiBtnIcon, { backgroundColor: `${colors.primary}22` }]}>
            <Feather name="cpu" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.aiBtnTitle, { color: colors.foreground }]}>
              {t('product.discuss_with_ai', 'Discuss with AI')}
            </Text>
            <Text style={[styles.aiBtnSub, { color: colors.mutedForeground }]}>
              {t(
                'product.discuss_with_ai_sub',
                'AI explanation based on the fetched fields — verify figures at the source',
              )}
            </Text>
          </View>
          <Feather name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={16} color={colors.primary} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function SectionTitle({
  icon,
  title,
  colors,
}: {
  icon: string;
  title: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={[styles.sectionIcon, { backgroundColor: `${colors.primary}18` }]}>
        <Feather name={icon as never} size={14} color={colors.primary} />
      </View>
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{title}</Text>
    </View>
  );
}

function DetailRow({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

function VerdictCard({
  recommendation,
  colors,
  t,
}: {
  recommendation: {
    verdict: 'sell' | 'watch' | 'avoid';
    confidence: number;
    reasons: string[];
    analysis: string;
    keyRisks: string[];
  };
  colors: ReturnType<typeof useColors>;
  t: (key: string, fallback: string) => string;
}) {
  const config = {
    sell: { label: t('product.verdict_sell', 'SELL'), icon: 'trending-up', color: colors.success },
    watch: { label: t('product.verdict_watch', 'WATCH'), icon: 'eye', color: colors.warning },
    avoid: { label: t('product.verdict_avoid', 'AVOID'), icon: 'x-circle', color: colors.destructive },
  }[recommendation.verdict] ?? {
    label: String(recommendation.verdict).toUpperCase(),
    icon: 'eye',
    color: colors.warning,
  };
  const confidence = formatConfidence(recommendation.confidence);

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.verdictRow}>
        <View style={styles.verdictLeft}>
          <View style={[styles.verdictIcon, { backgroundColor: `${config.color}22` }]}>
            <Feather name={config.icon as never} size={20} color={config.color} />
          </View>
          <View>
            <Text style={[styles.verdictLabel, { color: config.color }]}>{config.label}</Text>
            <Text style={[styles.verdictSub, { color: colors.mutedForeground }]}>
              {t('product.ai_verdict', 'AI explanation')}
            </Text>
          </View>
        </View>
        {confidence ? (
          <View style={styles.confidenceArea}>
            <Text style={[styles.confidenceNum, { color: config.color }]}>{confidence}</Text>
            <Text style={[styles.verdictSub, { color: colors.mutedForeground }]}>
              {t('product.ai_confidence', 'AI confidence (est.)')}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.bodyText, { color: colors.foreground }]}>{recommendation.analysis}</Text>
      {recommendation.reasons.map((reason, i) => (
        <View key={i} style={styles.reasonRow}>
          <View style={[styles.reasonDot, { backgroundColor: config.color }]} />
          <Text style={[styles.reasonText, { color: colors.foreground }]}>{reason}</Text>
        </View>
      ))}
      {recommendation.keyRisks.length > 0 ? (
        <View style={[styles.riskBox, { backgroundColor: `${colors.warning}10`, borderColor: `${colors.warning}33` }]}>
          <Text style={[styles.riskTitle, { color: colors.warning }]}>
            {t('product.key_risks', 'Key Risks')}
          </Text>
          {recommendation.keyRisks.map((risk, i) => (
            <Text key={i} style={[styles.riskText, { color: colors.mutedForeground }]}>
              • {risk}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 0 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  errorText: { fontSize: 15, fontFamily: 'Inter_500Medium' },
  errorSub: { fontSize: 13, fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: 19 },
  backLink: { paddingVertical: 8 },
  backLinkText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitle: { flex: 1, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  heroWrap: { height: 220, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  heroPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  heroPlaceholderText: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  bannerWrap: { paddingHorizontal: 16, paddingTop: 16 },
  heroBadges: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', gap: 6 },
  sourceTag: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  sourceTagText: { fontSize: 11, fontFamily: 'Inter_700Bold', color: '#FFF' },
  heroScore: { position: 'absolute', bottom: 12, right: 14 },
  identity: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4, gap: 6 },
  productTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', lineHeight: 28 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  categoryText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  sourceLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  sourceLinkText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', flexShrink: 1 },
  section: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, fontFamily: 'Inter_700Bold' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: {
    width: '47%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  metricValue: { fontSize: 19, fontFamily: 'Inter_700Bold' },
  metricLabel: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  loadingCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bodyText: { fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 21 },
  noteText: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 17 },
  scoreHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  scoreTotal: { fontSize: 30, fontFamily: 'Inter_700Bold' },
  scoreOutOf: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  confidence: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  breakdownLabel: { width: 92, fontSize: 12, fontFamily: 'Inter_500Medium' },
  breakdownTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  breakdownFill: { height: '100%', borderRadius: 4 },
  breakdownValue: { width: 32, textAlign: 'right', fontSize: 13, fontFamily: 'Inter_700Bold' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, fontFamily: 'Inter_500Medium' },
  detailValue: { fontSize: 13, fontFamily: 'Inter_600SemiBold', flexShrink: 1, textAlign: 'right' },
  fieldsUsed: { gap: 8 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fieldChip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4 },
  fieldChipText: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  verdictRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  verdictLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  verdictIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  verdictLabel: { fontSize: 22, fontFamily: 'Inter_700Bold', letterSpacing: 1 },
  verdictSub: { fontSize: 11, fontFamily: 'Inter_500Medium', marginTop: 2 },
  confidenceArea: { alignItems: 'flex-end' },
  confidenceNum: { fontSize: 24, fontFamily: 'Inter_700Bold' },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reasonDot: { width: 7, height: 7, borderRadius: 4, marginTop: 7, flexShrink: 0 },
  reasonText: { flex: 1, fontSize: 14, fontFamily: 'Inter_500Medium', lineHeight: 21 },
  riskBox: { borderRadius: 10, borderWidth: 1, padding: 12, gap: 6 },
  riskTitle: { fontSize: 12, fontFamily: 'Inter_700Bold', letterSpacing: 0.3 },
  riskText: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  aiBtnIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  aiBtnTitle: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  aiBtnSub: { fontSize: 12, fontFamily: 'Inter_400Regular', lineHeight: 18, marginTop: 2 },
});
