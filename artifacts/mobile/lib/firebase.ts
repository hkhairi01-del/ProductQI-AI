/**
 * Firebase initialization for ProductIntel AI.
 *
 * Config values come from EXPO_PUBLIC_FIREBASE_* environment variables.
 * Get them from Firebase Console → Project Settings → Your apps → Web app config.
 *
 * Required env vars:
 *   EXPO_PUBLIC_FIREBASE_API_KEY
 *   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN   (e.g. your-project.firebaseapp.com)
 *   EXPO_PUBLIC_FIREBASE_PROJECT_ID
 *   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
 *   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
 *   EXPO_PUBLIC_FIREBASE_APP_ID
 *
 * Note: Firebase 12 removed getReactNativePersistence. Auth state is kept in
 * memory for the session lifetime. Users will be re-authenticated automatically
 * via onAuthStateChanged when the Firebase token is restored from the device
 * keychain by the native SDK (Google/Apple). For email auth, users may need to
 * sign in again after a hard app restart.
 */

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, inMemoryPersistence, initializeAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

// Guard against module re-evaluation during hot reload
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// initializeAuth must only be called once; on re-evaluation getAuth returns the
// cached instance. Firebase 12 removed getReactNativePersistence — we use
// inMemoryPersistence which keeps auth state alive for the app session.
let auth: ReturnType<typeof getAuth>;
try {
  auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
  });
} catch {
  auth = getAuth(app);
}

export { auth };
export default app;
