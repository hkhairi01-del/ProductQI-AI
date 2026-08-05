import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppProvider } from '@/context/AppContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { FirebaseAuthProvider } from '@/context/FirebaseAuthContext';
import { SubscriptionProvider } from '@/context/SubscriptionContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { initI18n, type LanguageCode } from '@/lib/i18n';
import { setBaseUrl } from '@workspace/api-client-react';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, View } from 'react-native';
import type { ApiError } from '@/utils/apiFetch';

// Set API base URL before any requests — required for Expo (runs outside web proxy)
setBaseUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}`);

// DEV ONLY: if the URL contains ?devToken=<token>&devUser=<jsonencoded>, pre-seed
// localStorage so the AuthProvider sees a valid session on first mount.
// This is only used in development for screenshot/testing purposes.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  try {
    const params = new URLSearchParams(window.location.search);
    const devToken = params.get('devToken');
    const devUser = params.get('devUser');
    if (devToken) {
      window.localStorage.setItem('productintel:auth_token', devToken);
    }
    if (devUser) {
      window.localStorage.setItem('productintel:auth_user', decodeURIComponent(devUser));
    }
  } catch {
    // ignore
  }
}

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry auth errors — they won't succeed without re-authentication
      retry: (failureCount, error) => {
        const apiErr = error as ApiError;
        if (apiErr?.status === 401 || apiErr?.status === 403) return false;
        return failureCount < 2;
      },
      staleTime: 3 * 60 * 1000,
    },
  },
});

function RootLayoutNav() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!user && !inAuthGroup) {
      // Not authenticated — send to login
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      // Authenticated — clear any stale 401 errors and go to app
      void qc.invalidateQueries();
      router.replace('/');
    }
  }, [user, isLoading, segments, router, qc]);

  // Only block on the loading spinner when we have no cached user yet.
  // If a user was read from AsyncStorage, render the tabs optimistically while
  // the background token-validation request is still in-flight.
  // This avoids a blank spinner flash on warm loads (and makes screenshots work).
  if (isLoading && !user) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f0f0f' }}>
        <ActivityIndicator size="large" color="#6c47ff" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
      {/* Auth screens — full-screen when redirected, modal when opened on top of app */}
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen
        name="profile"
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen
        name="upgrade"
        options={{ headerShown: false, presentation: 'modal' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // Initialize i18n (resolves stored/device language + applies RTL direction)
  const [language, setLanguage] = useState<LanguageCode | null>(null);
  useEffect(() => {
    let mounted = true;
    initI18n().then((lang) => {
      if (mounted) setLanguage(lang);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const ready = (fontsLoaded || fontError) && language !== null;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider>
              <LanguageProvider initialLanguage={language}>
                <FirebaseAuthProvider>
                  <AuthProvider>
                    <SubscriptionProvider>
                      <AppProvider>
                        <RootLayoutNav />
                      </AppProvider>
                    </SubscriptionProvider>
                  </AuthProvider>
                </FirebaseAuthProvider>
              </LanguageProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
