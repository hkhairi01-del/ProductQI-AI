import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';

function SkeletonItem({ width, height, borderRadius = 6, style }: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: object;
}) {
  const colors = useColors();
  const opacity = useSharedValue(0.4);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        { width, height, borderRadius, backgroundColor: colors.muted },
        animStyle,
        style,
      ]}
    />
  );
}

export function SkeletonProductCard() {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.header}>
        <SkeletonItem width={72} height={72} borderRadius={10} />
        <View style={styles.headerContent}>
          <View style={styles.badgeRow}>
            <SkeletonItem width={70} height={18} />
            <SkeletonItem width={40} height={18} />
          </View>
          <SkeletonItem width="90%" height={14} style={{ marginTop: 4 }} />
          <SkeletonItem width="60%" height={14} style={{ marginTop: 4 }} />
          <View style={styles.priceRow}>
            <SkeletonItem width={60} height={18} />
            <SkeletonItem width={80} height={14} />
          </View>
        </View>
        <SkeletonItem width={48} height={48} borderRadius={24} />
      </View>
      <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.stat}>
            <SkeletonItem width={30} height={16} />
            <SkeletonItem width={40} height={12} style={{ marginTop: 3 }} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function SkeletonStatCard() {
  const colors = useColors();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <SkeletonItem width={36} height={36} borderRadius={10} />
      <SkeletonItem width="80%" height={24} style={{ marginTop: 8 }} />
      <SkeletonItem width="60%" height={14} style={{ marginTop: 6 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  headerContent: {
    flex: 1,
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  priceRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    minWidth: 100,
  },
});
