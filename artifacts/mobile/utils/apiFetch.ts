/**
 * Auth-aware fetch utility for Expo.
 * Reads the session token from AsyncStorage and injects the Authorization header
 * on every request. Throws structured errors that callers can inspect.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTH_TOKEN_KEY = 'productintel:auth_token';

export interface ApiError extends Error {
  status: number;
  upgradeRequired: boolean;
  plan?: string;
  limit?: number;
  used?: number;
  resetAt?: string;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);

  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      // Not JSON — leave parsed empty
    }

    const err = new Error(
      (parsed.error as string) ?? `API error ${res.status}`,
    ) as ApiError;
    err.status = res.status;
    err.upgradeRequired = (parsed.upgradeRequired as boolean) ?? false;
    err.plan = parsed.plan as string | undefined;
    err.limit = parsed.limit as number | undefined;
    err.used = parsed.used as number | undefined;
    err.resetAt = parsed.resetAt as string | undefined;
    throw err;
  }

  return res.json() as Promise<T>;
}

/** Convenience: apiFetch for SSE streams (does not parse JSON). */
export async function apiStream(url: string, options: RequestInit = {}): Promise<Response> {
  const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);

  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}
