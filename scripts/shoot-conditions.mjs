// Conditions card screenshots (393x852, DPR 3): node scripts/shoot-conditions.mjs   (needs `npx vite preview --port 4173`)
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://localhost:4173'
const shots = [
  { name: 'mars-jezero-day', url: '/view/jezero?at=2026-12-17T15:30:00Z', kind: 'view' },
  { name: 'mars-jezero-night', url: '/view/jezero?at=2026-12-17T02:00:00Z', kind: 'view' },
  { name: 'mars-jezero-redlight', url: '/view/jezero?at=2026-12-17T02:00:00Z', kind: 'view', night: true },
  { name: 'mars-gale-dust-season', url: '/view/gale?at=2018-07-01T10:00:00Z', kind: 'view' },
  { name: 'mars-jezero-latest', url: '/view/jezero?at=2026-12-17T15:30:00Z', kind: 'view', rover: 'perseverance' },
  { name: 'mars-gale-latest', url: '/view/gale?at=2026-12-17T15:30:00Z', kind: 'view', rover: 'curiosity' },
  { name: 'jupiter-globe', url: '/globe/jupiter', kind: 'globe' },
  { name: 'venus-globe', url: '/globe/venus', kind: 'globe' },
  { name: 'titan-globe', url: '/globe/titan', kind: 'globe' },
  { name: 'moon-globe-day', url: '/globe/moon?at=2026-12-17T12:00:00Z', kind: 'globe' },
  { name: 'moon-globe-redlight', url: '/globe/moon?at=2026-12-17T12:00:00Z', kind: 'globe', night: true },
  { name: 'saturn-globe', url: '/globe/saturn', kind: 'globe' },
  { name: 'station-jupiter', url: '/station', kind: 'station' },
]
// real summaries produced by api/mars-latest.js against NASA on 2026-12-17 (served via route interception, since vite preview has no /api)
const REAL = {
  perseverance: { ok: true, rover: 'perseverance', sol: 1979, pressure: { minPa: 672.28, maxPa: 705.16, meanPa: 687.02, n: 49921 }, airTemp: { minK: 194.68, maxK: 252.95, meanK: 218.57, n: 50331, lmstFrom: 0, lmstTo: 24 }, wind: null, date: '2026-09-14T06:27:05.876Z' },
  curiosity: { ok: true, rover: 'curiosity', sol: 4967, pressure: { minPa: 739.81, maxPa: 818.11, meanPa: 787.91, n: 34558 }, airTemp: { minK: 200.01, maxK: 268.86, meanK: 225.3, n: 34558, lmstFrom: 0, lmstTo: 23.1 }, wind: null, date: '2026-07-27T18:28:33.948Z' },
}
const only = process.argv[2]?.split(',')
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
for (const s of shots) {
  if (only && !only.includes(s.name)) continue
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  await ctx.addInitScript((n) => { try { localStorage.setItem('drift.night', n ? 'on' : 'off') } catch {} }, !!s.night)
  const p = await ctx.newPage()
  if (s.rover) await p.route('**/api/mars-latest*', (r) => r.fulfill({ json: REAL[s.rover] }))
  p.on('pageerror', (e) => console.log('ERR', s.name, e.message))
  await p.goto(base + s.url, { waitUntil: 'load' })
  await p.waitForTimeout(3500)
  if (s.kind === 'view' || s.kind === 'station') await p.evaluate(() => { const b = document.querySelector('button[aria-label="Open details"]'); const o = { bubbles: true, clientY: 100 }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)) })
  else await p.evaluate(() => document.querySelector('button[aria-label="Facts"]').click())
  await p.waitForTimeout(1200)
  if (s.rover) await p.evaluate(() => document.querySelector('.v-body')?.scrollBy(0, 560))
  await p.waitForTimeout(400)
  await p.screenshot({ path: `docs/screens/conditions/${s.name}.png` })
  console.log('shot', s.name)
  await ctx.close()
}
await b.close()
