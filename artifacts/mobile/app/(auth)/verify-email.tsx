import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';

export default function VerifyEmailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { verifyEmail } = useAuth();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMsg('No verification token found in the link. Please check your email and try again.');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await verifyEmail(token);
        if (!cancelled) setStatus('success');
      } catch (err: unknown) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error ? err.message : 'Verification failed. The link may have expired.',
          );
        }
      }
    })();
    return () => { cancelled = true; };
  }, [token, verifyEmail]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={styles.card}>
          {status === 'loading' && (
            <>
              <View style={[styles.iconWrap, { backgroundColor: `${colors.primary}18` }]}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>Verifying your email…</Text>
              <Text style={[styles.desc, { color: colors.mutedForeground }]}>
                Just a moment while we confirm your address.
              </Text>
            </>
          )}

          {status === 'success' && (
            <>
              <View style={[styles.iconWrap, { backgroundColor: `${colors.success}18` }]}>
                <Feather name="check-circle" size={40} color={colors.success} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>Email verified!</Text>
              <Text style={[styles.desc, { color: colors.mutedForeground }]}>
                Your email address has been confirmed. You now have full access to ProductIntel AI.
              </Text>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: colors.primary }]}
                onPress={() => router.replace('/')}
                activeOpacity={0.85}
              >
                <Feather name="arrow-right" size={16} color={colors.primaryForeground} />
                <Text style={[styles.btnText, { color: colors.primaryForeground }]}>Open App</Text>
              </TouchableOpacity>
            </>
          )}

          {status === 'error' && (
            <>
              <View style={[styles.iconWrap, { backgroundColor: `${colors.destructive}18` }]}>
                <Feather name="x-circle" size={40} color={colors.destructive} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>Verification failed</Text>
              <Text style={[styles.desc, { color: colors.mutedForeground }]}>
                {errorMsg ?? 'This link may have expired or already been used.'}
              </Text>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: colors.primary }]}
                onPress={() => router.replace('/')}
                activeOpacity={0.85}
              >
                <Text style={[styles.btnText, { color: colors.primaryForeground }]}>Go to App</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryLink}
                onPress={() => router.replace('/(auth)/login')}
                activeOpacity={0.7}
              >
                <Text style={[styles.secondaryLinkText, { color: colors.mutedForeground }]}>
                  Sign in instead
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: {
    flex: 1,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { width: '100%', alignItems: 'center', gap: 16 },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: { fontSize: 24, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  desc: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 52,
    borderRadius: 14,
    marginTop: 8,
  },
  btnText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  secondaryLink: { marginTop: 4, padding: 8 },
  secondaryLinkText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
});
