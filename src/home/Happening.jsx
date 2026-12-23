import { useEffect, useRef, useState } from 'react'
import { navigate } from '../lib/router.js'
import { now } from '../lib/astro/clock.js'
import { lastLocation } from '../lib/astro/location.js'
import { happening, until } from '../lib/astro/happening.js'
import { loadTrack } from '../modes/watch/issData.js'
import { IconArrow } from '../ui/Icons.jsx'

/** A time in the reader's own zone, with the day when it is not today. */
export function localTime(d, ref) {
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return d.toDateString() === ref.toDateString() ? t : `${d.toLocaleDateString([], { weekday: 'short' })} ${t}`
}
const line = (e, t) => (e.always ? e.note : e.active ? `Now, until ${localTime(e.end, t)}` : `${localTime(e.start, t)}, ${until(e.start - t)}${e.estimate ? ', estimate' : ''}`)

/** Home's "Happening now": real events only, worked out on this phone from where things are. */
export default function Happening() {
  const [list, setList] = useState(null), [t, setT] = useState(now), iss = useRef(null)
  useEffect(() => {
    let live = true
    const work = () => { if (!live) return; const d = now(); setT(d); setList(happening(d, { ...iss.current, here: lastLocation() })) }
    const first = setTimeout(work, 120)
    loadTrack(now().getTime()).then((r) => { iss.current = { track: r.track, estimate: r.source !== 'nasa' }; work() }).catch(() => { /* no track: no station line */ })
    let n = 0
    const id = setInterval(() => { if (document.hidden) return; if (++n % 5 === 0) work(); else setT(now()) }, 60000)
    const back = () => { if (!document.hidden) work() }
    document.addEventListener('visibilitychange', back)
    return () => { live = false; clearTimeout(first); clearInterval(id); document.removeEventListener('visibilitychange', back) }
  }, [])
  // an entry that has just passed disappears at once, even between two calculations
  const rows = list?.filter((e) => e.always || (e.active ? e.end > t : e.end ? e.end > t : e.start > t)).map((e) => (!e.always && !e.active && e.start <= t ? { ...e, active: true } : e))
  return (
    <section className="hn" aria-label="Happening now">
      <div className="hn-head"><h2 className="t-display">Happening now</h2><span className="t-mono">Computed, your time</span></div>
      <ul className="hn-list" aria-busy={!rows}>
        {rows ? rows.map((e) => (
          <li key={e.id}>
            <button className="hn-row" onClick={() => navigate(e.path)} aria-label={`${e.title}. ${line(e, t)}. ${e.action || 'Watch'}`}>
              <span className={`hn-dot${e.active ? ' on' : ''}`} aria-hidden="true" />
              <span className="hn-text"><span className="hn-title">{e.title}</span><span className="hn-line t-mono">{line(e, t)}</span></span>
              {e.action ? <span className="hn-go">{e.action}</span> : <IconArrow />}
            </button>
          </li>
        )) : [0, 1, 2, 3].map((i) => <li key={i} className="hn-wait" />)}
      </ul>
    </section>
  )
}
