// Layout audit: every screen at the iPhone viewports; fails on overlaps, cut-off controls, horizontal overflow, taps < 44 px,
// controls under the notch / home bar. Screenshots go to docs/screens/layout/<label>/.
//   npm run build && node scripts/layout-audit.mjs [--label=after] [--browser=chromium|webkit] [--shots] [--only=home,station]
// WebKit needs `npx playwright install webkit`; when it cannot be installed (blocked network) the script says so and exits 0 for that engine.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const legacy = process.argv.includes('--legacy'), distDir = arg('dist', 'dist')
const label = arg('label', 'after'), engine = arg('browser', 'chromium'), shots = process.argv.includes('--shots'), only = arg('only', '').split(',').filter(Boolean), port = Number(arg('port', 4182))
let pw
try { pw = await import('playwright') } catch { pw = await import('/opt/node-tools/node_modules/playwright/index.mjs') }
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm', mp3: 'audio/mpeg' }
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = path.join(root, distDir, url)
  if (!file.startsWith(path.join(root, distDir)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, distDir, 'index.html')
  res.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
}).listen(port)
const VIEWPORTS = [['375x667', 375, 667, 0], ['393x852', 393, 852, 59], ['440x956', 440, 956, 62], ['440x894-app', 440, 894, 62]]
const SCREENS = [
  ['home', '/'], ['home-more', '/', 'click:.dock-tab:last-child'], ['worlds', '/worlds'], ['now', '/now'], ['now-bottom', '/now', 'scroll:1'], ['weather', '/weather'], ['weather-sheet', '/weather', 'click:.wx-row'],
  ['drift', '/drift?autostart&sun=30'], ['station', '/station?at=2026-12-18T07:00:00Z'], ['station-sheet', '/station?at=2026-12-18T07:00:00Z', 'click:.psheet-handle'],
  ['globe-mars', '/globe/mars'], ['globe-jupiter', '/globe/jupiter'], ['globe-saturn', '/globe/saturn'], ['globe-moon', '/globe/moon'], ['globe-titan', '/globe/titan'],
  ['view-jezero', '/view/jezero'], ['view-gale', '/view/gale'], ['view-jupiter', '/view/jupiter'],
  ['perf', '/perf'], ['style', '/style'],
]
const launchArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox']
let browser
try { browser = await pw[engine].launch(engine === 'chromium' ? { args: launchArgs } : {}) } catch (e) {
  console.log(`SKIP ${engine}: cannot launch (${String(e.message).split('\n')[0]}). Install it with \`npx playwright install ${engine}\` where the network allows.`); server.close(); process.exit(0)
}
const fails = []
for (const [vn, w, h, top] of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: engine !== 'webkit' || true, hasTouch: true })
  for (const [name, url, act] of SCREENS) {
    if (only.length && !only.some((o) => name.includes(o))) continue
    if (name.startsWith('drift') && vn !== '393x852') continue // heavy in software GL: one viewport
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(e.message))
    try {
      await page.goto(`${base(url)}`, { waitUntil: 'domcontentloaded' })
      await page.waitForFunction((lg) => (lg || window.__domChecks) && document.querySelector(lg ? '#root > *' : '.page') && !document.querySelector('.boot'), legacy, { timeout: 30000 })
      await page.waitForTimeout(name.startsWith('view') || name.startsWith('globe') || name.startsWith('station') ? 3500 : 1200)
      if (act?.startsWith('scroll:')) await page.evaluate((f) => { const s = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (s) s.scrollTop = (s.scrollHeight - s.clientHeight) * f }, Number(act.slice(7)))
      if (act?.startsWith('click:')) { await page.click(act.slice(6), { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(900) }
      const checks = legacy ? [] : await page.evaluate(() => window.__domChecks().filter((c) => /Layout|Page overflow/.test(c.name)))
      const bad = checks.filter((c) => !c.pass)
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (over > 1 && !bad.length) bad.push({ detail: `page is ${over}px wider than the screen` })
      if (errs.length) bad.push({ detail: `JS error: ${errs[0]}` })
      console.log(`${bad.length ? 'FAIL' : 'ok  '} ${vn} ${name}${bad.length ? '  ' + bad.map((b) => b.detail).join(' | ') : ''}`)
      if (bad.length) fails.push(`${vn} ${name}`)
      if (shots) { const dir = path.join(root, 'docs/screens/layout', label); fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, `${vn}-${name}.jpg`), type: 'jpeg', quality: 70 }) }
    } catch (e) { console.log(`FAIL ${vn} ${name}  ${String(e.message).split('\n')[0]}`); fails.push(`${vn} ${name}`) }
    await page.close()
  }
  await ctx.close()
}
function base(u) { return `http://localhost:${port}${u}${u.includes('?') ? '&' : '?'}audit` }
await browser.close(); server.close()
console.log(fails.length ? `\n${fails.length} layout problem screens (${engine})` : `\nlayout audit clean (${engine})`)
process.exit(fails.length ? 1 : 0)
