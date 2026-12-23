import { useEffect, useMemo, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconBack } from '../../ui/Icons.jsx'
import { IconButton } from '../../ui/Chrome.jsx'
import { scenes } from '../../appRoutes.js'
import { headline, problemText, rankProblems, textReport } from '../../lib/perf/checks.js'
import { recoverReport, runHeat, runTest, saveBatteryAfter, useRun } from '../../lib/perf/run.js'
import StormCard from './StormCard.jsx'
import './perf.css'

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

function Report({ report, onChange }) {
  const [msg, setMsg] = useState('')
  const [after, setAfter] = useState('')
  const ranked = rankProblems(report.problems)
  const text = textReport(report)
  return (
    <section className="perf-card glass perf-report">
      <h2 className={`t-display perf-head ${ranked.length ? 'bad' : 'good'}`}>{headline(ranked)}</h2>
      <p className="perf-sub">{report.title}{report.stopped ? ' (stopped early)' : ''} · {report.done}/{report.total} screens in {report.seconds}s · {new Date(report.at).toLocaleString()}</p>
      {report.notes.map((n) => <p key={n} className="perf-sub">{n}</p>)}
      {report.title.startsWith('Heat') && (
        <label className="perf-field"><span>Battery % now</span>
          <input type="number" inputMode="numeric" min="0" max="100" value={after} onChange={(e) => { setAfter(e.target.value); onChange(saveBatteryAfter(report, e.target.value)) }} />
        </label>
      )}
      <button className="perf-btn big" onClick={async () => setMsg((await copyText(text)) ? 'Copied. Paste it to Claude.' : 'Could not copy. Select the text below.')}>Copy report</button>
      {msg && <p className="perf-ok">{msg}</p>}
      <ol className="perf-problems">
        {ranked.map((g) => (
          <li key={problemText(g)} className={`sev${g.sev}`}>
            {g.shot && <img src={g.shot} alt={`Screenshot of ${g.scene}`} />}
            <span>{problemText(g)}</span>
          </li>
        ))}
      </ol>
      <details><summary>Text to be copied</summary><pre className="perf-pre">{text}</pre></details>
    </section>
  )
}

export default function PerfScreen() {
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const running = useRun()
  const [report, setReport] = useState(() => recoverReport())
  const [battery, setBattery] = useState('')
  const all = useMemo(() => scenes('full').filter((s) => s.test === 'scene'), [])
  const [heat, setHeat] = useState(() => all.find((s) => s.heavy)?.path ?? all[0].path)

  useEffect(() => { // headless: /perf?autorun=quick|full&ci=1[&only=a,b]
    const a = q.get('autorun')
    if (a && !window.__testReport) runTest(a, { ci: q.get('ci') === '1', only: q.get('only')?.split(',') })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="perf">
      <div className="perf-col">
        <div className="perf-bar"><IconButton label="Back" onClick={() => navigate('/')}><IconBack /></IconButton></div>
        <h1 className="t-display">Perf lab</h1>
        <p>Opens every screen for a moment and lists what is wrong. Leave the phone alone while it runs.</p>
        <button className="perf-btn big everything" disabled={!!running} onClick={() => runTest('quick')}>
          Quick test<small>{scenes('quick').length} screens · under 3 minutes</small>
        </button>

        {report && report.status === 'done' && <Report key={report.at} report={report} onChange={setReport} />}

        <section className="perf-card glass">
          <h2 className="t-display perf-h2">Heat check</h2>
          <p className="perf-sub">One scene for 5 minutes, phone unplugged. Safari cannot read the battery, so type it in.</p>
          <label className="perf-field"><span>Scene</span>
            <select value={heat} onChange={(e) => setHeat(e.target.value)}>{all.map((s) => <option key={s.path} value={s.path}>{s.name}</option>)}</select>
          </label>
          <label className="perf-field"><span>Battery % now</span>
            <input type="number" inputMode="numeric" min="0" max="100" value={battery} onChange={(e) => setBattery(e.target.value)} />
          </label>
          <button className="perf-btn quiet wide" disabled={!!running || battery === ''} onClick={() => runHeat(heat, battery)}>Start 5-minute heat check</button>
        </section>

        <details className="perf-opts">
          <summary>More</summary>
          <button className="perf-btn quiet wide" disabled={!!running} onClick={() => runTest('full')}>
            Full test<small> · 10 s a scene, about {Math.ceil((scenes('full').length * 7) / 60)} minutes</small>
          </button>
          <StormCard />
        </details>
      </div>
    </div>
  )
}
