import { useState } from 'react'
import { runStorm, lastStorm, IPHONE_N } from '../../lib/perf/storm.js'
import { useErrors, clearErrors } from '../../lib/errors.js'
import { BUILD, buildLabel } from '../../lib/version.js'

// One tap: 150 random screen switches, then a plain-words verdict. Also the list of recent app errors.
export default function StormCard() {
  const [busy, setBusy] = useState(null)
  const [res, setRes] = useState(lastStorm())
  const errs = useErrors()
  const go = async () => {
    setBusy('0')
    const r = await runStorm({ n: IPHONE_N, onProgress: (i, n) => setBusy(`${i}/${n}`) })
    setRes(r); setBusy(null)
  }
  return (
    <section className="perf-card glass">
      <h2 className="t-display" style={{ margin: '0 0 8px' }}>Switch storm</h2>
      <p>Taps through every screen {IPHONE_N} times at random speeds (back, forward, double taps) and checks nothing breaks. Takes 2-3 minutes; it will flicker through the scenes, that is normal.</p>
      <button className="perf-btn big" disabled={!!busy} onClick={go}>{busy ? `Running ${busy}` : 'Run switch storm'}</button>
      {res && (
        <div style={{ marginTop: 10 }}>
          <b className={res.ok ? 'perf-ok' : 'perf-bad'}>{res.ok ? 'PASS' : 'FAIL'}</b> · {res.n} switches · most live GL contexts {res.maxLive} · {res.errors?.length || 0} errors
          {res.failures?.map((f, i) => <small key={i} className="perf-bad" style={{ display: 'block' }}>{f}</small>)}
          <small style={{ display: 'block' }}>{new Date(res.finishedAt).toLocaleString()}</small>
        </div>
      )}
      <h3 className="t-display" style={{ margin: '16px 0 4px', fontSize: 16 }}>Recent errors ({errs.length})</h3>
      <small style={{ display: 'block' }}>{buildLabel(BUILD)}</small>
      {errs.length === 0 ? <small>None since the app opened.</small> : (
        <>
          {errs.slice().reverse().map((e, i) => <small key={i} style={{ display: 'block', wordBreak: 'break-word' }}>{new Date(e.t).toLocaleTimeString()} · {e.source} · {e.name}: {e.message}</small>)}
          <button className="perf-btn quiet" style={{ marginTop: 8 }} onClick={clearErrors}>Clear</button>
        </>
      )}
    </section>
  )
}
