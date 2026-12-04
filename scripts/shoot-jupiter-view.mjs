import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const out = process.argv[2]
const b = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
p.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()) })
const base = 'http://localhost:4173'
await p.goto(base + '/'); await p.waitForTimeout(2500); await p.screenshot({ path: out + '/home.png' })
for (const [i, y] of [[0, 12], [1, 130], [2, 250]]) {
  await p.goto(base + `/view/jupiter?noflash&res=2048&yaw=${y}&pitch=4`); await p.waitForTimeout(9000)
  await p.screenshot({ path: out + `/view-${i}.png` })
}
await b.close()
