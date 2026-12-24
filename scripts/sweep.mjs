// Opens Watch scenes at low resolution and checks each one has what every place should: a title, its views, an info sheet that says what is real, facts on tap, music, and no errors.
//   npm run build && node scripts/sweep.mjs orion pillars ... [--jobs=2]
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), dist = path.join(root, arg('dist', 'dist'))
let pw; try { pw = createRequire(import.meta.url)('playwright') } catch { pw = (await import('/opt/node-tools/node_modules/playwright/index.mjs')).default ?? await import('/opt/node-tools/node_modules/playwright/index.mjs') }
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' }
const server = http.createServer((q, r) => { let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { if (/\.\w+$/.test(f)) { r.writeHead(404); return r.end() } f = path.join(dist, 'index.html') } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) })
await new Promise((ok) => server.listen(0, ok)); const port = server.address().port
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const queue = [...ids]
async function worker() {
  while (queue.length) {
    const id = queue.shift(), ctx = await b.newContext({ viewport: { width: 440, height: 894 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, timezoneId: 'America/New_York' }), p = await ctx.newPage(), bad = [], names = new Set()
    p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/net::|Failed to load/.test(m.text())) bad.push(m.text().slice(0, 300)) }); p.on('response', (r) => { if (r.status() >= 400 && !/\/api\//.test(r.url())) bad.push(`${r.status()} ${new URL(r.url()).pathname}`) })
    const t0 = Date.now(); let ready = 0, views = 0
    try {
      await p.goto(`http://localhost:${port}/watch/${id}?px=1&out=1`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.w-foot', { timeout: 60000 }); ready = (Date.now() - t0) / 1000
      const taps = async () => { for (const y of [130, 200, 270, 340, 410, 480, 550]) for (const x of [90, 220, 350]) { await p.touchscreen.tap(x, y); await p.waitForTimeout(60); const n = await p.evaluate(() => document.querySelector('.w-note b')?.textContent); if (n) names.add(n) } }
      const seg = p.locator('[aria-label="What to see"] button'); views = await seg.count(); await taps()
      for (let i = 1; i < views; i++) { await seg.nth(i).click(); await p.waitForTimeout(2500); await p.waitForSelector('.scene-loading', { state: 'detached', timeout: 60000 }); await taps() }
      if (!(await p.locator('.w-title').textContent())) bad.push('no title'); if (!(await p.getByRole('button', { name: /music/i }).count())) bad.push('no music button')
      await p.getByRole('button', { name: 'About this view' }).click(); const t = await p.locator('.w-about').first().textContent(); if (!/measured|real|photo/i.test(t) || !/artistic|imagined|brightened|not/i.test(t)) bad.push('info does not say what is real'); if (!/Sound/.test(await p.locator('.w-root').textContent())) bad.push('no sound row')
      if (names.size < 1) bad.push('no fact answered a tap')
    } catch (e) { bad.push(e.message.split('\n')[0]) }
    console.log(`${id}: ready ${ready.toFixed(1)}s, ${views} views, facts [${[...names].join(', ')}]`, bad.length ? `PROBLEM ${[...new Set(bad)].join(' | ').slice(0, 600)}` : 'ok'); await ctx.close()
  }
}
await Promise.all(Array.from({ length: Number(arg('jobs', 2)) }, worker)); await b.close(); server.close()
