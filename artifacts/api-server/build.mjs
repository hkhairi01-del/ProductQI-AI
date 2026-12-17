import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import esbuildPluginPino from "esbuild-plugin-pino";
import { mkdir, rm } from "node:fs/promises";

// Plugins (e.g. 'esbuild-plugin-pino') may use `require` to resolve dependencies
globalThis.require = createRequire(import.meta.url);

const artifactDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(artifactDir, "../..");

// Everything is bundled into a single file. This matters most for the
// Vercel function (repo-root api/index.mjs): Vercel's file tracing starts
// from that file, and bare imports of workspace-hoisted packages
// (express, stripe, @google/genai, pg, ...) would not reliably resolve
// from the repo root under pnpm. Only truly native / optional-native
// modules stay external — none of them are exercised at runtime:
//   - pg-native / pg-cloudflare: optional pg transports, guarded requires
//   - bufferutil / utf-8-validate: optional ws accelerators
//   - the rest: native addons that are not dependencies of this server,
//     listed so a future transitive import fails soft instead of breaking
//     the bundle with a .node load.
const external = [
  "*.node",
  "pg-native",
  "pg-cloudflare",
  "bufferutil",
  "utf-8-validate",
  "sharp",
  "better-sqlite3",
  "sqlite3",
  "canvas",
  "bcrypt",
  "argon2",
  "fsevents",
  "re2",
  "farmhash",
  "xxhash-addon",
  "cpu-features",
  "dtrace-provider",
  "isolated-vm",
  "lightningcss",
  "@parcel/watcher",
];

// Make sure packages that are cjs only (e.g. express) but are bundled
// continue to work in our esm output file.
const banner = {
  js: `import { createRequire as __bannerCrReq } from 'node:module';
import __bannerPath from 'node:path';
import __bannerUrl from 'node:url';

globalThis.require = __bannerCrReq(import.meta.url);
globalThis.__filename = __bannerUrl.fileURLToPath(import.meta.url);
globalThis.__dirname = __bannerPath.dirname(globalThis.__filename);
    `,
};

const shared = {
  platform: "node",
  target: "node20",
  bundle: true,
  format: "esm",
  logLevel: "info",
  external,
  banner,
};

async function buildAll() {
  // 1) Long-lived server bundle (local dev / non-serverless hosting).
  //    esbuild-plugin-pino emits its worker files next to dist/index.mjs so
  //    the pino-pretty dev transport works.
  const distDir = path.resolve(artifactDir, "dist");
  await rm(distDir, { recursive: true, force: true });
  await esbuild({
    ...shared,
    entryPoints: [path.resolve(artifactDir, "src/index.ts")],
    outdir: distDir,
    outExtension: { ".js": ".mjs" },
    sourcemap: "linked",
    plugins: [esbuildPluginPino({ transports: ["pino-pretty"] })],
  });

  // 2) Vercel serverless function bundle at repo-root api/index.mjs.
  //    Generated at build time (git-ignored). Deliberately NO pino plugin:
  //    it would emit extra worker .mjs files into api/, which Vercel would
  //    deploy as additional functions. The serverless logger uses plain
  //    JSON (no transport), so no worker files are needed at runtime.
  const apiDir = path.resolve(repoRoot, "api");
  await mkdir(apiDir, { recursive: true });
  await esbuild({
    ...shared,
    entryPoints: [path.resolve(artifactDir, "src/serverless.ts")],
    outfile: path.resolve(apiDir, "index.mjs"),
    sourcemap: false,
  });
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
