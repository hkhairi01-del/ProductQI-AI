/**
 * Reload the app (web): a plain page reload. Exists so expo-updates stays
 * out of the web bundle. Keep the surface identical to reloadApp.ts.
 */
export async function reloadApp(): Promise<void> {
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
