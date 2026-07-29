import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/context/AppContext';
import type { Competitor } from '@/types';

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return `${n}`;
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

interface Props {
  competitor: Competitor;
  onPress?: (c: Competitor) => void;
}

export function CompetitorCard({ competitor, onPress }: Props) {
  const colors = useColors();
  const { isCompetitorTracked, trackCompetitor, untrackCompetitor } = useApp();
  const tracked = isCompetitorTracked(competitor.id);

  const handleTrack = async () => {
    if (Platform.OS !== 'web') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (tracked) {
      await untrackCompetitor(competitor.id);
    } else {
      await trackCompetitor(competitor.id);
    }
  };

  const trafficGrowthPositive = competitor.trafficGrowth30d > 0;

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => onPress?.(competitor)}
      activeOpacity={0.85}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
          <Feather name="globe" size={20} color={colors.mutedForeground} />
        </View>
        <View style={styles.headerInfo}>
          <Text style={[styles.name, { color: colors.foreground }]}>{competitor.name}</Text>
          <Text style={[styles.domain, { color: colors.mutedForeground }]}>{competitor.domain}</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.trackBtn,
            {
              backgroundColor: tracked ? `${colors.primary}22` : colors.secondary,
              borderColor: tracked ? colors.primary : colors.border,
            },
          ]}
          onPress={handleTrack}
        >
          <Feather
            name={tracked ? 'eye' : 'eye-off'}
            size={14}
            color={tracked ? colors.primary : colors.mutedForeground}
          />
        </TouchableOpacity>
      </View>

      {/* Stats Grid */}
      <View style={[styles.statsGrid, { borderTopColor: colors.border }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {fmtNum(competitor.monthlyTrafficEst)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>monthly visits</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {fmt(competitor.monthlyRevenueEst)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>revenue/mo</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <View style={styles.growthRow}>
            <Feather
              name={trafficGrowthPositive ? 'trending-up' : 'trending-down'}
              size={12}
              color={trafficGrowthPositive ? colors.success : colors.destructive}
            />
            <Text
              style={[
                styles.statValue,
                { color: trafficGrowthPositive ? colors.success : colors.destructive },
              ]}
            >
              {trafficGrowthPositive ? '+' : ''}{competitor.trafficGrowth30d.toFixed(1)}%
            </Text>
          </View>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>30d growth</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: colors.foreground }]}>
            {competitor.productCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>products</Text>
        </View>
      </View>

      {/* Tech Stack */}
      {competitor.techStack.length > 0 && (
        <View style={styles.techRow}>
          {competitor.techStack.slice(0, 4).map((app) => (
            <View key={app} style={[styles.techBadge, { backgroundColor: colors.secondary }]}>
              <Text style={[styles.techText, { color: colors.mutedForeground }]}>{app}</Text>
            </View>
          ))}
        </View>
      )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  domain: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  trackBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  statValue: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  statLabel: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    marginHorizontal: 4,
  },
  growthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  techRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  techBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  techText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
});
