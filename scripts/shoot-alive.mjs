// Screenshots of the live sky at 390x844. usage: node scripts/shoot-alive.mjs <outDir> <name=path> ...
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const [out, ...shots] = process.argv.slice(2)
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] })
const base = process.env.BASE || 'http://localhost:4173'
for (const spec of shots) {
  const i0 = spec.indexOf('='), name = spec.slice(0, i0), rest = spec.slice(i0 + 1)
  const [path, ...acts] = rest.split('|')
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.DSF || 1) })
  p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', name, m.text()) })
  p.on('pageerror', (e) => console.log('PAGEERR', name, e.message))
  await p.goto(base + path)
  await p.waitForTimeout(3500)
  for (const a of acts) {
    if (a.startsWith('click:')) { await p.click(a.slice(6)); await p.waitForTimeout(900) }
    else if (a.startsWith('wait:')) await p.waitForTimeout(Number(a.slice(5)))
    else if (a.startsWith('eval:')) await p.evaluate(a.slice(5))
  }
  await p.screenshot({ path: `${out}/${name}.png` })
  console.log('shot', name)
  await p.close()
}
await b.close()
