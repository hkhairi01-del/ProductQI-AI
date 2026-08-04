/**
 * FirebaseAuthContext
 *
 * Wraps Firebase Authentication and exposes three sign-in methods:
 *   - Email / Password
 *   - Google (via @react-native-google-signin/google-signin)
 *   - Apple  (via expo-apple-authentication)
 *
 * This context is intentionally separate from the backend AuthContext so the
 * two systems can evolve independently. The Firebase user (firebaseUser) can be
 * used to obtain an ID token for backend verification when needed.
 *
 * Required env vars (see lib/firebase.ts for Firebase config):
 *   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID   — Web OAuth 2.0 client ID from
 *                                        Google Cloud Console (Firebase auto-creates it)
 *   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID   — iOS OAuth 2.0 client ID (optional but
 *                                        recommended for native sign-in flow)
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  OAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { auth } from '@/lib/firebase';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FirebaseAuthContextValue {
  /** The currently signed-in Firebase user, or null if not authenticated. */
  firebaseUser: User | null;
  /** True while the initial auth state is being restored from persistence. */
  isLoading: boolean;
  /** Sign in with email and password. */
  signInWithEmail: (email: string, password: string) => Promise<User>;
  /** Create a new account with email and password. */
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
  const [isLoading, setIsLoading] = useState(true);

  // Configure Google Sign-In once on mount
  useEffect(() => {
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      offlineAccess: false,
    });
  }, []);

  // Subscribe to Firebase auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setIsLoading(false);
    });
    return unsubscribe;
  }, []);

  // ── Email / Password ────────────────────────────────────────────────────────

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<User> => {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string): Promise<User> => {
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
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success' || !response.data.idToken) {
      throw new Error('Google sign-in was cancelled or did not return an ID token.');
    }
    const googleCredential = GoogleAuthProvider.credential(response.data.idToken);
    const userCredential = await signInWithCredential(auth, googleCredential);
    return userCredential.user;
  }, []);

  // ── Apple Sign-In ───────────────────────────────────────────────────────────

  const signInWithApple = useCallback(async (): Promise<User> => {
    if (Platform.OS !== 'ios') {
      throw new Error('Apple Sign-In is only available on iOS.');
    }
    // Generate a nonce to prevent replay attacks
    const rawNonce = await generateNonce();
    const hashedNonce = await hashNonce(rawNonce);

    const appleCredential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });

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
    await firebaseSignOut(auth);
    // Also sign out of Google to clear the native session
    try {
      await GoogleSignin.signOut();
    } catch {
      // Google sign-out is best-effort
    }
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
export { statusCodes as googleStatusCodes };
