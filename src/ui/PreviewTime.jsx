import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { now as clockNow, setOffset, getOffset } from '../lib/astro/clock.js'
import { solarAt } from '../lib/conditions/solar.js'
import { clock12 } from '../lib/conditions/util.js'
import { dayPlan } from '../lib/astro/dayplan.js'
import '../modes/view/view.css'

/**
 * "Preview time": moves the whole app's clock through one local day of a world, so the Sun, moons, planets and stars all go
 * to where they really will be. Leaving the scene always goes back to live.
 * `apply(mark)` is called (at most once a frame) whenever the moment changes, so the scene can redraw at once; mark is
 * 'sunrise', 'sunset'… when one of those buttons was tapped, so the scene can turn to the Sun.
 */
export function usePreview(world, lat, lon, apply) {
  const [open, setOpen] = useState(false)
  const [offset, setOff] = useState(0)
  const [plan, setPlan] = useState(null)
  const applyRef = useRef(apply), raf = useRef(0)
  applyRef.current = apply
  const set = useCallback((ms, mark) => {
    setOffset(ms)
    setOff(ms)
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => applyRef.current?.(mark))
  }, [])
  const live = useCallback(() => set(0), [set])
  const show = useCallback(() => { setPlan(dayPlan(world, lat, lon, new Date(clockNow().getTime() - getOffset()))); setOpen(true) }, [world, lat, lon])
  const close = useCallback(() => setOpen(false), [])
  useEffect(() => () => { cancelAnimationFrame(raf.current); setOffset(0) }, [world])
  return useMemo(() => ({ world, lat, lon, open, offset, plan, set, live, show, close, on: offset !== 0 }), [world, lat, lon, open, offset, plan, set, live, show, close])
}

const NAMES = [['sunrise', 'Sunrise'], ['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']]
const when = (ms) => { const a = Math.abs(ms) / 3.6e6, t = a < 1 ? `${Math.max(1, Math.round(a * 60))} min` : a < 48 ? `${Math.round(a)} h` : `${Math.round(a / 24)} days`; return ms > 0 ? `in ${t}` : `${t} ago` }

/** The slider itself: sits on top of the bottom readout, so the scene stays in view. */
export function PreviewBar({ p, time }) {
  if (!p.open || !p.plan) return p.on ? <div className="pv-row"><span className="t-mono">Preview, not live</span><button className="v-chip" onClick={p.live}>Back to live</button></div> : null
  const { start, dayMs, marks, polar } = p.plan
  const live = clockNow().getTime() - getOffset(), at = live + p.offset
  const to = (t, mark) => p.set(t - live, mark)
  const text = time ?? clock12(solarAt(p.world, p.lat, p.lon, new Date(at))?.hours ?? 0)
  return (
    <div className="v-scrub pv" role="group" aria-label="Preview time">
      <div className="pv-row"><span className="t-mono">{text} there <span className="v-dot">·</span> {p.on ? when(p.offset) : 'live'}</span>
        <span className="pv-btns">{p.on && <button className="v-chip" onClick={p.live}>Back to live</button>}<button className="v-chip pv-x" onClick={p.close} aria-label="Hide the time slider">Hide</button></span></div>
      <input type="range" min={0} max={1} step={0.001} value={Math.min(1, Math.max(0, (at - start) / dayMs))} onChange={(e) => to(start + Number(e.target.value) * dayMs)} aria-label="Time of day" aria-valuetext={text} />
      <div className="pv-marks">{NAMES.map(([k, n]) => <button key={k} className="pv-mark" disabled={marks[k] == null} onClick={() => to(marks[k], k)}>{n}</button>)}</div>
      {polar && <div className="pv-note">{polar === 'night' ? 'The Sun does not rise here in this season.' : 'The Sun does not set here in this season.'}</div>}
    </div>
  )
}
export const PreviewRow = ({ p, onOpen }) => (
  <div className="m-row"><span><b>Preview time</b><small>See sunrise, day, sunset or night now</small></span><button className="seg-btn" onClick={() => { p.show(); onOpen?.() }}>Open</button></div>
)
