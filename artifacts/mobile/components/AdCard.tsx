import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import type { Ad } from '@/types';

const PLATFORM_CONFIG: Record<string, { color: string; icon: string }> = {
  facebook: { color: '#1877F2', icon: 'facebook' },
  tiktok: { color: '#010101', icon: 'music-note' },
  instagram: { color: '#E1306C', icon: 'instagram' },
  pinterest: { color: '#BD081C', icon: 'pinterest' },
  youtube: { color: '#FF0000', icon: 'youtube' },
};

function fmtSpend(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

interface Props {
  ad: Ad;
  onPress?: (ad: Ad) => void;
}

export function AdCard({ ad, onPress }: Props) {
  const colors = useColors();
  const platform = PLATFORM_CONFIG[ad.platform] ?? { color: colors.accent, icon: 'play-circle' };
  const imageUri = `https://picsum.photos/seed/ad-${ad.id}/600/400`;

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => onPress?.(ad)}
      activeOpacity={0.85}
    >
      {/* Thumbnail */}
      <View style={styles.thumbContainer}>
        <Image source={{ uri: imageUri }} style={styles.thumb} />
        <View style={[styles.platformTag, { backgroundColor: platform.color }]}>
          <MaterialCommunityIcons name={platform.icon as never} size={12} color="#FFF" />
          <Text style={styles.platformTagText}>{ad.platform.toUpperCase()}</Text>
        </View>
        {ad.adType === 'video' && (
          <View style={styles.playIcon}>
            <Feather name="play" size={20} color="#FFF" />
          </View>
        )}
        {ad.isStillRunning && (
          <View style={[styles.runningBadge, { backgroundColor: colors.success }]}>
            <View style={styles.runningDot} />
            <Text style={[styles.runningText, { color: colors.successForeground }]}>LIVE</Text>
          </View>
        )}
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={[styles.advertiser, { color: colors.mutedForeground }]}>
          {ad.advertiserDomain}
        </Text>
        <Text style={[styles.headline, { color: colors.foreground }]} numberOfLines={2}>
          {ad.headline}
        </Text>
        <Text style={[styles.body, { color: colors.mutedForeground }]} numberOfLines={2}>
          {ad.bodyText}
        </Text>

        {/* Metrics */}
        <View style={[styles.metrics, { borderTopColor: colors.border }]}>
          <View style={styles.metric}>
            <Feather name="dollar-sign" size={12} color={colors.mutedForeground} />
            <Text style={[styles.metricValue, { color: colors.foreground }]}>
              {fmtSpend(ad.estimatedSpend)}
            </Text>
            <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>spend</Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metric}>
            <Feather name="heart" size={12} color={colors.mutedForeground} />
            <Text style={[styles.metricValue, { color: colors.foreground }]}>
              {fmtNum(ad.likesCount)}
            </Text>
            <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>likes</Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metric}>
            <Feather name="share-2" size={12} color={colors.mutedForeground} />
            <Text style={[styles.metricValue, { color: colors.foreground }]}>
              {fmtNum(ad.sharesCount)}
            </Text>
            <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>shares</Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metric}>
            <Feather name="clock" size={12} color={colors.mutedForeground} />
            <Text style={[styles.metricValue, { color: colors.foreground }]}>
              {ad.runningDays}d
            </Text>
            <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>running</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  thumbContainer: {
    position: 'relative',
    height: 180,
  },
  thumb: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  platformTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  platformTagText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#FFF',
    letterSpacing: 0.5,
  },
  playIcon: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -18 }, { translateY: -18 }],
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runningBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  runningDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.8)',
  },
  runningText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.5,
  },
  content: {
    padding: 14,
    gap: 6,
  },
  advertiser: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    letterSpacing: 0.3,
  },
  headline: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    lineHeight: 22,
  },
  body: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 19,
  },
  metrics: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 6,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  metricLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
  },
  metricDivider: {
    width: 1,
    marginHorizontal: 4,
  },
});
