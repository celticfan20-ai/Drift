// Jupiter Globe close-up screenshots (393x852, DPR 3 unless DPR env): node scripts/shoot-globe-fluff.mjs <prefix> [spot,...]
// Needs `npx vite preview --port 4173` running. Headless software GL: slow, only the pictures matter.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const prefix = process.argv[2] || 'shot'
const only = process.argv[3]?.split(',')
const base = process.env.BASE || 'http://localhost:4173'
const L = +(process.env.L || 0.03)
const spots = {
  // sun = degrees of longitude the Sun sits east of the spot (0 = overhead, ~85 = terminator)
  grs: { lat: -21, lon: -47.5, L, sun: 28 },
  zone: { lat: 3, lon: 20, L, sun: 28 },
  belt: { lat: 15, lon: 20, L, sun: 28 },
  term: { lat: 5, lon: 20, L, sun: 80 },
  graze: { lat: 3, lon: 20, L, tilt: 68, sun: 40 },
  high: { lat: 3, lon: 20, L: 0.1, sun: 28 },
  mid: { lat: 3, lon: 20, L: 0.047, sun: 28 },
  low: { lat: 3, lon: 20, L: 0.013, sun: 28 },
}
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: +(process.env.DPR || 3), isMobile: true, hasTouch: true })
for (const [name, s] of Object.entries(spots)) {
  if (only && !only.includes(name)) continue
  const p = await ctx.newPage()
  p.on('pageerror', (e) => console.log('ERR', e.message))
  p.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)) })
  await p.goto(`${base}/globe/jupiter?noui`, { waitUntil: 'load' })
  await p.waitForFunction(() => window.__globe?.baseTex && window.__globe?.heightTex, null, { timeout: 60000 })
  await p.evaluate(({ s }) => {
    const g = window.__globe
    const sl = (s.lon + (s.sun ?? 28)) * Math.PI / 180
    g.sunOverride = new g.sun.constructor(Math.cos(sl), 0, -Math.sin(sl))
    g._updateSun()
    g.cam = { ...g.cam, lat: s.lat, lon: s.lon, L: s.L, tilt: (s.tilt || 0) * Math.PI / 180, heading: 0 }
    g.invalidate()
    document.querySelectorAll('.globe-top,.globe-worlds,.globe-scrim,.globe-dive,[class*=dive],.globe-note,.globe-pins,.globe-exag,.globe-snd').forEach((e) => { e.style.display = 'none' })
  }, { s })
  await p.waitForTimeout(+(process.env.WAIT || 9000))
  await p.screenshot({ path: `docs/screens/globe-fluff/${prefix}-${name}.png` })
  console.log('shot', name)
  await p.close()
}
await b.close()
