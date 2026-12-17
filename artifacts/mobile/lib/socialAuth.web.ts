/**
 * Web stub for native social sign-in primitives.
 *
 * There is no working web OAuth path yet (the native Google module has no
 * web equivalent wired up, and Apple sign-in is iOS-only), so social buttons
 * are hidden on web and these functions throw if somehow called. Metro picks
 * this file over socialAuth.ts for web bundles, keeping the native-only
 * modules out of the web build entirely. Keep the exported surface identical
 * to socialAuth.ts.
 */
import type { AppleSignInResult } from './socialAuth';

export type { AppleSignInResult };

/** True when native social sign-in modules exist on this platform. */
export const isNativeSocialAuthAvailable = false;

export function configureGoogleSignIn(_webClientId?: string, _iosClientId?: string): void {
  // No native Google module on web — nothing to configure.
}

export async function googleSignInIdToken(): Promise<string> {
  throw new Error('Google sign-in is not available on web yet. Please use email and password.');
}

export async function googleSignOut(): Promise<void> {
  // No native Google session on web.
}

export async function appleSignIn(_hashedNonce: string): Promise<AppleSignInResult> {
  throw new Error('Apple Sign-In is only available on iOS.');
}

export const googleStatusCodes: Record<string, string> = {};
