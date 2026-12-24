import { useEffect, useRef, useState } from 'react'
import { navigate } from '../lib/router.js'
import { now } from '../lib/astro/clock.js'
import { lastLocation, getObserverLocation } from '../lib/astro/location.js'
import { tonight, fists } from '../lib/astro/tonight.js'
import { loadTrack } from '../modes/watch/issData.js'
import { IconArrow } from '../ui/Icons.jsx'

const clock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const day = (n) => (n < 1 ? 'in less than a day' : n < 1.6 ? 'tomorrow night' : `in ${Math.round(n)} days`)
/** A small dial: which way (north at the top), and how high (the middle is straight up). */
function Dial({ az, alt }) {
  const r = (1 - Math.min(90, alt) / 90) * 15, a = az * Math.PI / 180, x = 20 + r * Math.sin(a), y = 20 - r * Math.cos(a)
  return (
    <svg className="tn-dial" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="8.5" className="in" /><path d="M20 1.5v4" /><circle cx={x} cy={y} r="3" className="dot" />
    </svg>
  )
}

/** Home's "Tonight": what to look up for from where you are, when, which way and how high. */
export default function Tonight() {
  const [here, setHere] = useState(lastLocation), [r, setR] = useState(null), [asking, setAsking] = useState(false), iss = useRef({})
  useEffect(() => {
    let live = true
    const work = () => { if (live && !document.hidden) setR(tonight(now(), here, iss.current)) }
    const first = setTimeout(work, 300)
    loadTrack(now().getTime()).then((t) => { iss.current = { track: t.track, estimate: t.source !== 'nasa' }; if (live) setTimeout(work, 400) }).catch(() => { /* no track: no pass */ })
    const id = setInterval(work, 10 * 60000); document.addEventListener('visibilitychange', work)
    return () => { live = false; clearTimeout(first); clearInterval(id); document.removeEventListener('visibilitychange', work) }
  }, [here])
  const ask = () => { setAsking(true); getObserverLocation().then((l) => { setAsking(false); if (!l.isDefault) setHere(l) }) }
  const t = now(), list = r?.list.filter((x) => (x.until || new Date(+x.when + 36e5)) > t)
  return (
    <section className="tn" aria-label="Tonight">
      <div className="hn-head"><h2 className="t-display">Tonight</h2>{here.isDefault ? <button className="tn-place" onClick={ask} disabled={asking}>{asking ? 'Finding you…' : 'Use my location'}</button> : <span className="t-mono">From where you are</span>}</div>
      <ul className="hn-list" aria-busy={!r}>
        {!r && [0, 1, 2].map((i) => <li key={i} className="hn-wait" />)}
        {list?.map((x) => (
          <li key={x.id}>
            <button className="tn-row" onClick={() => navigate(x.path)} aria-label={`${x.name}, ${clock(x.when)}, ${fists(x.alt)} in the ${x.dir}. ${x.note}. See it`}>
              <Dial az={x.az} alt={x.alt} />
              <span className="hn-text">
                <span className="hn-title">{x.name}</span>
                <span className="hn-line t-mono">{x.when - t < 6e4 ? 'Now' : clock(x.when)}{x.until ? ` to ${clock(x.until)}` : ''} · {x.dir}, {Math.round(x.alt)}° up{x.estimate ? ' · estimate' : ''}</span>
                <span className="tn-note">{x.note}.</span>
              </span>
              <span className="hn-go">See it</span>
            </button>
          </li>
        ))}
        {r && !r.night && <li className="tn-none">It does not get dark where you are tonight.</li>}
        {r?.night && !list.length && <li className="tn-none">Nothing bright is well placed tonight. The stars still are.</li>}
        <li><button className="tn-sky" onClick={() => navigate('/watch/sky')}>Your whole sky <IconArrow /></button></li>
      </ul>
      <p className="tn-foot">{here.isDefault ? 'Worked out for Long Island, NY. ' : ''}10° is a fist at arm’s length. Clouds are not checked.{r?.next ? ` Next meteor shower: the ${r.next.name}, ${day(r.next.days)}.` : ''}</p>
    </section>
  )
}
