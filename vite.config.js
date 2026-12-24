import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// full commit hash for the version stamp and the update check ("which build is this?")
function commitFull() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try { return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'dev' }
}
const FULL = commitFull()
const SHORT = FULL === 'dev' ? 'dev' : FULL.slice(0, 7)
const BUILT = new Date().toISOString()
const VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

// Writes /version.json into dist (served no-store, see vercel.json). The app compares it with the
// build it is running; a mismatch means an installed copy is stale.
const versionJson = () => ({
  name: 'drift-version-json',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ sha: FULL, short: SHORT, built: BUILT, version: VERSION }) + '\n' })
  },
})

// Writes /sw.js: the offline worker, with this build's own file list, so each version is kept whole.
const offlineWorker = () => ({
  name: 'drift-offline',
  generateBundle(_, bundle) {
    const files = ['/index.html', '/manifest.webmanifest', '/icon.svg', '/apple-touch-icon.png', ...Object.keys(bundle).filter((f) => /^assets\/.*\.(js|css|woff2?)$/.test(f)).map((f) => '/' + f)]
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync(new URL('./scripts/sw.template.js', import.meta.url), 'utf8').replace('__SHA__', `${SHORT}-${Date.parse(BUILT).toString(36)}`).replace('__FILES__', JSON.stringify(files)) })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionJson(), offlineWorker()],
  define: { __COMMIT__: JSON.stringify(SHORT), __COMMIT_FULL__: JSON.stringify(FULL), __BUILT__: JSON.stringify(BUILT), __VERSION__: JSON.stringify(VERSION) },
})
