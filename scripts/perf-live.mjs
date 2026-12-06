// Headless (software GL) frame-time probe for the live Drift cloud pass: usage node scripts/perf-live.mjs [label]
// Numbers are CPU-rasteriser milliseconds: only meaningful as before/after ratios on the same machine.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const base = process.env.BASE || 'http://localhost:4173'
const rows = []
for (const st of [0, 1, 2, 3]) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  await p.goto(`${base}/drift?autostart&perf&sync&station=${st}&sun=12&noflash&tier=1`)
  await p.waitForTimeout(st === 0 ? 30000 : 16000)
  const r = await p.evaluate(() => window.__driftPerf || null)
  rows.push({ station: st, cloudMs: r && +r.cloudMs.toFixed(0), mainMs: r && +r.mainMs.toFixed(0), avgMs: r && +r.avgMs.toFixed(0) })
  await p.close()
}
console.log(process.argv[2] || 'run', JSON.stringify(rows))
await b.close()
