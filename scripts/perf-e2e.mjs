// Headless end-to-end run of the in-app performance test (short durations).
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
import fs from 'fs'
const sec = process.argv[2] || '14'
const out = process.argv[3] || 'docs/perf/example-report.txt'
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 (headless test)' })
const p = await ctx.newPage()
p.on('pageerror', (e) => console.log('PAGEERR', e.message))
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()) })
await p.goto(`http://localhost:4173/perf?perfsec=${sec}`)
await p.fill('input[type=number]', '85'); await p.click('.perf-warm button:nth-child(2)')
await p.click('text=Start all tests')
for (let i = 0; i < 6; i++) {
  await p.waitForSelector('text=: done', { timeout: (Number(sec) + 40) * 1000 })
  const shot = `/tmp/perf-run-${i}.png`
  console.log('test', i, 'finished; canvases at end:', await p.evaluate(() => document.querySelectorAll('canvas').length))
  await p.fill('input[type=number]', String(84 - i)); await p.click(`.perf-warm button:nth-child(${Math.min(5, 2 + (i >> 1))})`)
  await p.click('text=Save')
  if (i < 5) await p.click('text=Start next')
}
await p.waitForSelector('.perf-pre')
const text = await p.textContent('.perf-pre')
fs.writeFileSync(out, text + '\n')
await p.screenshot({ path: '/tmp/perf-results.png', fullPage: false })
console.log(text)
await b.close()
