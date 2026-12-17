// Screenshots of the Perf lab screens (393x852 @3x) into docs/screens/perf-lab/. Needs `vite preview --port 4181`.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
import fs from 'node:fs'
const out = 'docs/screens/perf-lab'
fs.mkdirSync(out, { recursive: true })
const base = process.env.BASE || 'http://localhost:4181'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
const p = await ctx.newPage()
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` })
await p.goto(`${base}/perf`); await p.waitForTimeout(800)
await shot('01-start')
await p.click('text=Test everything'); await p.waitForTimeout(400); await shot('02-leave-the-phone-alone')
await p.click('text=Cancel')
await p.goto(`${base}/perf?autorun=quick&ci=1`)
await p.waitForTimeout(14000); await shot('03-running-pill')
await p.waitForURL('**/perf', { timeout: 120000 }); await p.waitForTimeout(1500)
await shot('04-results-top')
await p.evaluate(() => document.querySelector('.perf').scrollTo(0, 700)); await p.waitForTimeout(300); await shot('05-results-list')
await p.evaluate(() => { document.querySelector('.perf').scrollTo(0, 700); document.querySelector('.perf-res')?.setAttribute('open', '') }); await p.waitForTimeout(300); await shot('06-drilldown')
// heat soak and tier A/B (short CI timings; the real ones are 5-15 min and 60 s per tier)
for (const [suite, name] of [['ab', '07-tier-ab'], ['heat', '08-heat-soak']]) {
  await p.goto(`${base}/perf?autorun=${suite}&ci=1`, { waitUntil: 'commit' }).catch(() => {})
  await p.waitForTimeout(3000)
  await p.waitForURL('**/perf', { timeout: 180000 }); await p.waitForTimeout(1500)
  await p.evaluate(() => document.querySelector('.perf').scrollTo(0, 0)); await shot(name + '-top')
  await p.evaluate(() => document.querySelector('.perf').scrollTo(0, 420)); await p.waitForTimeout(300); await shot(name)
}
await b.close()
