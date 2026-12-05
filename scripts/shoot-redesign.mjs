import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
const out = process.argv[2]; const night = process.argv[3] === 'night'
const b = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
if (night) await ctx.addInitScript(() => { try { localStorage.setItem('drift.night', 'on') } catch {} })
const p = await ctx.newPage()
p.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()) })
const base = 'http://localhost:4173'
const pre = night ? 'n-' : ''
await p.goto(base + '/'); await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/${pre}home.png` })
await p.evaluate(() => { const s=document.querySelector('.home'); s.scrollTo(0, 700) }); await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${pre}home2.png` })
await p.evaluate(() => { const s=document.querySelector('.home'); s.scrollTo(0, 99999) }); await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${pre}home3.png` })
await p.goto(base + '/now'); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${pre}now.png` })
await p.goto(base + '/view/jupiter?noflash&yaw=12&pitch=4'); await p.waitForTimeout(9000); await p.mouse.click(195, 400); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${pre}jupiter.png` })
await p.click('.v-grab'); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${pre}jupiter-sheet.png` })
await p.goto(base + '/view/jezero'); await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/${pre}jezero.png` })
await p.mouse.click(195, 400); await p.waitForTimeout(500); await p.click('.v-grab')
await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${pre}jezero-sheet.png` })
await p.goto(base + '/drift'); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/${pre}drift.png` })
await b.close()
