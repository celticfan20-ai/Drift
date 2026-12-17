// Headless (software GL) frame-time probe for the Globe's Jupiter close-up: node scripts/perf-globe-fluff.mjs [label]
// Needs `npx vite preview --port 4173`. Numbers are CPU-rasteriser milliseconds per drawn frame (render + gl sync) at
// 390x844 DPR 1: only before/after ratios on the same machine mean anything.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const base = process.env.BASE || 'http://localhost:4173'
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const spots = { zone: { lat: 3, lon: 20, L: 0.03, sun: 28 }, grs: { lat: -21, lon: -47.5, L: 0.03, sun: 28 }, graze: { lat: 3, lon: 20, L: 0.03, tilt: 68, sun: 40 }, term: { lat: 5, lon: 20, L: 0.03, sun: 80 } }
const modes = [['old (no volume)', { fluffOff: true }], ['saver', { fluffTier: 'saver' }], ['normal', { fluffTier: 'normal' }], ['high', { fluffTier: 'high' }]]
const p = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: +(process.env.DPR || 1) })
p.on('pageerror', (e) => console.log('ERR', e.message))
await p.goto(`${base}/globe/jupiter`, { waitUntil: 'load' })
await p.waitForFunction(() => window.__globe?.baseTex && window.__globe?.heightTex, null, { timeout: 60000 })
const out = {}
for (const [sn, s] of Object.entries(spots)) {
  if (process.env.SPOTS && !process.env.SPOTS.split(',').includes(sn)) continue
  for (const [mn, m] of modes) {
    const ms = await p.evaluate(async ({ s, m }) => {
      const g = window.__globe
      g.fluffOff = !!m.fluffOff; g.fluffTier = m.fluffTier || null
      const a = (s.lon + s.sun) * Math.PI / 180
      g.sunOverride = new g.sun.constructor(Math.cos(a), 0, -Math.sin(a)); g._updateSun()
      g.cam = { ...g.cam, lat: s.lat, lon: s.lon, L: s.L, tilt: (s.tilt || 0) * Math.PI / 180, heading: 0 }
      const gl = g.renderer.getContext(), px = new Uint8Array(4)
      const frame = (i) => { g.cam.lon += 0.02; g._render(performance.now() + i * 33); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
      for (let i = 0; i < +(window.__w || 2); i++) frame(i) // warm up (shader compile, noise volumes)
      const t = []
      for (let i = 0; i < +(window.__n || 4); i++) { const t0 = performance.now(); frame(i + 3); t.push(performance.now() - t0) }
      t.sort((a, b) => a - b)
      return t[Math.floor(t.length / 2)]
    }, { s, m })
    out[`${sn} / ${mn}`] = +ms.toFixed(0)
    console.log(`${sn.padEnd(6)} ${mn.padEnd(16)} ${ms.toFixed(0)} ms`)
  }
}
console.log(process.argv[2] || 'run', JSON.stringify(out))
await b.close()
