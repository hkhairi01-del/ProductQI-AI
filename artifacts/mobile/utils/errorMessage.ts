/**
 * Map API errors to user-friendly messages.
 * Uses the server-supplied error text when available, with sensible fallbacks
 * for network timeouts and unknown failures.
 *
 * The API returns HTTP 503 with error code "not_configured" when a required
 * server-side integration (database, AI key, payments, …) is not set up yet.
 * That raw code must never reach the UI — it is mapped to a plain message
 * here and in the fetch helpers that build errors from response bodies.
 */
import type { ApiError } from './apiFetch';

export const NOT_CONFIGURED_MESSAGE =
  "This feature isn't available yet. Please try again later.";

/** True when an API error body/status means "server integration not configured". */
export function isNotConfiguredError(status: number, code?: string | null): boolean {
  return code === 'not_configured' || status === 503;
}

/**
 * Build a user-facing message from an API error response body.
 * Returns null when the body carries no usable message, so callers can fall
 * back to their own default.
 */
export function messageFromErrorBody(
  status: number,
  body: Record<string, unknown>,
): string | null {
  const code = typeof body.code === 'string' ? body.code : undefined;
  const error = typeof body.error === 'string' ? body.error : undefined;
  if (isNotConfiguredError(status, code ?? error)) return NOT_CONFIGURED_MESSAGE;
  // Prefer an explicit human message; a bare snake_case error is a code, not copy.
  if (typeof body.message === 'string' && body.message) return body.message;
  if (error && !/^[a-z0-9_]+$/.test(error)) return error;
  return null;
}

export function getApiErrorMessage(error: unknown): string {
  if (!error) return 'An unexpected error occurred.';

  const err = error as ApiError;

  // 503 / not_configured first: the raw server text for these is a code
  // ("not_configured"), not something a user should ever see.
  if (isNotConfiguredError(err.status, err.code)) return NOT_CONFIGURED_MESSAGE;
  if (err.status === 408) return 'Request timed out. Please check your connection and try again.';
  if (err.status === 500) return 'AI service error. Please try again.';
  if (err.status === 401 || err.status === 403) return 'Authentication error. Please sign in again.';

  // Use the server-supplied message when present — it already contains
  // the specific reason (quota exceeded, missing API key, etc.)
  if (err.message && err.message !== 'Network request failed') {
    return err.message;
  }

  return 'Could not reach the server. Please check your network connection.';
}
