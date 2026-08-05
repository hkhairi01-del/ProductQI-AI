import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';

interface Props {
  /** Render only when the API flagged the payload as sample data. */
  visible?: boolean;
}

/**
 * Prominent warning shown whenever the API served static sample data
 * (AI temporarily rate-limited or unavailable) instead of live results.
 */
export function SampleDataBanner({ visible = true }: Props) {
  const colors = useColors();
  const { t } = useTranslation();
  const WARN = '#f59e0b';

  if (!visible) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: `${WARN}14`,
          borderColor: `${WARN}55`,
        },
      ]}
      accessibilityRole="alert"
    >
      <Feather name="alert-triangle" size={14} color={WARN} />
      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: WARN }]}>
          {t('sample_data.title', 'Sample data')}
        </Text>
        <Text style={[styles.body, { color: colors.mutedForeground }]}>
          {t(
            'sample_data.body',
            'Live AI results are temporarily unavailable. The items below are illustrative examples, not real market data.',
          )}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  textWrap: { flex: 1, gap: 2 },
  title: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  body: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    lineHeight: 17,
  },
});
