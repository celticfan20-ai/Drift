import { useEffect, useMemo, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconBack } from '../../ui/Icons.jsx'
import { IconButton } from '../../ui/Chrome.jsx'
import { collectDevice } from '../../lib/perf/device.js'
import { TESTS } from '../../lib/perf/index.js'
import { SUITE_INFO, buildSteps, diffRuns, loadPlan, loadRuns, mmss, newPlan, planSeconds, savePlan, soakDrop } from '../../lib/perf/plan.js'
import { abTable, buildLabJson, buildLabReport, counts, rows } from '../../lib/perf/labReport.js'
import { buildMeta } from '../../lib/perf/meta.js'
import { stepUrl } from '../../lib/perf/stepper.js'
import { sparkText } from '../../lib/perf/stats.js'
import LegacyPerf from './LegacyPerf.jsx'
import StormCard from './StormCard.jsx'
import './perf.css'

const f1 = (x) => (x == null || Number.isNaN(x) ? '–' : x.toFixed(1))
const SECONDARY = ['quick', 'full', 'heat', 'smoke', 'ab']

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

function FpsPlot({ vals, sec = 5 }) {
  if (!vals?.length) return null
  const W = 320, H = 90, max = Math.max(...vals, 30) * 1.1
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * W},${H - (v / max) * H}`).join(' ')
  return (
    <svg className="perf-plot" viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label={`fps over time, ${f1(vals[0])} to ${f1(vals.at(-1))}`}>
      <line x1="0" x2={W} y1={H - (24 / max) * H} y2={H - (24 / max) * H} className="budget" />
      <polyline points={pts} fill="none" className="line" />
      <text x="0" y={H + 12}>0:00</text>
      <text x={W} y={H + 12} textAnchor="end">{mmss(vals.length * sec)}</text>
    </svg>
  )
}

function Row({ r }) {
  const vis = (r.visual || []).filter((v) => !v.skipped)
  return (
    <details className={`perf-res ${r.level}`}>
      <summary>
        <i className="dot" aria-hidden="true" />
        <span className="nm">{r.name}</span>
        <span className="num">{r.kind === 'leak' ? 'leaks' : r.onDemand ? (r.drawMsAvg != null ? `on-demand · ${f1(r.drawMsAvg)} ms/draw` : 'on-demand · 0 draws') : r.frames ? `${f1(r.avgFps)} fps` : '–'}</span>
      </summary>
      <div className="body">
        {r.reasons.length > 0 && <ul className="why">{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        {r.frames > 0 && (
          <>
            <div className="kv"><span>fps avg / 1% low / 0.1% low</span><b>{f1(r.avgFps)} / {f1(r.low1Fps)} / {f1(r.low01Fps)}</b></div>
            <div className="kv"><span>frame ms p50 / p95 / p99</span><b>{f1(r.p50Ms)} / {f1(r.p95Ms)} / {f1(r.p99Ms)}</b></div>
            <div className="kv"><span>long &gt;50 ms / hitches &gt;100 ms</span><b>{r.longFrames} / {r.hitches}</b></div>
            <div className="kv"><span>draws per second</span><b>{f1(r.drawsPerSec)}</b></div>
            <div className="spark t-mono">{sparkText(r.spark)}</div>
          </>
        )}
        {r.render?.canvas && <div className="kv"><span>render</span><b>pr {r.render.pixelRatio} · {r.render.canvas}{r.render.tier != null ? ` · tier ${r.render.tier}` : ''}</b></div>}
        {r.lab?.gl && <div className="kv"><span>WebGL</span><b>tex {r.lab.gl.live?.Texture} ({r.lab.gl.texMB} MB) · lost {r.lab.gl.lost}</b></div>}
        {vis.map((v, i) => <div key={i} className={`vis ${v.pass ? 'p' : 'f'}`}>{v.pass ? '✓' : '✕'} {v.name}: {v.detail}</div>)}
        {(r.lab?.errors || []).slice(0, 5).map((e, i) => <div key={i} className="vis f">{e.kind}: {e.msg}</div>)}
      </div>
    </details>
  )
}

function Results({ plan, runs }) {
  const [msg, setMsg] = useState('')
  const meta = buildMeta(plan.device)
  const rs = useMemo(() => rows(plan), [plan])
  const c = counts(rs)
  const [prev, cur] = [runs.find((r) => r.id !== plan.id && r.suite === plan.suite), runs.find((r) => r.id === plan.id)]
  const diffs = diffRuns(prev, cur)
  const text = useMemo(() => buildLabReport(plan, meta, { prevRun: prev, curRun: cur }), [plan]) // eslint-disable-line react-hooks/exhaustive-deps
  const heat = rs.find((r) => r.kind === 'heat')
  const ab = abTable(plan)
  const soak = heat && (heat.soak || soakDrop(heat.sliceFps, 5))
  const copy = async (t, ok) => setMsg((await copyText(t)) ? ok : 'Could not copy. Select the text below and copy it.')
  const share = async () => { try { await navigator.share({ title: 'Drift perf lab report', text }) } catch { /* cancelled */ } }
  return (
    <>
      <section className="perf-card glass perf-summary">
        <h2 className="t-display" style={{ margin: 0 }}>{plan.stopped ? 'Stopped early' : 'Finished'} · {SUITE_INFO[plan.suite]?.label}</h2>
        <div className="lights" role="group" aria-label="Verdict counts">
          <span className="red"><b>{c.red}</b> red</span><span className="amber"><b>{c.amber}</b> amber</span><span className="green"><b>{c.green}</b> ok</span>
        </div>
        <button className="perf-btn big" onClick={() => copy(text, 'Report copied. Paste it into the chat.')}>Copy report</button>
        <div className="perf-two">
          <button className="perf-btn quiet" onClick={() => copy(buildLabJson(plan, meta), 'JSON copied.')}>Copy JSON</button>
          {typeof navigator.share === 'function' && <button className="perf-btn quiet" onClick={share}>Share</button>}
        </div>
        {msg && <p className="perf-ok">{msg}</p>}
      </section>

      {diffs.length > 0 && (
        <section className="perf-card glass">
          <h2 className="t-display" style={{ margin: '0 0 8px' }}>Since the last {plan.suite} run</h2>
          {diffs.map((d) => <p key={d.id} className={d.better ? 'perf-ok' : 'perf-bad'} style={{ margin: '2px 0' }}>{d.text}</p>)}
        </section>
      )}

      {heat && (
        <section className="perf-card glass">
          <h2 className="t-display" style={{ margin: '0 0 8px' }}>Heat soak</h2>
          <FpsPlot vals={heat.sliceFps} />
          <p>{soak ? `Minute 1: ${f1(soak.first)} fps → last minute: ${f1(soak.last)} fps (${soak.dropPct > 0 ? '−' : '+'}${Math.abs(soak.dropPct)}%).` : 'Too short to compare minute 1 with the last minute.'} Tier changes: {heat.tiers?.length || 'none'}.</p>
        </section>
      )}

      {ab && (
        <section className="perf-card glass">
          <h2 className="t-display" style={{ margin: '0 0 8px' }}>Tier A/B</h2>
          <table className="perf-table">
            <thead><tr><th>Tier</th><th>fps</th><th>1% low</th><th>heat risk*</th></tr></thead>
            <tbody>{ab.map((r) => <tr key={r.id}><td>{r.id}</td><td>{f1(r.avg)}</td><td>{f1(r.low1)}</td><td className={r.riskLabel === 'high' ? 'warn' : ''}>{r.riskLabel} ({r.risk})</td></tr>)}</tbody>
          </table>
          <p style={{ fontSize: 12 }}>*estimate: draws per second × canvas pixels, relative to the hottest tier. Not a temperature.</p>
        </section>
      )}

      <h2 className="t-display">Checks, worst first</h2>
      {rs.map((r) => <Row key={r.key} r={r} />)}
    </>
  )
}

export default function PerfScreen() {
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const [plan, setPlan] = useState(() => loadPlan())
  const [runs] = useState(() => loadRuns())
  const [ready, setReady] = useState(null) // suite waiting for "leave the phone alone" confirmation
  const [heatMin, setHeatMin] = useState(10)
  const [heatTest, setHeatTest] = useState('')
  const [busy, setBusy] = useState(false)
  const [showLegacy, setShowLegacy] = useState(false)

  const start = async (suite, ci = false) => {
    setBusy(true)
    const steps = buildSteps(suite, TESTS, { ci, heatMin, heatTest: heatTest || undefined })
    if (!steps.length) { setBusy(false); return }
    const p = newPlan(suite, steps, { ci })
    p.device = await collectDevice()
    savePlan(p)
    window.location.assign(stepUrl(steps[0], 0))
  }

  useEffect(() => {
    const a = q.get('autorun')
    if (a && SUITE_INFO[a] && !(plan?.status === 'running')) start(a, q.get('ci') === '1') // headless / shortcut: no confirmation
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const running = plan?.status === 'running'
  const finished = plan && plan.status !== 'running'
  const discard = () => { savePlan(null); setPlan(null) }
  const minutes = (suite) => Math.round(planSeconds(buildSteps(suite, TESTS, { heatMin })) / 60)

  return (
    <div className="perf" data-lab={plan?.status || 'idle'}>
      <div className="perf-col">
        <div className="perf-bar"><IconButton label="Back" onClick={() => navigate('/')}><IconBack /></IconButton></div>
        <h1 className="t-display">Perf lab</h1>
        <p>Finds bugs and heat problems on this phone and gives you one report to paste. Nothing runs until you press a button.</p>

        {finished && !ready && <Results plan={plan} runs={runs} />}

        {ready ? (
          <section className="perf-card glass perf-ready">
            <div className="leave t-display">Leave the phone alone,<br />unplugged.</div>
            <p>{SUITE_INFO[ready].label}: about {minutes(ready)} min. The screen stays awake by itself. Don’t touch it until the report appears. Stop is always in the corner.</p>
            <button className="perf-btn big" disabled={busy} onClick={() => start(ready)}>{busy ? 'Starting…' : 'Start now'}</button>
            <button className="perf-btn quiet" style={{ marginTop: 8, width: '100%' }} onClick={() => setReady(null)}>Cancel</button>
          </section>
        ) : running ? (
          <section className="perf-card glass">
            <h2 className="t-display" style={{ margin: '0 0 8px' }}>A run was in progress</h2>
            <p>{SUITE_INFO[plan.suite]?.label}: step {plan.idx + 1} of {plan.steps.length}. It was interrupted (page closed or reloaded).</p>
            <button className="perf-btn big" onClick={() => window.location.assign(stepUrl(plan.steps[plan.idx], plan.idx))}>Resume</button>
            <button className="perf-btn quiet" style={{ marginTop: 8, width: '100%' }} onClick={discard}>Discard it</button>
          </section>
        ) : (
          <>
            <button className="perf-btn big everything" onClick={() => setReady('everything')}>
              Test everything<small>smoke → full → 5 min heat soak → tier A/B · ~20 min</small>
            </button>
            <div className="perf-grid">
              {SECONDARY.map((s) => (
                <button key={s} className="perf-btn quiet suite" onClick={() => setReady(s)}>
                  <b>{SUITE_INFO[s].label}</b><small>{s === 'heat' ? `${heatMin} min soak` : SUITE_INFO[s].about}</small>
                </button>
              ))}
            </div>
            <details className="perf-opts">
              <summary>Heat soak options</summary>
              <div className="perf-warm" role="group" aria-label="Soak minutes">
                {[5, 10, 15].map((m) => <button key={m} className={heatMin === m ? 'on' : ''} onClick={() => setHeatMin(m)}>{m} min</button>)}
              </div>
              <label className="perf-field"><span>Scene (default: the heaviest)</span>
                <select value={heatTest} onChange={(e) => setHeatTest(e.target.value)}>
                  <option value="">Heaviest scene</option>
                  {TESTS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            </details>
          </>
        )}

        {runs.length > 0 && !ready && (
          <>
            <h2 className="t-display">Last runs</h2>
            {runs.map((r, i) => {
              const worst = Object.values(r.tests).some((t) => t.level === 'red') ? 'red' : Object.values(r.tests).some((t) => t.level === 'amber') ? 'amber' : 'green'
              const d = diffRuns(runs[i + 1], r)
              return (
                <div key={r.id} className="perf-row">
                  <div>
                    <b><i className={`dot ${worst}`} aria-hidden="true" /> {SUITE_INFO[r.suite]?.label || r.suite}{r.stopped ? ' (stopped)' : ''}</b>
                    <small>{new Date(r.at).toLocaleString()} · {r.commit} · {Object.keys(r.tests).length} tests</small>
                    {d.slice(0, 2).map((x) => <small key={x.id} className={x.better ? 'perf-ok' : 'perf-bad'}>{x.text}</small>)}
                  </div>
                </div>
              )
            })}
          </>
        )}

        {!ready && !running && <StormCard />}

        <details className="perf-opts" open={showLegacy} onToggle={(e) => setShowLegacy(e.currentTarget.open)}>
          <summary>Single tests with battery and warmth readings</summary>
          {showLegacy && <LegacyPerf />}
        </details>
        {plan && !running && <button className="perf-btn quiet" style={{ marginTop: 16 }} onClick={discard}>Clear this report</button>}
      </div>
    </div>
  )
}
