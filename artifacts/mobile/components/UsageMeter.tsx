import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useSubscription } from '@/context/SubscriptionContext';

interface UsageMeterProps {
  compact?: boolean;
}

export function UsageMeter({ compact = false }: UsageMeterProps) {
  const colors = useColors();
  const { t } = useTranslation();
  const { isPro, usage } = useSubscription();

  if (isPro) {
    return (
      <View
        style={[
          styles.container,
          compact && styles.compact,
          { backgroundColor: `${colors.primary}12`, borderColor: `${colors.primary}28` },
        ]}
      >
        <Feather name="zap" size={12} color={colors.primary} />
        <Text style={[styles.proText, { color: colors.primary }]}>
          {t('usage_meter.unlimited_pro')}
        </Text>
      </View>
    );
  }

  const used = usage.today;
  const limit = usage.limit ?? 10;
  const remaining = Math.max(0, limit - used);
  const pct = Math.min(used / limit, 1);

  const isNearLimit = remaining <= 2 && remaining > 0;
  const isAtLimit = remaining === 0;

  const barColor = isAtLimit
    ? colors.destructive
    : isNearLimit
      ? colors.warning
      : colors.primary;

  const textColor = isAtLimit
    ? colors.destructive
    : isNearLimit
      ? colors.warning
      : colors.mutedForeground;

  return (
    <View
      style={[
        styles.container,
        compact && styles.compact,
        { backgroundColor: colors.secondary, borderColor: colors.border },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.labelRow}>
          <Feather
            name={isAtLimit ? 'alert-circle' : 'cpu'}
            size={12}
            color={barColor}
          />
          <Text style={[styles.label, { color: textColor }]}>
            {isAtLimit
              ? t('usage_meter.limit_reached')
              : t('usage_meter.analyses_used', { used, limit })}
          </Text>
        </View>
        {!compact && (
          <Text style={[styles.remaining, { color: barColor }]}>
            {t('usage_meter.remaining', { count: remaining })}
          </Text>
        )}
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View
          style={[
            styles.fill,
            { width: `${pct * 100}%` as any, backgroundColor: barColor },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  compact: {
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  label: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    flex: 1,
  },
  remaining: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    marginStart: 8,
  },
  proText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    marginStart: 4,
  },
  track: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
});
