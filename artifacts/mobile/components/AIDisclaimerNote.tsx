import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

interface Props {
  /** 'banner' shows a bordered box (for section intros).
   *  'inline' is a compact single-line note (for footers / stat rows). */
  variant?: 'banner' | 'inline';
}

export function AIDisclaimerNote({ variant = 'inline' }: Props) {
  const colors = useColors();

  if (variant === 'banner') {
    return (
      <View
        style={[
          styles.banner,
          {
            backgroundColor: `${colors.mutedForeground}0A`,
            borderColor: `${colors.mutedForeground}22`,
          },
        ]}
      >
        <Feather name="info" size={12} color={colors.mutedForeground} />
        <Text style={[styles.bannerText, { color: colors.mutedForeground }]}>
          Metrics are AI-estimated from market signals and are not guaranteed market data. Use as a research starting point only.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.inline}>
      <Feather name="info" size={10} color={colors.mutedForeground} />
      <Text style={[styles.inlineText, { color: colors.mutedForeground }]}>
        AI-estimated · not guaranteed market data
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bannerText: {
    flex: 1,
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineText: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    letterSpacing: 0.1,
  },
});
