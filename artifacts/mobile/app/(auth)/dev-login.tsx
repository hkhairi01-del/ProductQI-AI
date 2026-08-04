/**
 * DEV-ONLY: Auto-login page for UI testing / screenshots.
 * Signs in with the QA test account and navigates to the requested path.
 * Blocked in production — redirects to /login immediately.
 *
 * Usage: navigate to /(auth)/dev-login to authenticate.
 */
import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

export default function DevAutoLogin() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState('Signing in…');

  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      router.replace('/(auth)/login');
      return;
    }

    (async () => {
      try {
        setStatus('Authenticating with QA account…');
        await signIn('qa_test_20260803@productintel.test', 'Audited999!');
        setStatus('Authenticated — redirecting…');
        router.replace('/');
      } catch (err) {
        setStatus(`Error: ${String(err)}`);
        setTimeout(() => router.replace('/(auth)/login'), 2000);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#6c47ff" />
      <Text style={styles.status}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: '#0f0f0f',
  },
  status: {
    color: '#888',
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
});
