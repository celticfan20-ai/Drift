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
const READY_MAX = 75 // seconds to wait for a scene that reports readiness

async function readBattery() {
  try { const b = await navigator.getBattery?.(); return b ? { level: Math.round(b.level * 100), charging: b.charging } : null } catch { return null }
}

async function leakCycles(rec) {
  const back = window.location.pathname + window.location.search
  const snaps = []
  for (let i = 0; i < 2; i++) {
    navigate('/'); await sleep(1500)
    navigate(back); await sleep(3000)
    // textures keep arriving for a while on a slow device: take the reading once the count has stopped moving (up to 10 s more)
    let prev = -1
    for (let k = 0; k < 20; k++) { const n = rec.inst.snapshot().gl.live?.Texture; if (n === prev) break; prev = n; await sleep(500) }
    snaps.push(rec.inst.snapshot().gl)
    snaps[i].listeners = rec.inst.snapshot().listeners
  }
  return [leakCheck(snaps[0], snaps[1])]
}

async function finishStep(plan, step, rec, reason) {
  if (done) return
  done = true
  const t = testById(step.testId)
  rec?.freeze() // numbers cover the measuring window only; the checks below never count
  const sum = rec ? rec.summary(Math.max(1, rec.frozen ?? rec.elapsed())) : {}
  sum.onDemand = t.budget?.fps === 0 && (sum.drawsPerSec || 0) < 5 // draws only when something changes
  if (rec && t.readyWhen) sum.ready = rec.readyAt ?? null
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
  probe.rec = null; probe.autoPan = false; probe.autoZoom = false
  try { await t.teardown?.({}) } catch { /* ignore */ }
  rec?.dispose()
  if (reason === 'stopped') { p.status = 'stopped'; p.stopped = true } else { p.idx += 1; if (p.idx >= p.steps.length) p.status = 'done' }
  if (p.status !== 'running') {
    p.finishedAt = Date.now()
    p.batteryEnd = await readBattery()
    saveRunRecord(compactRun(p, buildMeta(p.device)))
  }
  if (p.steps[p.idx]) p.steps[p.idx].started = false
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
    const tt = testById(step.testId)
    const scripted = step.kind !== 'leak' // a leak check must see the same state on every visit: the scripted drag would load different map tiles each time
    probe.autoPan = scripted && (!!tt?.pan || tt?.script === 'globe')
    probe.autoZoom = scripted && tt?.script === 'globe'
    return { plan, step, rec }
  })
  const label = useRef(null)

  useEffect(() => {
    const { plan, step, rec, interrupted } = ctx
    if (interrupted) { finishStep(plan, step, null, 'interrupted'); return }
    const t = testById(step.testId)
    const t0 = performance.now()
    let measured = false, setupDone = false, thumbsDone = false, ended = false, readyOk = !t.readyWhen || !!plan.ci, frozenAt = 0, nudged = false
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
      // a scene that needs time to get going (the lab's atmosphere precompute) is not measured until it is ready
      if (!measured && el >= step.warm && t.readyWhen && !readyOk) {
        let ok = false
        try { ok = !!t.readyWhen() } catch { /* not ready */ }
        if (ok || el >= READY_MAX) { readyOk = true; rec.readyAt = ok ? Math.round(el) : null; rec.setInfo({ readyAfterSec: ok ? Math.round(el) : null, neverReady: !ok }) } else {
          if (label.current) label.current.textContent = `${plan.idx + 1}/${plan.steps.length} · waiting for ${t.name} to get ready`
          return
        }
      }
      if (!measured && el >= step.warm) { measured = true; rec.resetMetrics() }
      const m = measured ? rec.elapsed() : 0
      const left = timeLeft(plan.steps, plan.idx, measured ? m + step.warm : el)
      if (label.current) label.current.textContent = `${plan.idx + 1}/${plan.steps.length} · ${mmss(left)} left · ${measured ? t.name : 'warming up'}`
      if (!measured) return
      if (!setupDone && m >= 1.5) { setupDone = true; try { t.setup?.({ click }) } catch { /* the test's problem, shown as no-op */ } }
      if (measured && m >= 0.5) { try { t.run?.({ click, elapsed: m, rec }) } catch { /* ignore */ } }
      if (isStill(t) && !nudged && m >= step.sec * 0.4) {
        // on-demand scene: poke it a few times inside the window so there are real draws to time (cost per draw)
        nudged = true
        for (const d of [0, 300, 600]) setTimeout(() => window.dispatchEvent(new Event('resize')), d)
      }
      if (m >= step.sec && !thumbsDone) {
        // measure first, then check: freeze the numbers, and only then read frames back for the visual detectors
        thumbsDone = true
        rec.freeze()
        frozenAt = performance.now()
        rec.requestThumbs(3)
        if (isStill(t)) { window.dispatchEvent(new Event('resize')); setTimeout(() => window.dispatchEvent(new Event('resize')), 250); setTimeout(() => window.dispatchEvent(new Event('resize')), 500) }
      }
      if (thumbsDone && (performance.now() - frozenAt > 1500 || rec.rawThumbs.length >= 3)) { ended = true; clearInterval(id); finishStep(plan, step, rec, 'done') }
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
