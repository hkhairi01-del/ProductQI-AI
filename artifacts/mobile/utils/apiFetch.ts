/**
 * Auth-aware fetch utility for Expo.
 * Reads the session token from AsyncStorage and injects the Authorization header
 * on every request. Throws structured errors that callers can inspect.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { messageFromErrorBody } from './errorMessage';

const AUTH_TOKEN_KEY = 'productintel:auth_token';

/** Default request timeout in milliseconds. */
const TIMEOUT_MS = 30_000;

export interface ApiError extends Error {
  status: number;
  /** Machine-readable error code from the API body, e.g. 'not_configured' (503). */
  code?: string;
  upgradeRequired: boolean;
  plan?: string;
  limit?: number;
  used?: number;
  resetAt?: string;
  /** Parsed JSON error body, e.g. a structured 503 carrying per-source statuses. */
  body?: Record<string, unknown>;
}

/** Parse a non-ok response into a structured ApiError. */
async function parseErrorResponse(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => '');
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON — leave parsed empty
  }
  const err = new Error(
    messageFromErrorBody(res.status, parsed) ?? `API error ${res.status}`,
  ) as ApiError;
  err.status = res.status;
  err.code =
    (parsed.code as string | undefined) ??
    (typeof parsed.error === 'string' && /^[a-z0-9_]+$/.test(parsed.error)
      ? parsed.error
      : undefined);
  err.upgradeRequired = (parsed.upgradeRequired as boolean) ?? false;
  err.plan = parsed.plan as string | undefined;
  err.limit = parsed.limit as number | undefined;
  err.used = parsed.used as number | undefined;
  err.resetAt = parsed.resetAt as string | undefined;
  err.body = parsed;
  return err;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      throw await parseErrorResponse(res);
    }

    return res.json() as Promise<T>;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out') as ApiError;
      timeoutErr.status = 408;
      timeoutErr.upgradeRequired = false;
      throw timeoutErr;
    }
    throw err;
  }
}

/** Convenience: apiFetch for SSE streams — returns the raw Response after checking for HTTP errors. */
export async function apiStream(url: string, options: RequestInit = {}): Promise<Response> {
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
    throw await parseErrorResponse(res);
  }

  return res;
}
