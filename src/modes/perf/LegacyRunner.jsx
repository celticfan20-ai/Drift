import { useEffect, useRef, useState } from 'react'
import { probe } from '../../lib/perf/probe.js'
import { Recorder } from '../../lib/perf/recorder.js'
import { loadCurrent, loadRun, saveCurrent, saveRun, testById } from '../../lib/perf/session.js'
import { usePath } from '../../lib/router.js'
import './perf.css'

// Mounted once at the top of the app. With no test running it renders nothing and holds no
// timers or listeners. During a test it owns the recorder, the timer pill and the Stop button.
let finishing = false
function finish(run, rec, reason) {
  if (finishing) return
  finishing = true
  const t = testById(run.testId)
  const cur = loadCurrent()
  if (cur && t) {
    const sum = rec ? rec.summary() : run.partial || {}
    cur.results[t.id] = { ...sum, name: t.name, plannedSec: run.sec, reason, before: run.before, after: null }
    cur.awaiting = t.id
    saveCurrent(cur)
  }
  saveRun(null)
  probe.rec = null
  probe.autoPan = false
  rec?.dispose()
  window.location.assign('/perf') // a fresh page: frees the scene and any GPU memory
}

export default function LegacyRunner() {
  const path = usePath()
  const [ctx] = useState(() => {
    const run = loadRun()
    if (!run || run.status !== 'running') return null
    if (run.recStarted) return { run, interrupted: true } // the page was reloaded mid-test
    run.recStarted = true
    saveRun(run)
    const rec = new Recorder()
    probe.rec = rec // attached during render, so the scene's very first frame is recorded
    probe.autoPan = !!run.pan
    return { run, rec }
  })
  const label = useRef(null)

  useEffect(() => {
    if (!ctx) return
    if (ctx.interrupted) { finish(ctx.run, null, 'interrupted'); return }
    const { run, rec } = ctx
    let lock = null
    const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen') } catch { /* not allowed */ } }
    keepAwake()
    const onVis = () => {
      if (finishing) return // the page is unloading: don't resurrect the run we just closed
      if (!document.hidden) keepAwake()
      saveRun({ ...run, partial: rec.summary() })
    }
    document.addEventListener('visibilitychange', onVis)
    let n = 0
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((run.endsAt - Date.now()) / 1000))
      if (label.current) label.current.textContent = `${run.testId} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
      if (++n % 15 === 0 && !finishing) saveRun({ ...run, partial: rec.summary() })
      if (left <= 0) { clearInterval(id); finish(run, rec, 'done') }
    }, 1000)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); lock?.release?.() }
  }, [ctx])

  if (!ctx || ctx.interrupted || path === '/perf') return null
  const stop = () => finish(ctx.run, ctx.rec, 'stopped')
  return (
    <div className="perf-pill glass t-mono" role="status">
      <span ref={label}>{ctx.run.testId}</span>
      <button onClick={stop} aria-label="Stop test">Stop</button>
    </div>
  )
}
