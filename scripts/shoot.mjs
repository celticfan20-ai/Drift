// Full-resolution screenshots of any screens, several at once, at the iPhone home-screen size (440x894 at 3x).
//   npm run build && node scripts/shoot.mjs <outdir> name=/path name2=/path?x ... [--jobs=3] [--wait=ms] [--dpr=3] [--calm] [--dist=dist]
// --calm hides the text over a scene. A path may end in "@@js" : that code runs in the page before the picture is taken.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const [out, ...jobs] = process.argv.slice(2).filter((a) => !a.startsWith('--')), dist = path.join(root, arg('dist', 'dist'))
let pw; try { pw = createRequire(import.meta.url)('playwright') } catch { pw = (await import('/opt/node-tools/node_modules/playwright/index.mjs')).default ?? await import('/opt/node-tools/node_modules/playwright/index.mjs') }
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' }
const server = http.createServer((q, r) => { let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { if (/\.\w+$/.test(f)) { r.writeHead(404); return r.end() } f = path.join(dist, 'index.html') } r.writeHead(200, { 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) })
await new Promise((ok) => server.listen(0, ok)); const port = server.address().port
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
fs.mkdirSync(out, { recursive: true }); const queue = [...jobs]
async function worker() {
  while (queue.length) {
    const job = queue.shift(), i = job.indexOf('='), name = job.slice(0, i), [url, js] = job.slice(i + 1).split('@@'), t0 = Date.now()
    const ctx = await b.newContext({ viewport: { width: 440, height: 894 }, deviceScaleFactor: Number(arg('dpr', 3)), hasTouch: true, isMobile: true, timezoneId: 'America/New_York' }), p = await ctx.newPage(), errs = []
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/net::|Failed to load/.test(m.text())) errs.push(m.text().slice(0, 1500)) })
    try {
      await p.goto(`http://localhost:${port}${url}`, { waitUntil: 'domcontentloaded' })
      if (/^\/watch\/|^\/place\//.test(url)) await p.waitForFunction(() => window.__scene?.stage?.frames > 1, null, { timeout: 80000 })
      await p.waitForFunction(() => document.querySelector('.page, .w-root') && !document.querySelector('.boot, .scene-loading'), null, { timeout: 80000, polling: 300 })
      if (js) await p.evaluate(js)
      await p.waitForTimeout(Number(arg('wait', 6000)))
      if (process.argv.includes('--calm')) await p.addStyleTag({ content: '.w-foot,.w-shade,.topbar,.tb,.w-note{display:none!important}' })
      await p.screenshot({ path: path.join(out, `${name}.png`), timeout: 90000 })
      console.log(`${name} ${((Date.now() - t0) / 1000).toFixed(0)}s`, errs.length ? 'ERR ' + errs.join(' | ').slice(0, 1800) : 'ok')
    } catch (e) { console.log(`${name} FAILED`, e.message.split('\n')[0], errs.join(' | ').slice(0, 1800)) }
    await ctx.close()
  }
}
await Promise.all(Array.from({ length: Number(arg('jobs', 3)) }, worker)); await b.close(); server.close()
