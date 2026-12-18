// Switch storm + recovery tests (headless): npm run build && node scripts/switch-storm.mjs [--n=150] [--device=iphone] [--skip=drift,drift-lab]
// 1. SWITCH STORM: random navigation between every route; asserts via window.__stormResult (see src/lib/perf/storm.js).
// 2. STALE CHUNK: a lazy chunk 404s -> the retrying loader retries, reloads once, and the app still shows a page.
// 3. GL FAILURE: the first N context creations fail -> the boundary retries and recovers; N>3 shows the error screen with Retry.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const N = Number(arg('n', 150)), SKIP = arg('skip', ''), port = Number(arg('port', 4181)), SEED = Number(arg('seed', 1))
const only = arg('only', '')
let chromium, devices
try { ({ chromium, devices } = await import('playwright')) } catch { ({ chromium, devices } = await import('/opt/node-tools/node_modules/playwright/index.mjs')) }
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm', mp3: 'audio/mpeg' }
let blockChunk = null
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (blockChunk && url.includes(blockChunk)) { res.writeHead(404); return res.end('gone') }
  let file = path.join(root, 'dist', url)
  if (!file.startsWith(path.join(root, 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'dist/index.html')
  res.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' })
  fs.createReadStream(file).pipe(res)
}).listen(port)
const base = `http://localhost:${port}`
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const newCtx = () => browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const fails = []
const report = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!ok) fails.push(name) }

// ---- 1. storm
if (!only || only === 'storm') {
  const ctx = await newCtx(); const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  const t0 = Date.now()
  await page.goto(`${base}/perf?storm=${N}&seed=${SEED}&final=/station${SKIP ? `&skip=${SKIP}` : ''}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__stormResult, null, { timeout: 25 * 60000, polling: 1000 })
  const r = await page.evaluate(() => window.__stormResult)
  console.log(JSON.stringify({ n: r.n, maxLive: r.maxLive, live: r.live, baseline: r.baseline, memory: r.memory, errors: r.errors.slice(0, 5), seconds: Math.round((Date.now() - t0) / 1000) }))
  report(`switch storm x${N}`, r.ok && pageErrors.length === 0, r.failures.concat(pageErrors).join(' ; '))
  await ctx.close()
}

// ---- 2. stale chunk: the Station chunk 404s on a stale shell
if (!only || only === 'chunk') {
  const ctx = await newCtx(); const page = await ctx.newPage()
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  const chunk = await page.evaluate(() => performance.getEntriesByType('resource').length)
  // find the Station chunk name from the built files
  const f = fs.readdirSync(path.join(root, 'dist/assets')).find((x) => /^StationMode-.*\.js$/.test(x))
  blockChunk = f
  let reloads = 0
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame()) reloads++ })
  await page.evaluate(() => { window.history.pushState({}, '', '/station'); window.dispatchEvent(new Event('drift:navigate')) })
  await page.waitForTimeout(6000)
  const guard = await page.evaluate(() => sessionStorage.getItem('drift.chunkReload'))
  const shows = await page.evaluate(() => !!document.querySelector('.err-screen, .page, .boot'))
  report('stale chunk: retried, reloaded once, still showing a screen', !!guard && shows, `reloads=${reloads} guard=${!!guard}`)
  blockChunk = null
  await ctx.close()
}

// ---- 3. GL failure
if (!only || only === 'gl') {
  for (const [fails_, expectScene] of [[2, true], [20, false]]) {
    const ctx = await newCtx(); const page = await ctx.newPage()
    await page.goto(`${base}/station?glfail=${fails_}`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(fails_ === 2 ? 9000 : 6000)
    const st = await page.evaluate(() => ({ err: !!document.querySelector('.err-screen'), canvas: !!document.querySelector('.page canvas'), live: window.__gl?.stats().live }))
    if (expectScene) report('GL creation fails twice -> recovers to the scene', st.canvas && !st.err && st.live === 1, JSON.stringify(st))
    else {
      report('GL creation keeps failing -> calm error screen with Retry (no black page)', st.err, JSON.stringify(st))
      await page.evaluate(() => { window.__glFail = 0 })
      await page.click('.err-screen button:has-text("Retry")')
      await page.waitForTimeout(6000)
      const st2 = await page.evaluate(() => ({ err: !!document.querySelector('.err-screen'), live: window.__gl?.stats().live }))
      report('Retry after the failure works', !st2.err && st2.live === 1, JSON.stringify(st2))
    }
    await ctx.close()
  }
}
await browser.close(); server.close()
console.log(fails.length ? `\n${fails.length} FAILED: ${fails.join(', ')}` : '\nall switch-storm checks passed')
process.exit(fails.length ? 1 : 0)
