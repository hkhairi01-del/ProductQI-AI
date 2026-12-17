import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';

interface Props {
  /** 'banner' = bordered box; 'inline' = compact single-line note.
   *  'score' labels the modelled score; 'ai' labels AI-written text. */
  variant?: 'banner' | 'inline';
  kind?: 'score' | 'ai';
}

/**
 * Labelling for the two modelled things in the app:
 * - score: an estimate computed from fetched fields;
 * - ai: AI-written explanation text (not a data source).
 * Fetched listing fields themselves need no disclaimer — they carry
 * source + fetched-date provenance instead.
 */
export function AIDisclaimerNote({ variant = 'inline', kind = 'score' }: Props) {
  const colors = useColors();
  const { t } = useTranslation();

  const text =
    kind === 'ai'
      ? variant === 'banner'
        ? t(
            'ai_disclaimer.ai_banner',
            'AI explanation — written by AI from the fetched listing fields above. It is not a data source; verify figures at the source link.',
          )
        : t('ai_disclaimer.ai_inline', 'AI explanation · not a data source')
      : variant === 'banner'
        ? t(
            'ai_disclaimer.banner',
            'Score is an estimate computed from the fetched fields listed in provenance. It is not measured sales data.',
          )
        : t('ai_disclaimer.inline', 'Score: estimate from fetched fields');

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
        <Text style={[styles.bannerText, { color: colors.mutedForeground }]}>{text}</Text>
      </View>
    );
  }

  return (
    <View style={styles.inline}>
      <Feather name="info" size={10} color={colors.mutedForeground} />
      <Text style={[styles.inlineText, { color: colors.mutedForeground }]}>{text}</Text>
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
