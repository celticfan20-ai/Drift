// Headless perf lab for CI: npm run perf:ci  (build first: npm run build)
// Runs the Smoke and Quick suites of /perf in Chromium (393x852, DPR 3, SwiftShader software GL),
// writes docs/perf/latest.json + latest.md and exits non-zero on: any console error / JS error, blank canvas,
// black bar (canvas not full viewport), NaN/undefined readout, texture leak, or a frame-time regression > 25% vs docs/perf/baseline.json.
// SwiftShader timings are software-rendered: only RELATIVE changes between runs mean anything, never the absolute fps.
// flags: --suites=smoke,quick,leak  --update-baseline  --port=4180  --no-regress (skip the baseline comparison)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] ?? d
const has = (k) => process.argv.includes(`--${k}`)
const suites = arg('suites', 'smoke,quick,leak').split(',')
const port = Number(arg('port', 4180))
const REGRESS = 0.25
const outDir = path.join(root, 'docs/perf')

let chromium
try { ({ chromium } = await import('playwright')) } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')) }

const dist = path.join(root, 'dist/index.html')
if (!fs.existsSync(dist)) { console.error('dist/ missing: run `npm run build` first'); process.exit(2) }
// a tiny static server for dist/ with the single-page-app fallback (no dependency, no vite preview lock)
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', woff: 'font/woff', ktx2: 'application/octet-stream', bin: 'application/octet-stream', wasm: 'application/wasm', mp3: 'audio/mpeg' }
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = path.join(root, 'dist', url)
  if (!file.startsWith(path.join(root, 'dist')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'dist/index.html')
  res.writeHead(200, { 'content-type': MIME[file.split('.').pop()] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
}).listen(port)
const stopServer = () => { try { server.close() } catch { /* gone */ } }
const base = `http://localhost:${port}`

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
let page = await ctx.newPage()
const results = {}
const t0 = Date.now()
const HANG_SEC = 100 // a step normally takes 5-30 s; longer means the page's main thread is blocked
const stepKey = (st) => (st.kind === 'perf' ? st.testId : st.kind === 'ab' ? `${st.testId}:ab:${st.variant}` : `${st.testId}:${st.kind}`)
for (const suite of suites) {
  console.log(`== ${suite} ==`)
  await page.goto(`${base}/perf?autorun=${suite}&ci=1`, { waitUntil: 'commit' }).catch(() => {}) // the autorun navigates away at once
  let plan = null, lastPlan = null, last = '', lastChange = Date.now()
  for (let i = 0; i < 3000; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    try {
      plan = await Promise.race([page.evaluate(() => JSON.parse(localStorage.getItem('drift.lab.plan') || 'null')), new Promise((_, rej) => setTimeout(() => rej(new Error('blocked')), 5000))])
    } catch { plan = null } // mid-navigation, or the page is blocked
    if (plan) {
      lastPlan = plan
      const s = `${plan.idx}/${plan.steps.length}`
      if (s !== last) { last = s; lastChange = Date.now(); process.stdout.write(`\r  step ${s} `) }
      if (plan.status !== 'running') break
    }
    if (Date.now() - lastChange > HANG_SEC * 1000) {
      // the page is stuck: record it as a hang, then resume the plan from the next step in a fresh page
      console.log(`\n  step ${last} hung for ${HANG_SEC} s: recording and moving on`)
      const hungStep = lastPlan?.steps[lastPlan.idx]
      if (!hungStep) break
      const key = stepKey(hungStep)
      await page.close({ runBeforeUnload: false }).catch(() => {})
      page = await ctx.newPage()
      await page.goto(`${base}/perf`, { waitUntil: 'domcontentloaded' })
      await page.evaluate(({ HANG_SEC, key }) => {
        const p = JSON.parse(localStorage.getItem('drift.lab.plan'))
        const st = p.steps[p.idx]
        p.results[key] = { name: `${st.testId} (${st.kind})`, kind: st.kind, frames: 0, reason: 'hung', visual: [], lab: { errors: [{ kind: 'hang', msg: `page unresponsive for ${HANG_SEC} s (main thread blocked)` }] }, verdict: { level: 'red', reasons: [`page unresponsive for ${HANG_SEC} s (main thread blocked)`] } }
        p.idx += 1
        if (p.idx >= p.steps.length) { p.status = 'done'; p.finishedAt = Date.now() } else p.steps[p.idx].started = false
        localStorage.setItem('drift.lab.plan', JSON.stringify(p))
      }, { HANG_SEC, key }).catch(() => {})
      lastChange = Date.now()
      await page.click('text=Resume').catch(() => {})
    }
  }
  console.log()
  if (!plan || plan.status === 'running') { console.error(`${suite}: did not finish`); results[suite] = { suite, error: 'did not finish', results: {} }; continue }
  results[suite] = plan
  await page.evaluate(() => localStorage.removeItem('drift.lab.plan')).catch(() => {})
}
await browser.close()
stopServer()

// ---- summarize ----
const flat = {} // key -> {suite, name, p50Ms, avgFps, level, reasons, hard: [..]}
const hardFails = []
for (const [suite, plan] of Object.entries(results)) {
  if (plan.error) { hardFails.push(`${suite}: ${plan.error}`); continue }
  for (const [key, r] of Object.entries(plan.results)) {
    const id = `${suite}/${key}`
    const errs = (r.lab?.errors || []).filter((e) => e.kind !== 'console.warn')
    const vis = (r.visual || []).filter((v) => !v.pass && !v.skipped)
    for (const e of errs) hardFails.push(`${r.name}: ${e.kind}: ${e.msg}`)
    for (const v of vis) if (/Blank canvas|Full viewport|Readouts|Leak check|Page overflow/.test(v.name)) hardFails.push(`${r.name}: ${v.name}: ${v.detail}`)
    if (r.lab?.gl?.shaderErrors?.length) hardFails.push(`${r.name}: shader error: ${r.lab.gl.shaderErrors[0].slice(0, 120)}`)
    flat[id] = { suite, name: r.name, kind: r.kind, p50Ms: r.p50Ms ?? null, avgMs: r.avgFps ? 1000 / r.avgFps : null, p95Ms: r.p95Ms ?? null, avgFps: r.avgFps ?? null, frames: r.frames || 0, drawsPerSec: r.drawsPerSec ?? null, level: r.verdict?.level, reasons: r.verdict?.reasons || [], visual: (r.visual || []).map((v) => ({ name: v.name, pass: v.pass, skipped: !!v.skipped, detail: v.detail })), errors: errs.map((e) => e.msg) }
  }
}
const baselinePath = path.join(outDir, 'baseline.json')
const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : null
const norm = (x) => x.replace(/\d+(\.\d+)?/g, '#') // counts and timings vary run to run
const knownList = (baseline?.known || []).map(norm)
const known = hardFails.filter((x) => knownList.includes(norm(x)))
const newFails = hardFails.filter((x) => !knownList.includes(norm(x)))
const regressions = []
if (baseline && !has('no-regress')) {
  for (const [id, cur] of Object.entries(flat)) {
    const b = baseline.tests?.[id]
    if (!b || !b.avgMs || !cur.avgMs || cur.frames < 8 || b.frames < 8) continue
    const rel = (cur.avgMs - b.avgMs) / b.avgMs
    if (rel > REGRESS) regressions.push(`${cur.name}: mean frame time ${b.avgMs.toFixed(1)} -> ${cur.avgMs.toFixed(1)} ms (+${Math.round(rel * 100)}%)`)
  }
}
const stamp = new Date().toISOString()
const latest = { generated: stamp, known, note: 'SwiftShader software GL: frame times are only comparable between CI runs, never with a real phone.', viewport: '393x852@3x', suites, elapsedSec: Math.round((Date.now() - t0) / 1000), hardFails: newFails, regressions, tests: flat }
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(latest, null, 1))
const bad = Object.values(flat).filter((t) => t.level !== 'green')
const md = [
  `# Perf CI · ${stamp.slice(0, 16)} UTC`,
  '', '_SwiftShader (software) timings: only relative changes between CI runs mean anything, not absolute fps._', '',
  `${Object.keys(flat).length} checks · ${newFails.length} new hard failure(s) · ${known.length} known · ${regressions.length} regression(s) · ${Math.round((Date.now() - t0) / 60000)} min`, '',
  ...(newFails.length ? ['## Hard failures (new)', ...newFails.map((x) => `- ${x}`), ''] : []),
  ...(known.length ? ['## Known failures (recorded in baseline.json, not failing the run)', ...known.map((x) => `- ${x}`), ''] : []),
  ...(regressions.length ? ['## Frame-time regressions (>25%)', ...regressions.map((x) => `- ${x}`), ''] : []),
  '## Red / amber', ...(bad.length ? bad.map((t) => `- **${t.level}** ${t.name} (${t.suite}): ${t.reasons.join('; ')}`) : ['- none']), '',
  '## All', '| check | suite | mean ms | p50 ms | avg fps | verdict |', '|---|---|---|---|---|---|',
  ...Object.values(flat).map((t) => `| ${t.name} | ${t.suite} | ${t.avgMs?.toFixed(1) ?? '–'} | ${t.p50Ms?.toFixed(1) ?? '–'} | ${t.avgFps?.toFixed(1) ?? '–'} | ${t.level} |`), '',
].join('\n')
fs.writeFileSync(path.join(outDir, 'latest.md'), md)
if (has('update-baseline')) {
  fs.writeFileSync(baselinePath, JSON.stringify({ generated: stamp, note: latest.note, known: hardFails, tests: Object.fromEntries(Object.entries(flat).map(([k, t]) => [k, { name: t.name, avgMs: t.avgMs, p50Ms: t.p50Ms, frames: t.frames }])) }, null, 1))
  console.log('baseline updated')
}
console.log(md.split('\n').slice(0, 40).join('\n'))
console.log(`\nNOTE: SwiftShader timings are only relative (CI vs CI), never absolute phone fps.`)
const fail = newFails.length + regressions.length
console.log(fail ? `\nPERF CI FAILED: ${newFails.length} new hard failure(s), ${regressions.length} regression(s)` : '\nPERF CI OK')
process.exit(fail ? 1 : 0)
