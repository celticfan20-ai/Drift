// node scripts/station-sky/bake.mjs <outDir> [scale]  - needs playwright-core and Chrome. Then run pack.py on the same folder.
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'vite'
const out = process.argv[2], scale = Number(process.argv[3] || 1), only = process.argv[4]
const { chromium } = createRequire((process.env.PW || process.cwd()) + '/')('playwright-core')
mkdirSync(out, { recursive: true })
const srv = await createServer({ server: { port: 4311 }, logLevel: 'error' }); await srv.listen()
const LAYERS = { deck: { layer: 0, w: 8192, h: 1664, e0: -65, e1: 8 }, towers: { layer: 1, w: 8192, h: 1280, e0: -16, e1: 40 } }
await Promise.all(Object.entries(LAYERS).filter(([n]) => !only || n === only).map(async ([name, L]) => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const p = await b.newPage()
  p.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text().slice(0, 1500)) }); p.on('pageerror', (e) => console.log(name, e.message))
  await p.goto('http://localhost:4311/scripts/station-sky/index.html'); await p.waitForFunction(() => window.ready)
  const w = Math.round(L.w * scale), h = Math.round(L.h * scale), t = Date.now()
  const r = await p.evaluate((o) => window.bake(o), { ...L, w, h, passes: scale < 1 ? 2 : 6 })
  r.forEach((s, i) => writeFileSync(`${out}/${name}-${i}.raw`, Buffer.from(s, 'base64')))
  writeFileSync(`${out}/${name}.json`, JSON.stringify({ w, h }))
  console.log(name, w, h, ((Date.now() - t) / 1000).toFixed(1) + ' s')
  await b.close()
}))
await srv.close()
