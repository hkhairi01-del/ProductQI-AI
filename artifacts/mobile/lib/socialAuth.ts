/**
 * Native social sign-in primitives (iOS/Android only).
 *
 * This file is the native implementation. Metro resolves socialAuth.web.ts
 * instead when bundling for web, so the native-only modules below
 * (@react-native-google-signin/google-signin, expo-apple-authentication)
 * never enter the web bundle. Keep the exported surface identical in both
 * files.
 */
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';

/** True when native social sign-in modules exist on this platform. */
export const isNativeSocialAuthAvailable = true;

export function configureGoogleSignIn(webClientId?: string, iosClientId?: string): void {
  GoogleSignin.configure({
    webClientId,
    iosClientId,
    offlineAccess: false,
  });
}

/** Run the native Google flow and return the Google ID token. Throws on cancel/failure. */
export async function googleSignInIdToken(): Promise<string> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (response.type !== 'success' || !response.data.idToken) {
    throw new Error('Google sign-in was cancelled or did not return an ID token.');
  }
  return response.data.idToken;
}

/** Best-effort native Google sign-out; never throws. */
export async function googleSignOut(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // Google sign-out is best-effort
  }
}

export interface AppleSignInResult {
  identityToken: string | null;
  fullName: { givenName?: string | null; familyName?: string | null } | null;
}

/** Run the native Apple flow (iOS only — caller must platform-check). */
export async function appleSignIn(hashedNonce: string): Promise<AppleSignInResult> {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  return {
    identityToken: credential.identityToken,
    fullName: credential.fullName
      ? { givenName: credential.fullName.givenName, familyName: credential.fullName.familyName }
      : null,
  };
}

/** Google Sign-In status codes, re-exported for callers that branch on them. */
export const googleStatusCodes: Record<string, string> = statusCodes;
