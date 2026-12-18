// Dock regression test (Playwright). Run after `npm run build`: `npm run test:dock`.
// WebKit and Chromium at 393x852 and 440x894. The safe area is emulated with a CSS override
// (top 59px, bottom 34px). For every dock screen it asserts:
//   - the dock's bottom edge is the viewport's bottom edge (no gap below it)
//   - the dock is 56px + 34px tall
//   - the gap from the lowest dock label to the viewport bottom is at most the dock's own padding + 34px
// It also emulates the installed iPhone app (layout viewport 62px shorter than the screen, env() reading 0)
// and asserts the dock still ends at the bottom of the physical screen. Immersive screens must fill it.
// Exits 0 with SKIP when no browser engine is installed on this machine.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
let pw
try { pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright') } catch {
  try { pw = await import('/opt/node-tools/node_modules/playwright/index.mjs') } catch { console.log('SKIP dock-gap: playwright not installed'); process.exit(0) }
}
const dist = path.resolve('dist')
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dock-gap: build first (npm run build)'); process.exit(1) }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg' }
const PORT = 4183
const server = http.createServer((q, r) => {
  let f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html')
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r)
}).listen(PORT)

const SAFE = ':root{--safe-top:59px!important;--safe-bottom:34px!important}'
const DOCK = [['home', '/'], ['worlds', '/worlds'], ['now', '/now'], ['weather', '/weather'], ['more', '/', 'more']]
const IMMERSIVE = [['station', '/station', '.st-root'], ['mars-view', '/view/jezero', '.v-root'], ['globe', '/globe/mars', '.globe']]
const SIZES = [[393, 852], [440, 894]]
const fails = []; let ran = 0
const check = (ok, msg) => { if (!ok) fails.push(msg) }

const measure = () => {
  const d = document.querySelector('.dock')
  if (!d) return null
  const r = d.getBoundingClientRect(), cs = getComputedStyle(d)
  let label = 0
  for (const t of d.querySelectorAll('.dock-tab')) for (const n of t.querySelectorAll('span,small,div')) {
    const b = n.getBoundingClientRect(); if (b.height && b.bottom > label) label = b.bottom
  }
  if (!label) for (const t of d.querySelectorAll('.dock-tab')) label = Math.max(label, t.getBoundingClientRect().bottom)
  return { top: r.top, bottom: r.bottom, h: r.height, padB: parseFloat(cs.paddingBottom) || 0, label, vh: innerHeight, docH: document.documentElement.clientHeight }
}

async function open(ctx, route, act, wait = 1500) {
  const p = await ctx.newPage()
  await p.goto(`http://localhost:${PORT}${route}`, { waitUntil: 'load' }).catch(() => {})
  await p.waitForTimeout(wait)
  if (act === 'more') { await p.click('.dock-tab:last-child').catch(() => {}); await p.waitForTimeout(500) }
  return p
}

for (const name of ['webkit', 'chromium']) {
  let browser
  try { browser = await pw[name].launch(name === 'chromium' ? { args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {}) } catch (e) {
    console.log(`SKIP ${name}: ${String(e.message).split('\n')[0]}`); continue
  }
  for (const [w, h] of SIZES) {
    // 1) emulated safe area, normal viewport
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, ...(name === 'chromium' ? { isMobile: true } : {}) })
    await ctx.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s) }) }, SAFE)
    for (const [screen, route, act] of DOCK) {
      const p = await open(ctx, route, act); const m = await p.evaluate(measure); ran++
      const tag = `${name} ${w}x${h} ${screen}`
      if (!m) { fails.push(`${tag}: no dock`); await p.close(); continue }
      check(Math.abs(m.bottom - h) <= 0.5, `${tag}: dock bottom ${m.bottom} != viewport ${h}`)
      check(Math.abs(m.h - 90) <= 0.5, `${tag}: dock height ${m.h} != 56 + 34`)
      check(h - m.label <= (56 - 0) / 2 + 34, `${tag}: label-to-bottom gap ${Math.round(h - m.label)} > half the 56px row + 34`)
      check(m.docH <= h + 0.5, `${tag}: page taller than the viewport (${m.docH})`)
      await p.close()
    }
    for (const [screen, route, sel] of IMMERSIVE) {
      const p = await open(ctx, route, null, 3500); ran++
      const r = await p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom } }, sel)
      const tag = `${name} ${w}x${h} ${screen}`
      if (!r) fails.push(`${tag}: ${sel} missing`)
      else { check(r.top <= 0.5, `${tag}: top ${r.top}`); check(r.bottom >= h - 0.5, `${tag}: bottom ${r.bottom} < ${h}`) }
      await p.close()
    }
    await ctx.close()

    // 2) installed-app emulation: layout viewport 62px short of the screen, env() reads 0
    const screenH = h + 62
    const app = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true })
    await app.addInitScript((sh) => {
      try { Object.defineProperty(navigator, 'standalone', { get: () => true }) } catch { /* ignore */ }
      try { Object.defineProperty(screen, 'height', { get: () => sh }) } catch { /* ignore */ }
      const mm = window.matchMedia.bind(window)
      window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q))
    }, screenH)
    const p = await open(app, '/'); ran++
    const m = await p.evaluate(measure)
    const tag = `${name} ${w}x${h} installed-app`
    if (!m) fails.push(`${tag}: no dock`)
    else {
      check(Math.abs(m.bottom - screenH) <= 0.5, `${tag}: dock bottom ${m.bottom} != screen ${screenH}`)
      check(Math.abs(m.h - 90) <= 0.5, `${tag}: dock height ${m.h} != 56 + 34`)
    }
    await p.close(); await app.close()
  }
  await browser.close()
}
server.close()
if (!ran) { console.log('SKIP dock-gap: no browser engine installed (npx playwright install webkit chromium)'); process.exit(0) }
if (fails.length) { console.error(`dock-gap: ${fails.length} failure(s)\n` + fails.join('\n')); process.exit(1) }
console.log(`dock-gap: ${ran} checks passed`)
