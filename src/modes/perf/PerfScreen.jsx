import { useEffect, useMemo, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconBack } from '../../ui/Icons.jsx'
import { IconButton } from '../../ui/Chrome.jsx'
import { getPowerMode, setPowerMode, usePowerMode } from '../../lib/perf/power.js'
import { collectDevice } from '../../lib/perf/device.js'
import { throttleDrop } from '../../lib/perf/stats.js'
import { buildReport, deltaText, throttleVerdict } from '../../lib/perf/report.js'
import {
  TESTS, archiveCurrent, deletePast, loadCurrent, loadPast, newReport, saveCurrent, startRun, testById, testUrl, totalMinutes,
} from '../../lib/perf/session.js'
import './perf.css'

const meta = () => ({
  commit: typeof __COMMIT__ !== 'undefined' ? __COMMIT__ : 'dev', // eslint-disable-line no-undef
  built: typeof __BUILT__ !== 'undefined' ? __BUILT__ : '', // eslint-disable-line no-undef
  power: getPowerMode(),
})
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const f0 = (x) => (x == null ? '–' : Math.round(x))
const f1 = (x) => (x == null ? '–' : x.toFixed(1))

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall back */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch { return false }
}

function Reading({ battery, setBattery, warmth, setWarmth }) {
  return (
    <>
      <label className="perf-field">
        <span>Battery now (%)</span>
        <input type="number" inputMode="numeric" min="0" max="100" placeholder="e.g. 85" value={battery} onChange={(e) => setBattery(e.target.value)} />
      </label>
      <div className="perf-field">
        <span>How warm is the phone?</span>
        <div className="perf-warm" role="group" aria-label="Warmth 1 to 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className={String(warmth) === String(n) ? 'on' : ''} onClick={() => setWarmth(String(n))}>{n}</button>
          ))}
        </div>
        <div className="perf-hint"><span>1 cool</span><span>5 hot</span></div>
      </div>
    </>
  )
}

export default function PerfScreen() {
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const [cur, setCur] = useState(() => loadCurrent())
  const scale = q.get('perfsec') ? Number(q.get('perfsec')) : cur?.perfsec || null // headless runs: seconds per test
  const secOf = (t) => (scale ? scale : t.sec)
  const [battery, setBattery] = useState('')
  const [warmth, setWarmth] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [past, setPast] = useState(() => loadPast())
  const power = usePowerMode()

  const awaiting = cur?.awaiting ? testById(cur.awaiting) : null
  const text = useMemo(() => (cur && Object.keys(cur.results).length ? buildReport(cur, meta()) : ''), [cur])
  const throttle = useMemo(() => (cur ? throttleVerdict(cur.results) : []), [cur])
  const reading = () => ({ battery: battery === '' ? null : Number(battery), warmth: warmth === '' ? null : Number(warmth) })

  // keep the next "before" reading prefilled from the last "after"
  useEffect(() => {
    if (!cur) return
    const last = TESTS.map((t) => cur.results[t.id]?.after).filter(Boolean).at(-1)
    if (last) { setBattery(last.battery ?? ''); setWarmth(last.warmth ?? '') }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (next) => { saveCurrent(next); setCur(next); archiveCurrent(buildReport(next, meta())); setPast(loadPast()) }

  const run = async (t, queue = null, base = cur) => {
    setBusy(true)
    let c = base
    if (!c) { c = newReport(await collectDevice()); saveCurrent(c) }
    if (queue) c = { ...c, queue }
    if (scale) c = { ...c, perfsec: scale }
    saveCurrent(c)
    startRun(t, secOf(t), reading())
    window.location.assign(testUrl(t))
  }
  const runAll = () => run(TESTS[0], TESTS.slice(1).map((t) => t.id))

  const saveAfter = () => {
    const next = { ...cur, results: { ...cur.results, [awaiting.id]: { ...cur.results[awaiting.id], after: reading() } }, awaiting: null }
    persist(next)
  }
  const nextQueued = cur?.queue?.[0] ? testById(cur.queue[0]) : null
  const runNext = () => {
    const id = cur.queue[0]
    const next = { ...cur, queue: cur.queue.slice(1) }
    saveCurrent(next)
    setCur(next)
    run(testById(id), null, next)
  }
  const reset = () => { saveCurrent(null); setCur(null); setMsg('') }

  const copy = async () => setMsg((await copyText(text)) ? 'Copied. Paste it into the chat.' : 'Could not copy. Select the text below and copy it.')
  const share = async () => { try { await navigator.share({ title: 'Drift performance report', text }) } catch { /* cancelled */ } }
  const finished = Object.keys(cur?.results || {}).length > 0

  return (
    <div className="perf">
      <div className="perf-col">
        <div className="perf-bar"><IconButton label="Back" onClick={() => navigate('/')}><IconBack /></IconButton></div>
        <h1 className="t-display">Performance test</h1>
        <p>Measures how hard Drift works your phone, so we can fix the heat. Nothing runs until you press Start.</p>

        {awaiting ? (
          <section className="perf-card glass">
            <h2 className="t-display" style={{ margin: '0 0 12px' }}>{awaiting.name}: done</h2>
            <p>{cur.results[awaiting.id].reason === 'stopped' ? 'You stopped it early.' : 'Finished.'} How is the phone right now?</p>
            <Reading {...{ battery, setBattery, warmth, setWarmth }} />
            <button className="perf-btn big" onClick={saveAfter}>Save</button>
          </section>
        ) : (
          <>
            <section className="perf-card glass">
              <ul className="perf-check">
                <li>Unplugged, at your normal brightness</li>
                <li>About {totalMinutes(scale ? scale / 60 : 1)} minutes for the full run (each test can also run alone)</li>
                <li>Don’t touch the screen during a test: it stays awake by itself</li>
              </ul>
              <Reading {...{ battery, setBattery, warmth, setWarmth }} />
              {nextQueued ? (
                <button className="perf-btn big" disabled={busy} onClick={runNext}>Start next: {nextQueued.name}</button>
              ) : (
                <button className="perf-btn big" disabled={busy} onClick={runAll}>{busy ? 'Starting…' : finished ? 'Run all again' : `Start all tests (~${totalMinutes(scale ? scale / 60 : 1)} min)`}</button>
              )}
            </section>

            <h2 className="t-display">Tests</h2>
            {TESTS.map((t) => {
              const r = cur?.results[t.id]
              return (
                <div key={t.id} className="perf-row">
                  <div>
                    <b>{t.id}. {t.name}</b>
                    <small>{mmss(secOf(t))} · {t.what}</small>
                    {r && <div className="res">{f1(r.avgFps)} fps · 1% low {f1(r.low1Fps)} · p95 {f1(r.p95Ms)} ms</div>}
                  </div>
                  <button className="perf-btn quiet" disabled={busy} onClick={() => run(t)}>{r ? 'Redo' : 'Run'}</button>
                </div>
              )
            })}
          </>
        )}

        {finished && !awaiting && (
          <>
            <h2 className="t-display">Results</h2>
            {throttle.length > 0 && (
              <div className="perf-banner">
                <p><b>The phone looks like it slowed down.</b> {throttle.join('. ')}.</p>
                {power !== 'saver'
                  ? <button className="perf-btn" onClick={() => setPowerMode('saver')}>Turn on Battery saver</button>
                  : <p className="perf-ok">Battery saver is on.</p>}
              </div>
            )}
            <table className="perf-table">
              <thead><tr><th>Test</th><th>fps</th><th>1% low</th><th>p95 ms</th><th>long</th><th>trend</th></tr></thead>
              <tbody>
                {TESTS.filter((t) => cur.results[t.id]).map((t) => {
                  const r = cur.results[t.id]
                  const d = throttleDrop(r.sliceFps)
                  return (
                    <tr key={t.id}>
                      <td>{t.id}. {t.name}</td>
                      <td>{f1(r.avgFps)}</td><td>{f1(r.low1Fps)}</td><td>{f1(r.p95Ms)}</td><td>{r.longFrames}</td>
                      <td className={d > 0.2 ? 'warn' : ''}>{r.sliceFps?.length > 1 ? `${f0(r.sliceFps[0])}→${f0(r.sliceFps.at(-1))}` : '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {TESTS.filter((t) => cur.results[t.id]).map((t) => (
              <p key={t.id} style={{ marginTop: 8, fontSize: 12 }}>{t.id}: {deltaText(cur.results[t.id])}</p>
            ))}
            <div className="perf-actions">
              <button className="perf-btn big" onClick={copy}>Copy report</button>
              {typeof navigator.share === 'function' && <button className="perf-btn quiet" onClick={share}>Share</button>}
              <button className="perf-btn quiet" onClick={reset}>Start a new report</button>
            </div>
            {msg && <p className="perf-ok">{msg}</p>}
            <div className="perf-pre">{text}</div>
          </>
        )}

        {past.length > 0 && (
          <>
            <h2 className="t-display">Past reports</h2>
            {past.map((p) => (
              <div key={p.id} className="perf-row">
                <div><b>{new Date(p.at).toLocaleString()}</b><small>{p.text.split('\n').filter((l) => l.startsWith('---')).length} tests</small></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="perf-btn quiet" onClick={async () => setMsg((await copyText(p.text)) ? 'Copied.' : 'Could not copy.')}>Copy</button>
                  <button className="perf-btn quiet" onClick={() => { deletePast(p.id); setPast(loadPast()) }}>Delete</button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
