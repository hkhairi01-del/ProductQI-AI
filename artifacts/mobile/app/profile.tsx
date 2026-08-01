import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { UsageMeter } from '@/components/UsageMeter';

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { savedProducts, trackedCompetitorIds } = useApp();
  const { subscription, isPro, usage } = useSubscription();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm('Are you sure you want to sign out?')) {
        doSignOut();
      }
      return;
    }
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: doSignOut },
    ]);
  };

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.back();
    } finally {
      setSigningOut(false);
    }
  };

  const topInset = Platform.OS === 'web' ? 16 : insets.top;

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8, paddingBottom: insets.bottom + 40 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Feather name="arrow-left" size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Profile</Text>
        <View style={{ width: 36 }} />
      </View>

      {user ? (
        <>
          {/* Avatar + Name */}
          <View style={styles.avatarSection}>
            <View style={[styles.avatar, { backgroundColor: `${colors.primary}22`, borderColor: colors.primary }]}>
              <Text style={[styles.avatarInitial, { color: colors.primary }]}>
                {(user.name || user.email).charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.displayName, { color: colors.foreground }]}>
              {user.name || 'No name set'}
            </Text>
            <Text style={[styles.email, { color: colors.mutedForeground }]}>{user.email}</Text>
            {!user.emailVerified && (
              <View style={[styles.unverifiedBadge, { backgroundColor: `${colors.warning}22`, borderColor: `${colors.warning}44` }]}>
                <Feather name="alert-triangle" size={12} color={colors.warning} />
                <Text style={[styles.unverifiedText, { color: colors.warning }]}>Email not verified</Text>
              </View>
            )}
          </View>

          {/* Stats */}
          <View style={[styles.statsRow, { borderColor: colors.border }]}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{savedProducts.length}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Saved Products</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{trackedCompetitorIds.size}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Tracked Stores</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>
                {user.provider === 'local' ? 'Email' : user.provider.charAt(0).toUpperCase() + user.provider.slice(1)}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Sign-in Method</Text>
            </View>
          </View>

          {/* Subscription section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>SUBSCRIPTION</Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {/* Plan badge row */}
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                <View style={[styles.rowIcon, { backgroundColor: isPro ? `${colors.warning}22` : colors.secondary }]}>
                  <Feather name={isPro ? 'zap' : 'user'} size={15} color={isPro ? colors.warning : colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>Current Plan</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.rowValue, { color: colors.foreground }]}>
                      {isPro ? 'Pro' : 'Free'}
                    </Text>
                    {isPro && subscription?.currentPeriodEnd && (
                      <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>
                        · Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                      </Text>
                    )}
                  </View>
                </View>
                {!isPro && (
                  <TouchableOpacity
                    style={[styles.upgradePill, { backgroundColor: colors.primary }]}
                    onPress={() => router.push('/upgrade')}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.upgradePillText, { color: colors.primaryForeground }]}>Upgrade</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Usage meter */}
              <View style={[styles.usageRow, { borderBottomColor: 'transparent' }]}>
                <UsageMeter compact={false} />
              </View>
            </View>
          </View>

          {/* Account section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>ACCOUNT</Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={15} color={colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>Name</Text>
                  <Text style={[styles.rowValue, { color: colors.foreground }]}>
                    {user.name || 'Not set'}
                  </Text>
                </View>
              </View>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="mail" size={15} color={colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>Email</Text>
                  <Text style={[styles.rowValue, { color: colors.foreground }]}>{user.email}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Sign Out */}
          <TouchableOpacity
            style={[styles.signOutBtn, { backgroundColor: `${colors.destructive}18`, borderColor: `${colors.destructive}44` }]}
            onPress={handleSignOut}
            disabled={signingOut}
            activeOpacity={0.85}
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={colors.destructive} />
            ) : (
              <>
                <Feather name="log-out" size={16} color={colors.destructive} />
                <Text style={[styles.signOutText, { color: colors.destructive }]}>Sign Out</Text>
              </>
            )}
          </TouchableOpacity>
        </>
      ) : (
        /* Not signed in state */
        <View style={styles.notSignedIn}>
          <View style={[styles.notSignedIcon, { backgroundColor: `${colors.primary}18` }]}>
            <Feather name="user" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.notSignedTitle, { color: colors.foreground }]}>No Account</Text>
          <Text style={[styles.notSignedDesc, { color: colors.mutedForeground }]}>
            Sign in to sync your saved products and tracked competitors across all your devices.
          </Text>
          <TouchableOpacity
            style={[styles.signInBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text style={[styles.signInBtnText, { color: colors.primaryForeground }]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.registerBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
            onPress={() => router.push('/(auth)/register')}
            activeOpacity={0.85}
          >
            <Text style={[styles.registerBtnText, { color: colors.foreground }]}>Create Account</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  avatarSection: { alignItems: 'center', gap: 8, marginBottom: 28 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarInitial: { fontSize: 32, fontFamily: 'Inter_700Bold' },
  displayName: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  email: { fontSize: 14, fontFamily: 'Inter_400Regular' },
  unverifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 4,
  },
  unverifiedText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  statsRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 24,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  statLabel: { fontSize: 11, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  statDivider: { width: 1, marginVertical: 4 },
  section: { gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 11, fontFamily: 'Inter_700Bold', letterSpacing: 0.8 },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  rowValue: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
  },
  signOutText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  upgradePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  upgradePillText: { fontSize: 12, fontFamily: 'Inter_700Bold' },
  usageRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  notSignedIn: { flex: 1, alignItems: 'center', paddingTop: 60, gap: 12 },
  notSignedIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  notSignedTitle: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  notSignedDesc: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  signInBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  registerBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
