/**
 * Bundles the scheduler for the server into .output: plain JavaScript with
 * every package included, so the server needs neither node_modules nor the
 * TypeScript source. Development still runs src/ directly.
 *
 *   npm run build -w @vms/scheduler
 *
 * The two core scripts a server needs are bundled along: with a managed
 * identity, Blob storage can only be reached from the VM itself.
 */
import { rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))
const outdir = path('.output')

await rm(outdir, { recursive: true, force: true })
await build({
  entryPoints: {
    'index': path('src/index.ts'),
    'run-job': path('src/run-job.ts'),
    'blob-init': path('../../packages/core/scripts/create-containers.ts'),
    'db-seed': path('../../packages/core/scripts/seed.ts'),
  },
  outdir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  splitting: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // CommonJS packages (mysql2, @azure/*) still call require() for Node's own modules.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: 'info',
})
