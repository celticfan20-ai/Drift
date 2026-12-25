import { useEffect } from 'react'
import { navigate } from '../../lib/router.js'
import { loadReport, stopRun, useRun } from '../../lib/perf/run.js'
import './perf.css'

// Lives once at the top of the app: the progress bar and Stop button while a test is running, nothing otherwise.
export default function Runner() {
  const s = useRun()
  useEffect(() => { if (!s && loadReport()?.status === 'running') navigate('/perf') }, []) // eslint-disable-line react-hooks/exhaustive-deps -- the app closed or crashed in the middle of a test: back to the tester, which can carry on
  if (!s) return null
  return (
    <div className="quick-bar glass t-mono" role="status">
      <div className="quick-row"><span>{s.label}{s.left > 0 ? ` · about ${s.left} min left` : ''}</span><button onClick={stopRun} aria-label="Stop test">Stop</button></div>
      <progress max={s.n} value={s.i} aria-label="Test progress" />
    </div>
  )
}
