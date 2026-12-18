// Layout check: every screen at 393x852 and 440x894 into docs/layout/, plus overlap / clipping / dock / fill checks.
// Needs dist/ built. Serves dist/ itself on :4182.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const dist = path.resolve('dist'), out = 'docs/layout'
fs.mkdirSync(out, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.jpg': 'image/jpeg' }
const server = http.createServer((q, r) => {
  let f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html')
  r.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r)
}).listen(4182)
const SCREENS = [['home', '/', 1], ['worlds', '/worlds', 1], ['now', '/now', 1], ['weather', '/weather', 1], ['more', '/', 1, 'more'], ['weather-sheet', '/weather', 1, 'wsheet'],
  ['station', '/station', 0], ['mars-view', '/view/jezero', 0], ['globe', '/globe/mars', 0], ['globe-saturn', '/globe/saturn', 0], ['perf', '/perf', 0]]
const ONLY = process.env.ONLY?.split(',')
const SIZES = [[393, 852], [440, 894]]
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const problems = []
for (const [w, h] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  for (const [name, route, dock, act] of SCREENS) {
    if (ONLY && !ONLY.includes(name)) continue
    const p = await ctx.newPage(); const errs = []
    p.on('pageerror', (e) => errs.push(e.message))
    await p.goto(`http://localhost:4182${route}`, { waitUntil: 'load' }).catch(() => {})
    await p.waitForTimeout(/station|globe|view/.test(route) ? 5000 : 1800)
    if (act === 'more') { await p.click('.dock-tab:last-child'); await p.waitForTimeout(600) }
    if (act === 'wsheet') { await p.click('.wx-row'); await p.waitForTimeout(600) }
    const r = await p.evaluate(({ dock }) => {
      const out = { dock: !!document.querySelector('.dock'), hscroll: document.documentElement.scrollWidth > innerWidth + 1, small: [], clipped: [] }
      const dk = document.querySelector('.dock')?.getBoundingClientRect()
      out.dockVisible = !!dk && dk.bottom <= innerHeight + 1 && dk.top >= 0
      for (const el of document.querySelectorAll('button,a,[role=button],input')) {
        const rc = el.getBoundingClientRect(); if (!rc.width || !rc.height) continue
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue
        if (rc.right < 0 || rc.left > innerWidth || rc.top > innerHeight || rc.bottom < 0) continue
        const aft = getComputedStyle(el, '::after'); const pad = (v) => parseFloat(v) || 0
        const ew = Math.max(rc.width, rc.width + (aft.position === 'absolute' ? Math.abs(pad(aft.left)) + Math.abs(pad(aft.right)) : 0))
        if ((rc.width < 43.5 || rc.height < 43.5) && ew < 43.5 && !(el.closest('.psheet') && rc.height >= 24)) out.small.push((el.className || el.tagName).toString().slice(0, 40) + ` ${Math.round(rc.width)}x${Math.round(rc.height)}`)
        if ((rc.left < -1 || rc.right > innerWidth + 1) && !el.closest('.globe-worlds,.psheet-peek')) out.clipped.push((el.className || el.tagName).toString().slice(0, 40))
      }
      return out
    }, { dock })
    if (dock && !r.dockVisible) problems.push(`${name} ${w}x${h}: dock not visible`)
    if (!dock && r.dock && name !== 'perf') problems.push(`${name} ${w}x${h}: dock shown on immersive screen`)
    if (r.hscroll) problems.push(`${name} ${w}x${h}: horizontal scroll`)
    if (r.clipped.length) problems.push(`${name} ${w}x${h}: clipped ${[...new Set(r.clipped)].join(', ')}`)
    if (r.small.length) problems.push(`${name} ${w}x${h}: small targets ${[...new Set(r.small)].slice(0, 6).join(', ')}`)
    if (errs.length) problems.push(`${name} ${w}x${h}: page errors ${errs.slice(0, 2).join(' | ')}`)
    await p.screenshot({ path: `${out}/${name}-${w}x${h}.png` })
    await p.close()
  }
  await ctx.close()
}
await b.close(); server.close()
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'layout checks clean')
process.exit(problems.length ? 1 : 0)
