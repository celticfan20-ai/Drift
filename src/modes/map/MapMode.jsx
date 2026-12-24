import { useLayoutEffect, useRef } from 'react'
import { navigate } from '../../lib/router.js'
import { wasAt } from '../../lib/visits.js'
import Screen from '../../ui/layout/Screen.jsx'
import { DEEP, EARTH, WORLDS, everyPlace, mainPath, onMap, placesOf } from './atlas.js'
import Globe from './Globe.jsx'
import './map.css'

/** A map of where you have been: the deep sky where it really lies along the Milky Way, then the worlds outward from the Sun. */
export default function MapMode() {
  const all = everyPlace(), been = all.filter((p) => wasAt(p.path)).length, strip = useRef(null)
  useLayoutEffect(() => { const e = strip.current; if (e) e.scrollLeft = 60 }, [])
  return (
    <Screen className="map" title="Star map" lede={been ? `You have been to ${been} of ${all.length} places.` : `${all.length} places to visit. The ones you open light up here.`} back={{ label: 'Home', onClick: () => navigate('/') }}>
      <h2 className="map-h t-display">Among the stars</h2>
      <div className="map-strip" ref={strip}>
        <div className="map-sky">
          <img src="/home/map.webp" alt="" decoding="async" />
          {DEEP.map((d) => { const [x, y] = onMap(d.ra, d.dec), on = wasAt(d.path); return <button key={d.id} className={`map-dot ${on ? 'on' : ''} ${d.side || 'under'}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }} onClick={() => navigate(d.path)} aria-label={`${d.name}${on ? ', visited' : ''}`}><i /><span>{d.name}</span></button> })}
        </div>
      </div>
      <p className="map-note">The real sky along the Milky Way, brightened. Slide it sideways.</p>
      <h2 className="map-h t-display">Around the Sun</h2>
      <ul className="map-worlds">
        {WORLDS.map((x) => { const p = placesOf(x), n = p.filter((q) => wasAt(q.path)).length; return (
          <li key={x.id}><button className={n ? 'on' : ''} onClick={() => navigate(mainPath(x))} aria-label={`${x.name}, ${n} of ${p.length} visited`}><Globe world={x} size={62} /><b>{x.name}</b><small className="t-mono">{n} of {p.length}</small></button></li>) })}
      </ul>
      <p className="map-note">In order from the Sun outward, with moons after their planets. Not to scale.</p>
      <h2 className="map-h t-display">On and above Earth</h2>
      <ul className="map-earth">
        {EARTH.map((p) => <li key={p.id}><button className={wasAt(p.path) ? 'on' : ''} onClick={() => navigate(p.path)}><img src={`/watch/cards/${p.id}.webp`} alt="" loading="lazy" decoding="async" /><span>{p.name}</span><i /></button></li>)}
      </ul>
      <p className="map-note">What you have visited is remembered only on this phone.</p>
    </Screen>
  )
}
