/**
 * Map API errors to user-friendly messages.
 * Uses the server-supplied error text when available, with sensible fallbacks
 * for network timeouts and unknown failures.
 */
import type { ApiError } from './apiFetch';

export function getApiErrorMessage(error: unknown): string {
  if (!error) return 'An unexpected error occurred.';

  const err = error as ApiError;

  // Use the server-supplied message when present — it already contains
  // the specific reason (quota exceeded, missing API key, etc.)
  if (err.message && err.message !== 'Network request failed') {
    return err.message;
  }

  // Status-code fallbacks for network-layer failures
  if (err.status === 408) return 'Request timed out. Please check your connection and try again.';
  if (err.status === 503) return 'AI service is temporarily unavailable. Please try again later.';
  if (err.status === 500) return 'AI service error. Please try again.';
  if (err.status === 401 || err.status === 403) return 'Authentication error. Please sign in again.';

  return 'Could not reach the server. Please check your network connection.';
}
