import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';

interface PaywallSheetProps {
  visible: boolean;
  onDismiss: () => void;
  feature?: string;
}

export function PaywallSheet({ visible, onDismiss, feature }: PaywallSheetProps) {
  const colors = useColors();
  const router = useRouter();
  const { t } = useTranslation();

  const PRO_FEATURES = [
    { icon: 'star' as const, label: t('paywall.feature_daily_picks_detail') },
    { icon: 'play-circle' as const, label: t('paywall.feature_ads_detail') },
    { icon: 'eye' as const, label: t('paywall.feature_competitors_detail') },
    { icon: 'cpu' as const, label: t('paywall.feature_unlimited_detail') },
    { icon: 'download' as const, label: t('paywall.feature_export_detail') },
    { icon: 'zap' as const, label: t('paywall.feature_priority_detail') },
  ];

  const handleUpgrade = () => {
    onDismiss();
    router.push('/upgrade');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={styles.overlay}>
        {/* Backdrop tap to dismiss */}
        <TouchableOpacity
          style={styles.backdrop}
          onPress={onDismiss}
          activeOpacity={1}
        />

        {/* Sheet */}
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              ...(Platform.OS === 'web' ? { maxWidth: 480, alignSelf: 'center' as const, borderRadius: 16 } : {}),
            },
          ]}
        >
          {/* Handle */}
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {/* Crown icon */}
            <View style={styles.iconWrap}>
              <View style={[styles.iconCircle, { backgroundColor: `${colors.warning}1A`, borderColor: `${colors.warning}30` }]}>
                <Feather name="lock" size={30} color={colors.warning} />
              </View>
            </View>

            {/* Title */}
            <Text style={[styles.title, { color: colors.foreground }]}>
              {t('paywall.pro_title')}
            </Text>
            {feature ? (
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
                <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>{feature}</Text>
                {' '}{t('paywall.requires_subscription')}
              </Text>
            ) : (
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
                {t('paywall.unlock_full_power')}
              </Text>
            )}

            {/* Features */}
            <View style={[styles.featuresBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              {PRO_FEATURES.map((f) => (
                <View key={f.icon} style={styles.featureRow}>
                  <View style={[styles.featureIcon, { backgroundColor: `${colors.primary}18` }]}>
                    <Feather name={f.icon} size={13} color={colors.primary} />
                  </View>
                  <Text style={[styles.featureLabel, { color: colors.foreground }]}>{f.label}</Text>
                </View>
              ))}
            </View>

            {/* Price */}
            <View style={styles.priceRow}>
              <Text style={[styles.price, { color: colors.foreground }]}>{t('paywall.price')}</Text>
              <Text style={[styles.priceSuffix, { color: colors.mutedForeground }]}> {t('paywall.per_month')}</Text>
            </View>
            <Text style={[styles.priceNote, { color: colors.mutedForeground }]}>
              {t('paywall.cancel_note')}
            </Text>

            {/* CTA */}
            <TouchableOpacity
              style={[styles.upgradeBtn, { backgroundColor: colors.primary }]}
              onPress={handleUpgrade}
              activeOpacity={0.85}
            >
              <Feather name="zap" size={16} color={colors.primaryForeground} />
              <Text style={[styles.upgradeBtnText, { color: colors.primaryForeground }]}>
                {t('paywall.upgrade_simple')}
              </Text>
            </TouchableOpacity>

            {/* Dismiss */}
            <TouchableOpacity
              style={styles.dismissBtn}
              onPress={onDismiss}
              activeOpacity={0.7}
            >
              <Text style={[styles.dismissText, { color: colors.mutedForeground }]}>
                {t('paywall.dismiss')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 24,
    paddingBottom: 40,
    maxHeight: '90%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  iconWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  featuresBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 20,
    gap: 0,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
  },
  featureIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  featureLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginBottom: 4,
  },
  price: {
    fontFamily: 'Inter_700Bold',
    fontSize: 36,
  },
  priceSuffix: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
  },
  priceNote: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
  },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 14,
    marginBottom: 12,
  },
  upgradeBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  dismissBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  dismissText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
  },
});
