// Test plans: a suite is a list of steps, run one after another (each step is a fresh page).
// Pure logic here (unit-tested); localStorage helpers at the bottom.

/** Measured seconds per step kind, warm-up seconds, and navigation overhead for time estimates. */
export const SUITE_INFO = {
  everything: { label: 'Test everything', about: '~20 min' },
  quick: { label: 'Quick', about: '~3 min' },
  full: { label: 'Full', about: '~12 min, all scenes' },
  ab: { label: 'Tier A/B', about: '4 tiers × 60 s, fps vs heat risk' },
  leak: { label: 'Leak check', about: 'leave and re-enter each scene twice' },
  heat: { label: 'Heat', about: '10 min soak' },
  smoke: { label: 'Smoke', about: 'every route, 5 s each' },
}
export const NAV_SEC = 2 // page load + scene start, on top of warm-up and measuring
export const AB_VARIANTS = [
  { id: 'high', label: 'High (60 fps)', params: 'power=60', risk: 1.0 },
  { id: 'medium', label: 'Medium (30 fps)', params: 'power=30', risk: 0.5 },
  { id: 'low', label: 'Low (24 fps, lower resolution and steps)', params: 'power=low', risk: 0.35 },
  { id: 'saver', label: 'Battery saver', params: 'power=saver', risk: 0.25 },
]

/** The scene that works the phone hardest: highest `heavy`, non-panning, first registered. */
export function heaviest(tests) {
  let best = null
  for (const t of tests) if (!t.pan && (!best || (t.heavy || 0) > (best.heavy || 0))) best = t
  return best || tests[0]
}

const uniqueByScene = (tests) => {
  const seen = new Set()
  return tests.filter((t) => { const k = `${t.route}?${t.params}|${t.night ? 'n' : ''}${t.stationNight ? 's' : ''}`; if (seen.has(k)) return false; seen.add(k); return true })
}
const perfStep = (t, sec, warm, extra = {}) => ({ kind: 'perf', testId: t.id, sec, warm, ...extra })

/**
 * Steps for a suite. opts.ci shortens everything (headless CI), opts.heatMin sets soak minutes.
 * Every test gets at least one step in "full"; "smoke" visits each distinct route once.
 */
export function buildSteps(suite, tests, opts = {}) {
  if (opts.ci) tests = tests.filter((t) => !t.skipCi) // the software renderer blocks the page for minutes on the lab's atmosphere precompute
  const k = opts.ci && suite === 'smoke' ? 0.4 : 1 // CI smoke is short; quick/leak keep real windows so frame times have enough frames to compare
  const s = (n) => Math.max(2, Math.round(n * k))
  const heavy = (opts.heatTest && tests.find((t) => t.id === opts.heatTest)) || heaviest(tests)
  const leakIds = tests.filter((t) => t.leak).map((t) => t.id)
  const leakSteps = () => leakIds.map((id) => ({ kind: 'leak', testId: id, sec: 3, warm: 1 }))
  const smoke = (sec = 5, warm = 2) => uniqueByScene(tests).map((t) => perfStep(t, s(sec), s(warm), { smoke: true }))
  const full = (sec = 20) => tests.map((t) => perfStep(t, s(sec), s(3)))
  // heat soaks: the heaviest test (Drift idle) plus Station idle and the live Jupiter globe, unless one test is asked for
  const soakIds = opts.heatTest ? [heavy?.id] : [heavy?.id, 'j', 'g'].filter((id, i, a) => id && a.indexOf(id) === i && tests.some((t) => t.id === id))
  const heat = (min) => soakIds.map((id) => ({ kind: 'heat', testId: id, sec: opts.ci ? 20 : min * 60, warm: 2 }))
  const ab = () => (heavy ? AB_VARIANTS.map((v) => ({ kind: 'ab', testId: heavy.id, sec: opts.ci ? 8 : 60, warm: 3, variant: v.id })) : [])
  switch (suite) {
    case 'smoke': return smoke()
    case 'quick': return tests.filter((t) => t.quick).map((t) => perfStep(t, s(8), s(3)))
    case 'full': return [...full(20), ...leakSteps()]
    case 'ab': return ab()
    case 'leak': return leakSteps()
    case 'heat': return heat(opts.heatMin || 10)
    case 'everything': return [...smoke(3, 1), ...full(10), ...leakSteps(), ...heat(opts.heatMin || 5), ...ab()]
    default: return []
  }
}

export const stepSeconds = (st) => (st.sec || 0) + (st.warm || 0) + NAV_SEC + (st.kind === 'leak' ? 8 : 0)
/** Seconds left for the plan from step idx (the running step counts as `intoStep` seconds done). */
export function timeLeft(steps, idx, intoStep = 0) {
  let t = 0
  for (let i = idx; i < steps.length; i++) t += stepSeconds(steps[i])
  return Math.max(0, Math.round(t - intoStep))
}
export const planSeconds = (steps) => timeLeft(steps, 0)
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s % 60))).padStart(2, '0')}`

// ---------- verdicts ----------
export const TEX_BUDGET_MB = 60 // estimated texture memory above this is amber
export const DEFAULT_BUDGET = { fps: 24, low1: 15 }
/**
 * green / amber / red for one finished result, plus the reasons.
 * red: any JS error, visual FAIL, lost WebGL context, shader error, or average fps below 60% of budget.
 * amber: below budget, 1% low under budget, long hitches, or warnings.
 */
export function verdict(r, budget = DEFAULT_BUDGET, { ci = false } = {}) {
  const red = [], amber = []
  if (!r) return { level: 'red', reasons: ['no result'] }
  const errs = r.lab?.errors?.filter((e) => e.kind !== 'console.warn') || []
  if (errs.length) red.push(`${errs.length} JS error${errs.length > 1 ? 's' : ''}: ${errs[0].msg}`.slice(0, 160))
  // legibility and layout (small tap targets, edge crowding) are design polish: amber. Blank / not full-screen / bad readouts / leaks are red.
  for (const v of (r.visual || [])) if (!v.pass && !v.skipped) (v.warn || /legibility|^layout/i.test(v.name) ? amber : red).push(`${v.name}: ${v.detail}`)
  if (r.kind !== 'leak' && r.lab?.gl?.lost && r.lab.gl.lost > (r.lab.gl.restored || 0)) red.push('WebGL context lost') // leaving a scene releases its context on purpose
  if (r.lab?.gl?.shaderErrors?.length) red.push(`shader error: ${String(r.lab.gl.shaderErrors[0]).slice(0, 100)}`)
  if (budget.fps > 0 && r.frames > 0 && !ci) { // CI runs on a software renderer: fps means nothing there
    if (r.avgFps < budget.fps * 0.6) red.push(`avg ${r.avgFps.toFixed(1)} fps, far below ${budget.fps}`)
    else if (r.avgFps < budget.fps) amber.push(`avg ${r.avgFps.toFixed(1)} fps (budget ${budget.fps})`)
    if (budget.low1 > 0 && r.low1Fps < budget.low1) amber.push(`1% low ${r.low1Fps.toFixed(1)} fps (budget ${budget.low1})`)
    if (r.hitches > 2) amber.push(`${r.hitches} hitches >100 ms`)
  }
  if (budget.fps === 0 && budget.low1 > 0 && !r.onDemand && r.frames > 30 && !ci && r.low1Fps < budget.low1) amber.push(`1% low ${r.low1Fps.toFixed(1)} fps (budget ${budget.low1})`)
  if (r.onDemand && r.drawMsP95 > 50) amber.push(`a draw takes ${r.drawMsP95.toFixed(0)} ms (95th percentile)`)
  if (r.lab?.gl?.texMB > TEX_BUDGET_MB) amber.push(`texture memory ~${Math.round(r.lab.gl.texMB)} MB (budget ${TEX_BUDGET_MB} MB)`)
  if (r.render?.neverReady) amber.push('scene never reported ready: measured anyway')
  if (r.lab?.errors?.some((e) => e.kind === 'console.warn')) amber.push('console warnings')
  const badNet = (r.lab?.net || []).filter((n) => !n.status || n.status >= 400)
  if (badNet.length) amber.push(`${badNet.length} failed request(s): ${badNet[0].url}`)
  const slowNet = (r.lab?.net || []).filter((n) => n.status && n.status < 400 && n.ms > 1500)
  if (slowNet.length) amber.push(`${slowNet.length} slow request(s) >1.5 s`)
  if (r.reason === 'interrupted') amber.push('page was reloaded mid-test')
  const level = red.length ? 'red' : amber.length ? 'amber' : 'green'
  return { level, reasons: [...red, ...amber] }
}
const RANK = { red: 0, amber: 1, green: 2 }
export const byWorst = (a, b) => RANK[a.level] - RANK[b.level]

// ---------- run history ----------
/** Compact record of a finished plan, for the last-10 list. */
export function compactRun(plan, meta) {
  const tests = {}
  for (const [key, r] of Object.entries(plan.results || {})) {
    if (key.includes(':')) continue // heat / ab / leak extras live under their own keys
    tests[key] = { name: r.name, avg: round1(r.avgFps), low1: round1(r.low1Fps), p95: round1(r.p95Ms), level: r.verdict?.level, errors: r.lab?.errors?.length || 0 }
  }
  return { id: plan.id, at: plan.startedAt, suite: plan.suite, stopped: !!plan.stopped, commit: meta.commit, built: meta.built, device: meta.deviceShort, tests }
}
const round1 = (x) => (x == null || Number.isNaN(x) ? null : Math.round(x * 10) / 10)

/** Lines like "Jupiter float: 31 -> 24 fps, worse" for every test present in both runs that moved >10%. */
export function diffRuns(prev, cur, threshold = 0.1) {
  if (!prev || !cur) return []
  const out = []
  for (const [id, c] of Object.entries(cur.tests)) {
    const p = prev.tests[id]
    if (!p || p.avg == null || c.avg == null || p.avg === 0) continue
    const rel = (c.avg - p.avg) / p.avg
    if (Math.abs(rel) < threshold) continue
    out.push({ id, name: c.name, from: p.avg, to: c.avg, better: rel > 0, text: `${c.name}: ${Math.round(p.avg)} -> ${Math.round(c.avg)} fps, ${rel > 0 ? 'better' : 'worse'}` })
  }
  return out.sort((a, b) => Number(a.better) - Number(b.better))
}

/** First minute vs last minute of a heat soak. slices are fps per sliceSec. */
export function soakDrop(sliceFps, sliceSec = 5) {
  const per = Math.max(1, Math.round(60 / sliceSec))
  if (!sliceFps || sliceFps.length < per * 2) return null
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length
  const first = avg(sliceFps.slice(0, per)), last = avg(sliceFps.slice(-per))
  return { first, last, dropPct: first > 0 ? Math.round(((first - last) / first) * 100) : 0 }
}

/** Relative heat-risk estimate for an A/B variant: pixels shaded per second, scaled to the hottest variant (0-100). */
export function heatRisk(rows) {
  const w = rows.map((r) => (r.drawsPerSec || 0) * (r.pixels || 1))
  const m = Math.max(...w, 1)
  return w.map((x) => Math.round((x / m) * 100))
}
export const riskLabel = (pct) => (pct >= 70 ? 'high' : pct >= 40 ? 'medium' : 'low')

// ---------- storage ----------
const K_PLAN = 'drift.lab.plan'
const K_RUNS = 'drift.lab.runs'
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* full or private */ } }
export const loadPlan = () => get(K_PLAN)
export const savePlan = (p) => set(K_PLAN, p)
export const loadRuns = () => get(K_RUNS) || []
export function saveRunRecord(rec) {
  const runs = loadRuns().filter((r) => r.id !== rec.id)
  runs.unshift(rec)
  set(K_RUNS, runs.slice(0, 10))
}
export function newPlan(suite, steps, opts = {}) {
  return { id: Date.now(), suite, steps, idx: 0, startedAt: Date.now(), status: 'running', results: {}, ci: !!opts.ci, stopped: false, device: null }
}
