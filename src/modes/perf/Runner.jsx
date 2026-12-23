import { stopRun, useRun } from '../../lib/perf/run.js'
import './perf.css'

// Lives once at the top of the app: the progress bar and Stop button while a test is running, nothing otherwise.
export default function Runner() {
  const s = useRun()
  if (!s) return null
  return (
    <div className="quick-bar glass t-mono" role="status">
      <div className="quick-row"><span>{s.label}</span><button onClick={stopRun} aria-label="Stop test">Stop</button></div>
      <progress max={s.n} value={s.i} aria-label="Test progress" />
    </div>
  )
}
