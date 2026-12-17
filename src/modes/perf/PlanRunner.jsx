import { useEffect, useRef, useState } from 'react'
import { probe } from '../../lib/perf/probe.js'
import { Recorder } from '../../lib/perf/recorder.js'
import { canvasChecks, domChecks, leakCheck, mainCanvas } from '../../lib/perf/detectors.js'
import { compactRun, loadPlan, mmss, savePlan, saveRunRecord, soakDrop, timeLeft, verdict } from '../../lib/perf/plan.js'
import { testById } from '../../lib/perf/index.js'
import { isStill, stepKey, stepUrl } from '../../lib/perf/stepper.js'
import { navigate } from '../../lib/router.js'
import { buildMeta } from '../../lib/perf/meta.js'
import './perf.css'

// Runs one step of the plan on this page, stores its result, then loads the next step's page
// (or goes back to /perf with the finished report). Stop still produces a report.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let done = false

async function readBattery() {
  try { const b = await navigator.getBattery?.(); return b ? { level: Math.round(b.level * 100), charging: b.charging } : null } catch { return null }
}

async function leakCycles(rec) {
  const back = window.location.pathname + window.location.search
  const snaps = []
  for (let i = 0; i < 2; i++) {
    navigate('/'); await sleep(1500)
    navigate(back); await sleep(3000)
    snaps.push(rec.inst.snapshot().gl)
    snaps[i].listeners = rec.inst.snapshot().listeners
  }
  return [leakCheck(snaps[0], snaps[1])]
}

async function finishStep(plan, step, rec, reason) {
  if (done) return
  done = true
  const t = testById(step.testId)
  const sum = rec ? rec.summary(Math.max(1, rec.elapsed())) : {}
  let visual = []
  try {
    if (step.kind === 'leak' && reason === 'done') visual = await leakCycles(rec)
    else if (reason === 'done') {
      visual = [...canvasChecks({ thumbs: rec.rawThumbs, still: isStill(t) }), ...domChecks({ thumb: rec.rawThumbs.at(-1) })]
    }
  } catch (e) { visual = [{ name: 'Visual checks', pass: false, detail: `checker crashed: ${e.message}` }] }
  const c = mainCanvas()
  const res = { ...sum, name: step.kind === 'ab' ? `${t.name} [${step.variant}]` : step.kind === 'heat' ? `${t.name} (heat soak)` : step.kind === 'leak' ? `${t.name} (leak check)` : t.name, kind: step.kind, variant: step.variant, plannedSec: step.sec, reason, visual, pixels: c ? c.width * c.height : null, route: t.route }
  if (step.kind === 'leak') { res.frames = 0; res.lab = rec.inst.snapshot() }
  if (step.kind === 'heat') res.soak = soakDrop(sum.sliceFps, 5)
  res.verdict = verdict(res, t.budget, { ci: !!plan.ci })
  const p = loadPlan() || plan
  p.results[stepKey(step)] = res
  probe.rec = null; probe.autoPan = false
  try { await t.teardown?.({}) } catch { /* ignore */ }
  rec?.dispose()
  if (reason === 'stopped') { p.status = 'stopped'; p.stopped = true } else { p.idx += 1; if (p.idx >= p.steps.length) p.status = 'done' }
  if (p.status !== 'running') {
    p.finishedAt = Date.now()
    p.batteryEnd = await readBattery()
    saveRunRecord(compactRun(p, buildMeta(p.device)))
  }
  p.steps[p.idx] && (p.steps[p.idx].started = false)
  savePlan(p)
  window.location.assign(p.status === 'running' ? stepUrl(p.steps[p.idx], p.idx) : '/perf')
}

export default function PlanRunner() {
  const [ctx] = useState(() => {
    done = false
    const plan = loadPlan()
    const step = plan.steps[plan.idx]
    if (step.started) return { plan, step, interrupted: true } // the page was reloaded mid-step
    step.started = true
    savePlan(plan)
    const rec = new Recorder({ sliceSec: step.kind === 'heat' ? 5 : 30 })
    probe.rec = rec // attached during render so the scene's first frame is seen
    probe.autoPan = !!testById(step.testId)?.pan
    return { plan, step, rec }
  })
  const label = useRef(null)

  useEffect(() => {
    const { plan, step, rec, interrupted } = ctx
    if (interrupted) { finishStep(plan, step, null, 'interrupted'); return }
    const t = testById(step.testId)
    const t0 = performance.now()
    let measured = false, setupDone = false, thumbsDone = false, ended = false
    let lock = null
    const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed */ } }
    keepAwake()
    const onVis = () => { if (!document.hidden && !done) keepAwake() }
    document.addEventListener('visibilitychange', onVis)
    const click = (sel) => {
      const el = document.querySelector(sel)
      if (!el) return false
      for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true }))
      el.click()
      return true
    }
    const id = setInterval(() => {
      if (done || ended) return
      const el = (performance.now() - t0) / 1000
      if (!measured && el >= step.warm) { measured = true; rec.resetMetrics() }
      const m = measured ? rec.elapsed() : 0
      const left = timeLeft(plan.steps, plan.idx, measured ? m + step.warm : el)
      if (label.current) label.current.textContent = `${plan.idx + 1}/${plan.steps.length} · ${mmss(left)} left · ${measured ? t.name : 'warming up'}`
      if (!measured) return
      if (!setupDone && m >= 1.5) { setupDone = true; try { t.setup?.({ click }) } catch { /* the test's problem, shown as no-op */ } }
      if (measured && m >= 0.5) { try { t.run?.({ click, elapsed: m, rec }) } catch { /* ignore */ } }
      if (!thumbsDone && m >= Math.max(step.sec - 2, step.sec * 0.5)) {
        thumbsDone = true
        rec.requestThumbs(3)
        if (isStill(t)) { window.dispatchEvent(new Event('resize')); setTimeout(() => window.dispatchEvent(new Event('resize')), 250); setTimeout(() => window.dispatchEvent(new Event('resize')), 500) }
      }
      if (m >= step.sec) { ended = true; clearInterval(id); finishStep(plan, step, rec, 'done') }
    }, 250)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); lock?.release?.() }
  }, [ctx])

  if (ctx.interrupted) return null
  const stop = () => finishStep(ctx.plan, ctx.step, ctx.rec, 'stopped')
  return (
    <div className="perf-pill glass t-mono" role="status">
      <span ref={label}>{ctx.plan.idx + 1}/{ctx.plan.steps.length} · starting…</span>
      {ctx.step.kind === 'heat' && <span className="perf-leave">leave it alone</span>}
      <button onClick={stop} aria-label="Stop test run">Stop</button>
    </div>
  )
}
