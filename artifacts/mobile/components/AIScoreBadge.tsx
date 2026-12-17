import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useColors } from '@/hooks/useColors';

interface Props {
  score: number;
  size?: 'sm' | 'md' | 'lg';
}

/** Estimated score badge — the number is modelled from fetched fields. */
export function AIScoreBadge({ score, size = 'md' }: Props) {
  const colors = useColors();

  const getColor = () => {
    if (score >= 80) return colors.scoreHigh;
    if (score >= 60) return colors.scoreMid;
    if (score >= 40) return colors.scoreLow;
    return colors.scoreNone;
  };

  const color = getColor();

  const dimensions = {
    sm: { size: 36, fontSize: 12, label: 9 },
    md: { size: 48, fontSize: 16, label: 10 },
    lg: { size: 64, fontSize: 22, label: 11 },
  }[size];

  return (
    <View
      style={[
        styles.container,
        {
          width: dimensions.size,
          height: dimensions.size,
          borderRadius: dimensions.size / 2,
          borderColor: color,
          backgroundColor: `${color}18`,
        },
      ]}
    >
      <Text style={[styles.score, { fontSize: dimensions.fontSize, color }]}>
        {score}
      </Text>
      <Text numberOfLines={1} style={[styles.label, { fontSize: dimensions.label, color: colors.mutedForeground }]}>
        est.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  score: {
    fontFamily: 'Inter_700Bold',
    lineHeight: 18,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    lineHeight: 12,
    letterSpacing: 0.5,
  },
});
