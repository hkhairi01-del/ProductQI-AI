/**
 * Single source of truth for the API base URL.
 *
 * Deployment topology (Phase 1): ONE Vercel project serves the Expo web
 * static export AND the /api serverless functions on the same origin, so on
 * web every API call is relative ('' + '/api/...'). No domain env var is
 * needed — or wanted — in the web build.
 *
 * Native builds have no same-origin server, so they need an absolute base:
 *   1. EXPO_PUBLIC_API_URL   — preferred, full origin, e.g. https://app.example.com
 *   2. EXPO_PUBLIC_DOMAIN    — legacy Replit-era var, bare host, https:// assumed
 *   3. ''                    — relative (will fail on native; set one of the above)
 */
import { Platform } from 'react-native';

function stripTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  // Web is same-origin with /api — always relative, ignore any baked-in domain
  // so a stale EXPO_PUBLIC_DOMAIN can never point the web app at a dead host.
  if (Platform.OS === 'web') return '';

  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicit) return stripTrailingSlashes(explicit);

  const legacyDomain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  if (legacyDomain) {
    return /^https?:\/\//i.test(legacyDomain)
      ? stripTrailingSlashes(legacyDomain)
      : `https://${stripTrailingSlashes(legacyDomain)}`;
  }

  return '';
}

/** Build a full API URL from a path like '/api/auth/signin'. */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}
