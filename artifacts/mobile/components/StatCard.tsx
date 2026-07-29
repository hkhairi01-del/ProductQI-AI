import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

interface Props {
  label: string;
  value: string;
  subValue?: string;
  icon: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  accent?: string;
}

export function StatCard({ label, value, subValue, icon, trend, trendValue, accent }: Props) {
  const colors = useColors();
  const accentColor = accent ?? colors.primary;

  const trendColor =
    trend === 'up' ? colors.success : trend === 'down' ? colors.destructive : colors.mutedForeground;
  const trendIcon: 'trending-up' | 'trending-down' | 'minus' =
    trend === 'up' ? 'trending-up' : trend === 'down' ? 'trending-down' : 'minus';

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.iconWrap, { backgroundColor: `${accentColor}18` }]}>
        <Feather name={icon as never} size={18} color={accentColor} />
      </View>
      <Text style={[styles.value, { color: colors.foreground }]}>{value}</Text>
      {subValue ? (
        <Text style={[styles.subValue, { color: colors.mutedForeground }]}>{subValue}</Text>
      ) : null}
      <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
      {trend && trendValue ? (
        <View style={styles.trendRow}>
          <Feather name={trendIcon} size={10} color={trendColor} />
          <Text style={[styles.trendText, { color: trendColor }]}>{trendValue}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 4,
    minWidth: 100,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  value: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    lineHeight: 28,
  },
  subValue: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
  },
  label: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
    lineHeight: 16,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  trendText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
});
