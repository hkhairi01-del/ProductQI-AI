import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useSubscription } from '@/context/SubscriptionContext';
import { useAuth } from '@/context/AuthContext';

const FREE_PLAN = [
  { label: '10 AI analyses per day', included: true },
  { label: 'Product search & discovery', included: true },
  { label: 'Trending products feed', included: true },
  { label: 'Market overview stats', included: true },
  { label: 'Daily AI Picks', included: false },
  { label: 'Ads Intelligence', included: false },
  { label: 'Competitor Analysis', included: false },
  { label: 'Unlimited AI analyses', included: false },
  { label: 'Export reports (CSV/PDF)', included: false },
];

const PRO_PLAN = [
  { label: 'Unlimited AI analyses per day', included: true },
  { label: 'Product search & discovery', included: true },
  { label: 'Trending products feed', included: true },
  { label: 'Market overview stats', included: true },
  { label: 'Daily AI Picks', included: true },
  { label: 'Ads Intelligence', included: true },
  { label: 'Competitor Analysis', included: true },
  { label: 'Export reports (CSV/PDF)', included: true },
  { label: 'Priority support', included: true },
];

export default function UpgradeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { isPro, subscription, cancelSubscription, refresh } = useSubscription();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const topInset = Platform.OS === 'web' ? 16 : insets.top;

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      // Stripe integration point — when integrated, open checkoutUrl in browser
      // For now, direct to contact email
      const email = 'support@productintel.ai';
      const subject = encodeURIComponent('ProductIntel Pro Upgrade');
      const body = encodeURIComponent(
        `Hi,\n\nI'd like to upgrade my ProductIntel account to Pro.\n\nAccount email: ${user?.email ?? 'N/A'}\n\nThanks!`,
      );
      await Linking.openURL(`mailto:${email}?subject=${subject}&body=${body}`);
    } catch {
      Alert.alert('Error', 'Could not open email. Please contact support@productintel.ai');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (!window.confirm('Cancel your Pro subscription? You will be moved to the Free plan immediately.')) return;
      doCancel();
      return;
    }
    Alert.alert(
      'Cancel Subscription',
      'Are you sure? You will be downgraded to the Free plan immediately.',
      [
        { text: 'Keep Pro', style: 'cancel' },
        { text: 'Cancel Plan', style: 'destructive', onPress: doCancel },
      ],
    );
  };

  const doCancel = async () => {
    setCanceling(true);
    try {
      await cancelSubscription();
      Alert.alert('Canceled', 'Your subscription has been canceled. You are now on the Free plan.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Cancel failed');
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
          <Feather name="arrow-left" size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Choose Your Plan</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}30` }]}>
          <Feather name="zap" size={32} color={colors.warning} />
        </View>
        <Text style={[styles.heroTitle, { color: colors.foreground }]}>ProductIntel Pro</Text>
        <Text style={[styles.heroSubtitle, { color: colors.mutedForeground }]}>
          Full access to every tool in your product research arsenal.
          Find winning products before your competitors do.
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
            <Text style={[styles.planName, { color: colors.foreground }]}>Free</Text>
            {!isPro && (
              <View style={[styles.activeBadge, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.activeBadgeText, { color: colors.primary }]}>Current</Text>
              </View>
            )}
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.priceAmount, { color: colors.foreground }]}>$0</Text>
            <Text style={[styles.pricePer, { color: colors.mutedForeground }]}>/mo</Text>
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
            <Text style={styles.proBadgeText}>PRO</Text>
          </View>

          <View style={styles.planHeader}>
            <Text style={[styles.planName, { color: colors.foreground }]}>Pro</Text>
            {isPro && (
              <View style={[styles.activeBadge, { backgroundColor: `${colors.primary}18` }]}>
                <Text style={[styles.activeBadgeText, { color: colors.primary }]}>Active</Text>
              </View>
            )}
          </View>
          <View style={styles.priceRow}>
            <Text style={[styles.priceAmount, { color: colors.foreground }]}>$29</Text>
            <Text style={[styles.pricePer, { color: colors.mutedForeground }]}>/mo</Text>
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
            <Text style={[styles.statusTitle, { color: colors.primary }]}>You're on Pro</Text>
            {subscription?.currentPeriodEnd && (
              <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
                Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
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
              {loading ? 'Opening...' : 'Upgrade to Pro — $29/mo'}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.cancelNote, { color: colors.mutedForeground }]}>
            Cancel anytime. No lock-in contracts.
          </Text>
          <Text style={[styles.stripeNote, { color: colors.mutedForeground }]}>
            Secure billing via Stripe · Coming soon — tap to contact us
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
            {canceling ? 'Canceling...' : 'Cancel Subscription'}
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
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomLeftRadius: 10,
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
