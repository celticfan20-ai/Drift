import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { execSync } from 'node:child_process'

// short commit hash for the performance report ("which build was this?")
function commit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'dev' }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __COMMIT__: JSON.stringify(commit()), __BUILT__: JSON.stringify(new Date().toISOString()) },
})
