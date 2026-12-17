/**
 * FirebaseAuthContext
 *
 * Wraps Firebase Authentication and exposes social sign-in methods:
 *   - Google (native only, via lib/socialAuth.ts)
 *   - Apple  (iOS only, via lib/socialAuth.ts)
 *
 * The native social modules live behind lib/socialAuth(.web).ts so they are
 * never imported into the web bundle; on web there is no OAuth path yet and
 * the social buttons are hidden (isGoogleConfigured is false, Apple is
 * iOS-only). Email/password auth is the web sign-in method.
 *
 * This context is intentionally separate from the backend AuthContext so the
 * two systems can evolve independently.
 *
 * IMPORTANT: Email/password authentication is handled entirely by AuthContext
 * (custom Express backend). Firebase is only needed for Google/Apple sign-in.
 * The app degrades gracefully when Firebase is not configured — social buttons
 * are hidden and email/password auth continues to work normally.
 *
 * Optional env vars:
 *   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID   — Web OAuth 2.0 client ID from
 *                                        Google Cloud Console (Firebase auto-creates it)
 *   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID   — iOS OAuth 2.0 client ID (optional but
 *                                        recommended for native sign-in flow)
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  GoogleAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import {
  appleSignIn,
  configureGoogleSignIn,
  googleSignInIdToken,
  googleSignOut,
  googleStatusCodes,
  isNativeSocialAuthAvailable,
} from '@/lib/socialAuth';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FirebaseAuthContextValue {
  /** The currently signed-in Firebase user, or null if not authenticated. */
  firebaseUser: User | null;
  /** True while the initial auth state is being restored from persistence. */
  isLoading: boolean;
  /** Whether Firebase is fully configured and social sign-in is available. */
  isConfigured: boolean;
  /** Whether Google Sign-In is configured (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID set). */
  isGoogleConfigured: boolean;
  /** Sign in with email and password (Firebase). */
  signInWithEmail: (email: string, password: string) => Promise<User>;
  /** Create a new account with email and password (Firebase). */
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<User>;
  /** Sign in with Google (native OAuth flow). */
  signInWithGoogle: () => Promise<User>;
  /** Sign in with Apple (iOS only). */
  signInWithApple: () => Promise<User>;
  /** Sign out of Firebase. */
  signOut: () => Promise<void>;
  /** Get the current user's Firebase ID token for backend API calls. */
  getIdToken: () => Promise<string | null>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Generate a cryptographically random nonce string (hex). */
async function generateNonce(length = 32): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(length);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** SHA-256 hash of a nonce string (required by Apple Sign-In with Firebase). */
async function hashNonce(nonce: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
}

// ─── Context ──────────────────────────────────────────────────────────────────

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(isFirebaseConfigured); // skip loading if not configured

  // Google sign-in needs the native module (never on web), a configured
  // Firebase app to exchange the token with, and a web client ID. Without
  // all three the button would be doomed, so it stays hidden.
  const isGoogleConfigured =
    isNativeSocialAuthAvailable &&
    Platform.OS !== 'web' &&
    isFirebaseConfigured &&
    !!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  // Configure Google Sign-In once on mount (only if credentials are available)
  useEffect(() => {
    if (!isGoogleConfigured) return;
    configureGoogleSignIn(
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    );
  }, [isGoogleConfigured]);

  // Subscribe to Firebase auth state changes (only if Firebase is configured)
  useEffect(() => {
    if (!auth) {
      setIsLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setIsLoading(false);
    });
    return unsubscribe;
  }, []);

  // ── Email / Password (Firebase) ─────────────────────────────────────────────
  // NOTE: The app's primary email/password auth goes through AuthContext
  // (custom Express backend). These Firebase email methods are for completeness
  // but are not wired to the login/register screens.

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<User> => {
    if (!auth) throw new Error('Firebase is not configured. Use the standard sign-in form.');
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<User> => {
      if (!auth) throw new Error('Firebase is not configured. Use the standard sign-in form.');
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(credential.user, { displayName });
      }
      return credential.user;
    },
    [],
  );

  // ── Google Sign-In ──────────────────────────────────────────────────────────

  const signInWithGoogle = useCallback(async (): Promise<User> => {
    if (!auth) {
      throw new Error(
        'Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_APP_ID to enable Google Sign-In.',
      );
    }
    if (!isGoogleConfigured) {
      throw new Error(
        'Google Sign-In is not configured. ' +
          'Enable Google in Firebase Console → Authentication → Sign-in method, ' +
          'then add the EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID environment variable.',
      );
    }
    const idToken = await googleSignInIdToken();
    const googleCredential = GoogleAuthProvider.credential(idToken);
    const userCredential = await signInWithCredential(auth, googleCredential);
    return userCredential.user;
  }, [isGoogleConfigured]);

  // ── Apple Sign-In ───────────────────────────────────────────────────────────

  const signInWithApple = useCallback(async (): Promise<User> => {
    if (Platform.OS !== 'ios') {
      throw new Error('Apple Sign-In is only available on iOS.');
    }
    if (!auth) {
      throw new Error(
        'Firebase is not configured. Add EXPO_PUBLIC_FIREBASE_APP_ID to enable Apple Sign-In.',
      );
    }
    // Generate a nonce to prevent replay attacks
    const rawNonce = await generateNonce();
    const hashedNonce = await hashNonce(rawNonce);

    const appleCredential = await appleSignIn(hashedNonce);

    if (!appleCredential.identityToken) {
      throw new Error('Apple Sign-In did not return an identity token.');
    }

    const provider = new OAuthProvider('apple.com');
    const firebaseCredential = provider.credential({
      idToken: appleCredential.identityToken,
      rawNonce,
    });

    const userCredential = await signInWithCredential(auth, firebaseCredential);

    // Apple only provides name on the first sign-in — persist it to Firebase profile
    if (appleCredential.fullName?.givenName) {
      const displayName = [
        appleCredential.fullName.givenName,
        appleCredential.fullName.familyName,
      ]
        .filter(Boolean)
        .join(' ');
      await updateProfile(userCredential.user, { displayName });
    }

    return userCredential.user;
  }, []);

  // ── Sign Out ────────────────────────────────────────────────────────────────

  const signOut = useCallback(async (): Promise<void> => {
    if (auth) {
      await firebaseSignOut(auth).catch(() => {});
    }
    // Also sign out of Google to clear the native session (no-op on web)
    await googleSignOut();
  }, []);

  // ── ID Token ────────────────────────────────────────────────────────────────

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  return (
    <FirebaseAuthContext.Provider
      value={{
        firebaseUser,
        isLoading,
        isConfigured: isFirebaseConfigured,
        isGoogleConfigured,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signInWithApple,
        signOut,
        getIdToken,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) throw new Error('useFirebaseAuth must be used within FirebaseAuthProvider');
  return ctx;
}

// Re-export statusCodes from Google Sign-In for convenience in calling components
// (empty object on web, where the native module does not exist)
export { googleStatusCodes };
