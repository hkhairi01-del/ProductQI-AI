/**
 * Reload the app (native). Metro resolves reloadApp.web.ts for web bundles,
 * keeping expo-updates out of the web build. Keep the surface identical.
 */
import * as Updates from 'expo-updates';

export async function reloadApp(): Promise<void> {
  await Updates.reloadAsync();
}
