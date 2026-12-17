// Metro config — Expo monorepo setup.
// The app lives in artifacts/mobile inside a pnpm workspace and imports
// workspace packages (e.g. @workspace/api-client-react) from outside the
// project root, so Metro must watch the workspace root and resolve
// node_modules from both levels. Required for `expo export --platform web`
// on Vercel; harmless for native dev.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
