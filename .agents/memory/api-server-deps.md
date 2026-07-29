---
name: API server runtime dependencies
description: bcryptjs is a runtime dep that must be declared or the esbuild build fails
---

`bcryptjs` is used in `src/routes/auth.ts` for password hashing. It is NOT in the esbuild
externals list, so esbuild tries to bundle it. If it isn't installed (i.e. not in
`artifacts/api-server/package.json` dependencies), the build exits with "Could not resolve
bcryptjs" and the server fails to start.

**Why:** esbuild resolves all non-external imports from node_modules at build time. Missing
packages are fatal build errors, not runtime errors.

**How to apply:** Any new library imported in api-server source must appear in
`artifacts/api-server/package.json` dependencies (or devDependencies for types-only packages).
TypeScript types for bcryptjs go in `@types/bcryptjs` devDependency.
