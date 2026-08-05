import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Alert,
  I18nManager,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useSubscription } from '@/context/SubscriptionContext';
import { useAuth } from '@/context/AuthContext';

export default function UpgradeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { isPro, subscription, cancelSubscription, startCheckout, syncAfterCheckout } = useSubscription();
  const [loading, setLoading] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const FREE_PLAN = [
    { label: t('upgrade.free_10_analyses'), included: true },
    { label: t('upgrade.free_search'), included: true },
    { label: t('upgrade.free_trending'), included: true },
    { label: t('upgrade.free_market_stats'), included: true },
    { label: t('upgrade.pro_daily_picks'), included: false },
    { label: t('upgrade.pro_ads'), included: false },
    { label: t('upgrade.pro_competitors'), included: false },
    { label: t('upgrade.pro_unlimited'), included: false },
    { label: t('upgrade.pro_export'), included: false },
  ];

  const PRO_PLAN = [
    { label: t('upgrade.pro_unlimited'), included: true },
    { label: t('upgrade.free_search'), included: true },
    { label: t('upgrade.free_trending'), included: true },
    { label: t('upgrade.free_market_stats'), included: true },
    { label: t('upgrade.pro_daily_picks'), included: true },
    { label: t('upgrade.pro_ads'), included: true },
    { label: t('upgrade.pro_competitors'), included: true },
    { label: t('upgrade.pro_export'), included: true },
    { label: t('upgrade.pro_support'), included: true },
  ];

  const topInset = Platform.OS === 'web' ? 16 : insets.top;

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      const checkoutUrl = await startCheckout('month');
      if (Platform.OS === 'web') {
        // Open Stripe Checkout in a new tab; sync the plan when the user returns.
        window.open(checkoutUrl, '_blank');
        const onFocus = () => {
          syncAfterCheckout();
          window.removeEventListener('focus', onFocus);
        };
        window.addEventListener('focus', onFocus);
      } else {
        // Native: in-app browser session; sync once it is dismissed.
        await WebBrowser.openBrowserAsync(checkoutUrl);
        await syncAfterCheckout();
      }
    } catch (err) {
      Alert.alert(
        t('common.error'),
        err instanceof Error ? err.message : t('upgrade.checkout_failed', 'Could not start checkout. Please try again.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (!window.confirm(t('upgrade.cancel_confirm_web'))) return;
      doCancel();
      return;
    }
    Alert.alert(
      t('upgrade.cancel_confirm_title'),
      t('upgrade.cancel_confirm_message'),
      [
        { text: t('upgrade.keep_pro'), style: 'cancel' },
        { text: t('upgrade.cancel_plan'), style: 'destructive', onPress: doCancel },
      ],
    );
  };

  const doCancel = async () => {
    setCanceling(true);
    try {
      await cancelSubscription();
      Alert.alert(t('upgrade.canceled_title'), t('upgrade.canceled_message'));
    } catch (err) {
      Alert.alert(t('common.error'), err instanceof Error ? err.message : t('upgrade.cancel_failed'));
    } finally {
      setCanceling(false);
    }
  };

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8, paddingBottom: insets.bottom + 40 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Feather name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>{t('upgrade.header_title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}30` }]}>
          <Feather name="zap" size={32} color={colors.warning} />
        </View>
        <Text style={[styles.heroTitle, { color: colors.foreground }]}>{t('upgrade.hero_title')}</Text>
        <Text style={[styles.heroSubtitle, { color: colors.mutedForeground }]}>
          {t('upgrade.hero_subtitle')}
        </Text>
      </View>

      {/* Plan Cards */}
      <View style={styles.plansRow}>
        {/* Free Plan */}
        <View
          style={[
            styles.planCard,
            {
              backgroundColor: colors.card,
              borderColor: !isPro ? colors.primary : colors.border,
              borderWidth: !isPro ? 2 : 1,
              flex: 1,
            },
          ]}
        >
          <View style={styles.planHeader}>
            <Text style={[styles.planName, { color: colors.foreground }]}>{t('upgrade.plan_free')}</Text>
            {!isPro && (
              <View style={[styles.activeBadge, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.activeBadgeText, { color: colors.primary }]}>{t('upgrade.badge_current')}</Text>
              </View>
            )}
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.priceAmount, { color: colors.foreground }]}>$0</Text>
            <Text style={[styles.pricePer, { color: colors.mutedForeground }]}>{t('common.per_month')}</Text>
          </View>
          <View style={styles.featureList}>
            {FREE_PLAN.map((f) => (
              <View key={f.label} style={styles.featureItem}>
                <Feather
                  name={f.included ? 'check' : 'x'}
                  size={13}
                  color={f.included ? colors.primary : colors.border}
                />
                <Text
                  style={[
                    styles.featureText,
                    { color: f.included ? colors.foreground : colors.mutedForeground },
                  ]}
                >
                  {f.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Pro Plan */}
        <View
          style={[
            styles.planCard,
            {
              backgroundColor: colors.card,
              borderColor: isPro ? colors.primary : colors.warning,
              borderWidth: 2,
              flex: 1,
            },
          ]}
        >
          {/* Pro badge */}
          <View style={[styles.proBadgeWrap, { backgroundColor: colors.warning }]}>
            <Text style={styles.proBadgeText}>{t('common.pro').toUpperCase()}</Text>
          </View>

          <View style={styles.planHeader}>
            <Text style={[styles.planName, { color: colors.foreground }]}>{t('upgrade.plan_pro')}</Text>
            {isPro && (
              <View style={[styles.activeBadge, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.activeBadgeText, { color: colors.primary }]}>{t('upgrade.badge_active')}</Text>
              </View>
            )}
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.priceAmount, { color: colors.foreground }]}>$29</Text>
            <Text style={[styles.pricePer, { color: colors.mutedForeground }]}>{t('common.per_month')}</Text>
          </View>
          <View style={styles.featureList}>
            {PRO_PLAN.map((f) => (
              <View key={f.label} style={styles.featureItem}>
                <Feather
                  name={f.included ? 'check' : 'x'}
                  size={13}
                  color={f.included ? colors.primary : colors.border}
                />
                <Text
                  style={[
                    styles.featureText,
                    { color: f.included ? colors.foreground : colors.mutedForeground },
                  ]}
                >
                  {f.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* Subscription status */}
      {isPro && (
        <View style={[styles.statusCard, { backgroundColor: `${colors.primary}10`, borderColor: `${colors.primary}28` }]}>
          <Feather name="check-circle" size={16} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusTitle, { color: colors.primary }]}>{t('upgrade.status_on_pro')}</Text>
            {subscription?.currentPeriodEnd && (
              <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
                {t('upgrade.status_renews', { date: new Date(subscription.currentPeriodEnd).toLocaleDateString() })}
              </Text>
            )}
          </View>
        </View>
      )}

      {/* CTA */}
      {!isPro ? (
        <>
          <TouchableOpacity
            style={[styles.upgradeBtn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
            onPress={handleUpgrade}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Feather name="zap" size={18} color={colors.primaryForeground} />
            <Text style={[styles.upgradeBtnText, { color: colors.primaryForeground }]}>
              {loading ? t('upgrade.upgrade_opening') : t('upgrade.upgrade_cta')}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.cancelNote, { color: colors.mutedForeground }]}>
            {t('upgrade.cancel_note')}
          </Text>
          <Text style={[styles.stripeNote, { color: colors.mutedForeground }]}>
            {t('upgrade.stripe_note')}
          </Text>
        </>
      ) : (
        <TouchableOpacity
          style={[styles.cancelBtn, { borderColor: colors.destructive, opacity: canceling ? 0.6 : 1 }]}
          onPress={handleCancel}
          disabled={canceling}
          activeOpacity={0.8}
        >
          <Text style={[styles.cancelBtnText, { color: colors.destructive }]}>
            {canceling ? t('upgrade.canceling') : t('upgrade.cancel_subscription')}
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  hero: { alignItems: 'center', marginBottom: 28 },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 24, marginBottom: 8 },
  heroSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  plansRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  planCard: {
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  proBadgeWrap: {
    position: 'absolute',
    top: 0,
    end: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomStartRadius: 10,
  },
  proBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    color: '#0A0B0F',
    letterSpacing: 1,
  },
  planHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  planName: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  activeBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  activeBadgeText: { fontFamily: 'Inter_600SemiBold', fontSize: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 14 },
  priceAmount: { fontFamily: 'Inter_700Bold', fontSize: 26 },
  pricePer: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  featureList: { gap: 7 },
  featureItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  featureText: { fontFamily: 'Inter_400Regular', fontSize: 12, flex: 1, lineHeight: 17 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  statusTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  statusSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: 16,
    marginBottom: 10,
  },
  upgradeBtnText: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  cancelNote: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 6,
  },
  stripeNote: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 20,
  },
  cancelBtn: {
    borderWidth: 1,
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  cancelBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
});
