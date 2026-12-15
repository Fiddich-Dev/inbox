// Bundles the hook and the MCP server, with the shared modules they import, into dist/. A Git marketplace install
// copies the plugin folder and runs no build, so the bundles are committed on next and main. `.mcp.json` and
// `hooks/hooks.json` at the plugin root start them.
//
//   node build.mjs           writes dist/hook.mjs and dist/server.mjs
//   node build.mjs --check   exits 1 when the files in dist/ do not match the sources
//   node build.mjs --tests   bundles tests/*.spec.ts into test-dist/ for `node --test`

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import * as esbuild from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const mode = process.argv[2] ?? ''

const common = {
  absWorkingDir: here,
  // The root tsconfig.json extends the engine types a mod session writes, which a build does not need.
  tsconfig: join(here, 'tsconfig.json'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  loader: { '.html': 'text' },
  // Some shared modules call require() for Node built-ins, which an ES module lacks.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: 'none',
  logLevel: 'warning',
  write: false,
}

const ENTRIES = { 'hook.mjs': 'src/hook-main.ts', 'server.mjs': 'src/server-main.ts' }

async function bundles() {
  const out = {}
  for (const [name, entry] of Object.entries(ENTRIES)) {
    const r = await esbuild.build({ ...common, entryPoints: [entry] })
    out[name] = r.outputFiles[0].text
  }
  return out
}

if (mode === '--tests') {
  const dist = join(here, 'test-dist')
  rmSync(dist, { recursive: true, force: true })
  const specs = readdirSync(join(here, 'tests')).filter(f => f.endsWith('.spec.ts'))
  await esbuild.build({
    ...common,
    write: true,
    entryPoints: specs.map(f => `tests/${f}`),
    outdir: dist,
    outExtension: { '.js': '.mjs' },
  })
} else {
  const dist = join(here, 'dist')
  const built = await bundles()
  if (mode === '--check') {
    const stale = Object.entries(built).filter(([name, text]) => {
      try {
        return readFileSync(join(dist, name), 'utf8') !== text
      } catch {
        return true
      }
    })
    if (stale.length > 0) {
      console.error(
        `chat/dist does not match its sources: ${stale.map(([n]) => n).join(', ')}. Run: npm --prefix chat run build`,
      )
      process.exit(1)
    }
  } else {
    mkdirSync(dist, { recursive: true })
    for (const [name, text] of Object.entries(built)) writeFileSync(join(dist, name), text)
  }
}
