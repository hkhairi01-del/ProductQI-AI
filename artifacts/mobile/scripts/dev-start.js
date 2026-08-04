/**
 * Development start script.
 *
 * Spawns two processes in parallel and exits cleanly when either dies:
 *   1. dev-proxy.js  — reverse proxy on $PORT (Replit-facing)
 *   2. expo start    — Metro bundler on $EXPO_PORT (internal)
 *
 * Environment variables forwarded to both processes:
 *   EXPO_PUBLIC_DOMAIN     = $REPLIT_EXPO_DEV_DOMAIN  (same origin as proxy)
 *   EXPO_PACKAGER_PROXY_URL = https://$REPLIT_EXPO_DEV_DOMAIN
 *   REACT_NATIVE_PACKAGER_HOSTNAME = $REPLIT_DEV_DOMAIN
 */

'use strict';

const { spawn } = require('child_process');

const EXPO_PORT = '19000';
const PORT = process.env.PORT || '18115';

const expoDevDomain = process.env.REPLIT_EXPO_DEV_DOMAIN || process.env.REPLIT_DEV_DOMAIN || '';
const devDomain = process.env.REPLIT_DEV_DOMAIN || '';
const replId = process.env.REPL_ID || '';

const sharedEnv = {
  ...process.env,
  // Tell the Expo bundle to reach the API through the same proxy domain (same-origin)
  EXPO_PUBLIC_DOMAIN: expoDevDomain,
  EXPO_PUBLIC_REPL_ID: replId,
  EXPO_PACKAGER_PROXY_URL: expoDevDomain ? `https://${expoDevDomain}` : '',
  REACT_NATIVE_PACKAGER_HOSTNAME: devDomain,
};

// ─── 1. Proxy server ──────────────────────────────────────────────────────────
const proxy = spawn('node', ['server/dev-proxy.js'], {
  env: { ...sharedEnv, PORT, EXPO_PORT },
  stdio: 'inherit',
  cwd: process.cwd(),
});

// ─── 2. Expo Metro bundler ─────────────────────────────────────────────────────
const expo = spawn(
  'pnpm',
  ['exec', 'expo', 'start', '--localhost', '--port', EXPO_PORT],
  {
    env: { ...sharedEnv, PORT: EXPO_PORT },
    stdio: 'inherit',
    cwd: process.cwd(),
  },
);

function shutdown(code) {
  proxy.kill('SIGTERM');
  expo.kill('SIGTERM');
  process.exit(code ?? 0);
}

proxy.on('exit', (code) => {
  console.error(`[dev-start] proxy exited (${code})`);
  shutdown(code ?? 1);
});
expo.on('exit', (code) => {
  console.error(`[dev-start] expo exited (${code})`);
  shutdown(code ?? 1);
});

process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));
