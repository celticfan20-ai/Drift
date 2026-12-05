// Headless CPU cost of each scene (software GL, so it stands in for GPU+CPU work).
// usage: node scripts/perf-cpu.mjs <baseUrl> <label> [windowSec]
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs'
import fs from 'fs'
const base = process.argv[2], label = process.argv[3], WIN = Number(process.argv[4] || 25)
import { nightMoment } from '../src/lib/perf/session.js'
const NIGHT = nightMoment()
function cpuTicks(dir) {
  const procs = {}
  let root = null
  for (const pid of fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x))) {
    try {
      const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
      const f = st.slice(st.lastIndexOf(')') + 2).split(' ')
      procs[pid] = { ppid: f[1], t: Number(f[11]) + Number(f[12]) }
      if (!root && fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(`--user-data-dir=${dir}`)) root = pid
    } catch { /* gone */ }
  }
  let sum = 0
  const inTree = (pid) => { for (let i = 0; i < 12 && pid && procs[pid]; i++) { if (pid === root) return true; pid = procs[pid].ppid } return false }
  for (const pid of Object.keys(procs)) if (root && inTree(pid)) sum += procs[pid].t
  return sum / 100
}
// a moment when the Sun is deep below Jezero's horizon: scan with a rough Mars-day rule is overkill;
// the page itself accepts ?at=, and Jezero is dark for roughly half of every sol. Try a few.
const scenarios = [
  ['drift idle', '/drift?autostart&station=1&tier=3'],
  ['drift looking around', '/drift?autostart&station=1&tier=3', 'pan'],
  ['drift deep + lightning', '/drift?autostart&station=3&tier=3'],
  ['jupiter still view', '/view/jupiter'],
  ['mars night sky', '/view/jezero?at=' + (NIGHT)],
  ['home idle', '/'],
  ['drift idle, page hidden', '/drift?autostart&station=1&tier=3', 'hidden'],
]
const [VW, VH, DSF] = (process.env.VIEWPORT || '240x520x1').split('x').map(Number)
const results = {}
for (const [name, path0, mode] of scenarios) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) continue
  const path = path0 + (process.env.QS ? (path0.includes('?') ? '&' : '?') + process.env.QS : '')
  const dir = `/tmp/udd-${label}-${Math.random().toString(36).slice(2)}`
  const ctx = await chromium.launchPersistentContext(dir, { args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'], viewport: { width: VW, height: VH }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true })
  const p = ctx.pages()[0] || (await ctx.newPage())
  await p.addInitScript(() => {
    // count GPU work from outside the app: draw calls and pixels covered (viewport area per draw)
    const W = { draws: 0, px: 0 }
    window.__gpu = W
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      const P = C.prototype
      const vp = P.viewport
      P.viewport = function (x, y, w, h) { this.__vp = [w, h]; return vp.call(this, x, y, w, h) }
      for (const fn of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const o = P[fn]
        P[fn] = function (...a) { W.draws++; const v = this.__vp || [this.drawingBufferWidth, this.drawingBufferHeight]; W.px += v[0] * v[1]; return o.apply(this, a) }
      }
    }
  })
  await p.goto(base + path)
  await p.waitForTimeout(12000)
  if (mode === 'hidden') {
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
    await p.waitForTimeout(1500)
  }
  const g0 = await p.evaluate(() => ({ ...window.__gpu }))
  const c0 = cpuTicks(dir)
  const t0 = Date.now()
  if (mode === 'pan') {
    await p.mouse.move(VW / 2, VH / 2); await p.mouse.down()
    const t = Date.now()
    while (Date.now() - t < WIN * 1000) { const k = (Date.now() - t) / 1000; await p.mouse.move(VW / 2 + 40 * Math.sin(k * 0.6), VH / 2 + 15 * Math.sin(k * 0.4)); await p.waitForTimeout(60) }
    await p.mouse.up()
  } else await p.waitForTimeout(WIN * 1000)
  const used = cpuTicks(dir) - c0
  const wall = (Date.now() - t0) / 1000
  const g1 = await p.evaluate(() => ({ ...window.__gpu }))
  const cpu = +(100 * used / wall).toFixed(1)
  const dps = +((g1.draws - g0.draws) / wall).toFixed(1), mpx = +((g1.px - g0.px) / wall / 1e6).toFixed(2)
  results[name] = { cpu, drawsPerSec: dps, mpixPerSec: mpx }
  console.log(label, name, `cpu ${cpu}% · ${dps} draws/s · ${mpx} Mpix/s`, '(canvases:', await p.evaluate(() => document.querySelectorAll('canvas').length) + ')')
  await ctx.close()
}
fs.writeFileSync(`/tmp/cpu-${label}.json`, JSON.stringify(results, null, 1))
