import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GlobeScene } from './GlobeScene.js'
import { WORLDS, WORLD_ORDER, getWorld } from './worlds.js'
import { sunDirection, approxMoonSun, subSolar, localSolarHours, angDist } from './geo.js'
import { IconBack, IconInfo, IconSound } from '../../ui/Icons.jsx'
import { MusicButton } from '../../ui/MusicButton.jsx'

import { useSound } from '../../audio/useSound.jsx'
import { IconButton } from '../../ui/Chrome.jsx'
import { navigate } from '../../lib/router.js'
import { now } from '../../lib/astro/index.js'
import './globe.css'

const IconPlay = ({ stop, ...p }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...p}>{stop ? <rect x="7" y="7" width="10" height="10" rx="1.5" /> : <path d="M8.5 6.5v11l9-5.5z" />}</svg>
const IconSearch = (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" {...p}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.2-4.2" /></svg>
const IconCompass = ({ deg = 0, ...p }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="8.5" /><g style={{ transform: `rotate(${deg}deg)`, transformOrigin: '12px 12px' }}><path d="M12 5.5 14.4 12H9.6z" fill="currentColor" /></g></svg>
const IconFacts = (p) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" {...p}><path d="M5 7h14M5 12h14M5 17h9" /></svg>

const DISC = {
  mars: 'radial-gradient(circle at 35% 30%, #e7a77c, #a4492b 60%, #4b1d12)', moon: 'radial-gradient(circle at 35% 30%, #e9e7e1, #8c8a86 60%, #3b3b3d)',
  venus: 'radial-gradient(circle at 35% 30%, #fff0c0, #d9a441 60%, #6b4416)', mercury: 'radial-gradient(circle at 35% 30%, #cfc7bd, #7c746c 60%, #353230)',
  io: 'radial-gradient(circle at 35% 30%, #fff1a6, #d8b13a 55%, #7a3d17)', europa: 'radial-gradient(circle at 35% 30%, #f4efe6, #b9a994 60%, #5c4b3b)',
  titan: 'radial-gradient(circle at 35% 30%, #f2b45f, #c87520 60%, #5a2f0c)', jupiter: 'radial-gradient(circle at 35% 30%, #f3e2c6, #c9966a 55%, #6a4326)',
  saturn: 'radial-gradient(circle at 35% 30%, #f5e6b8, #cfae6d 60%, #75592b)',
}

function fmtKm(km) {
  if (km >= 100) return `${Math.round(km).toLocaleString('en-US')} km`
  if (km >= 10) return `${km.toFixed(0)} km`
  return `${km.toFixed(1)} km`
}
const fmtLat = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`
const fmtLon = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`
const fmtClock = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

function sunInfo(world, date) {
  const s = world.sunBody ? sunDirection(world.sunBody, date) : approxMoonSun(world.orbitDays, date)
  return { sub: subSolar(s), approx: !world.sunBody }
}

export default function GlobeMode({ bodyId }) {
  const id = getWorld(bodyId) ? bodyId : 'mars'
  const world = WORLDS[id]
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const pinEls = useRef({})
  const hudRef = useRef(null)
  const debugRef = useRef(null)
  const debug = typeof location !== 'undefined' && /[?&]debug/.test(location.search)
  const compassRef = useRef(null)
  const [pin, setPin] = useState(null)
  const [sheet, setSheet] = useState(null) // 'facts' | 'about'
  const [status, setStatus] = useState({})
  const [exag, setExag] = useState(2)
  const [canDive, setCanDive] = useState(false)
  const diveRef = useRef(false)
  const [search, setSearch] = useState(null)
  const [tour, setTour] = useState(null) // { caption, title }
  const [facts, setFacts] = useState(null)
  const [ui, setUi] = useState(true)
  const tourToken = useRef(0)
  // ambient sound reuses the Mars wind scape (only Mars has a scape of its own); silent elsewhere
  const soundState = useMemo(() => ({ sunAlt: 12 }), [])
  const getListener = useCallback(() => ({ fwd: [1, 0, 0], up: [0, 1, 0] }), [])
  const snd = useSound({ scape: 'mars', state: soundState, getListener })
  useEffect(() => { if (id !== 'mars' && snd.on) snd.stopQuiet() }, [id, snd])
  const labelRank = useRef(1)

  // scene lifecycle: one renderer for the page, worlds swapped inside it
  useEffect(() => {
    const scene = new GlobeScene(canvasRef.current, {
      onStatus: (s) => setStatus((o) => ({ ...o, ...s })),
      onFrame: (sc) => {
        const L = sc.cam.L
        labelRank.current = L > 1.5 ? 1 : L > 0.6 ? 2 : 3
        const w = sc.world
        const dv = !!w.jupiter && L < 0.9
        if (dv !== diveRef.current) { diveRef.current = dv; setCanDive(dv) }
        for (const p of w.pins) {
          const el = pinEls.current[p.id]
          if (!el) continue
          const q = sc.project(p.lat, p.lon)
          el.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0)`
          const ok = q.facing && q.y > sc.H * 0.2 && q.y < sc.H - 130 // keep pins clear of the title and the world picker
          el.style.opacity = ok ? '1' : '0'
          el.style.pointerEvents = ok ? 'auto' : 'none'
          el.classList.toggle('lab', p.rank <= labelRank.current)
          el.classList.toggle('flip', q.x > sc.W * 0.58)
        }
        if (hudRef.current) hudRef.current.textContent = `${fmtKm(sc.altitudeKm)} above the surface · ${fmtLat(sc.cam.lat)} ${fmtLon(sc.cam.lon)}`
        if (compassRef.current) compassRef.current.style.transform = `rotate(${(sc.cam.heading * 180) / Math.PI}deg)`
      },
    })
    if (debug) {
      scene._debug = () => {
        const el = debugRef.current
        if (!el) return
        const vv = window.visualViewport, r = (q) => document.querySelector(q)?.getBoundingClientRect()
        const st = r('.globe-stage'), gl = r('.globe'), wl = r('.globe-worlds')
        el.textContent = `inner ${innerWidth}x${innerHeight}\nvv ${vv ? Math.round(vv.width) + 'x' + Math.round(vv.height) : '-'}\nscreen ${screen.width}x${screen.height}\nstandalone ${navigator.standalone === true}\nglobe-h ${document.documentElement.style.getPropertyValue('--globe-h') || 'auto'}\nstage ${st && Math.round(st.height)}  ui ${gl && Math.round(gl.height)}\npicker bottom ${wl && Math.round(wl.bottom)}`
      }
      scene._debug()
    }
    sceneRef.current = scene
    window.__globe = scene // debug / screenshots
    return () => { tourToken.current++; scene.dispose(); sceneRef.current = null; delete window.__globe }
  }, [])

  useEffect(() => {
    const sc = sceneRef.current
    if (!sc) return
    setPin(null); setTour(null); setStatus({}); setSheet(null); tourToken.current++
    sc.setWorld(world)
    sc.setDate(now())
    // open facing the lit side, a little past noon, so the terminator is in view
    sc.cam = { ...sc.cam, lon: sunInfo(world, now()).sub.lon + 32, lat: world.rings ? 20 : 14 }
    const q = new URLSearchParams(window.location.search)
    if (q.has('lat')) sc.cam = { ...sc.cam, lat: +q.get('lat'), lon: +q.get('lon') || 0, L: +q.get('L') || sc.cam.L }
    if (q.has('exag')) { setExag(+q.get('exag')); sc.setExaggeration(+q.get('exag')) }
    sc.invalidate()
  }, [world])

  // refresh the Sun every minute (terminator creeps), only while visible
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) sceneRef.current?.setDate(now()) }, 60000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => { sceneRef.current?.setExaggeration(exag) }, [exag, world])

  // ---- gestures
  const ptr = useRef(new Map())
  const g = useRef({ moved: false, t0: 0, lastTap: 0, lastTapPos: [0, 0], v: [0, 0], last: [0, 0, 0], pinch: null })
  const cancelTour = useCallback(() => { tourToken.current++; setTour(null) }, [])
  const flyToPin = useCallback((p, opts = {}) => {
    const sc = sceneRef.current
    const L = opts.L ?? Math.max(sc.minL * 1.6, world.noSurface ? 1.6 : 0.5)
    return sc.flyTo({ lat: p.lat, lon: p.lon, L, tilt: opts.tilt ?? 0, heading: 0 }, opts.ms ?? 2600)
  }, [world])

  const onDown = (e) => {
    const sc = sceneRef.current
    e.currentTarget.setPointerCapture?.(e.pointerId)
    ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    sc.cancelFlight(); sc.setVelocity(0, 0)
    if (tourToken.current && tour) cancelTour()
    const s = g.current
    s.moved = false; s.t0 = performance.now(); s.v = [0, 0]; s.last = [e.clientX, e.clientY, performance.now()]
    if (ptr.current.size === 2) { const [a, b] = [...ptr.current.values()]; s.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), cy: (a.y + b.y) / 2 }; s.moved = true }
  }
  const onMove = (e) => {
    const sc = sceneRef.current, s = g.current
    const p = ptr.current.get(e.pointerId)
    if (!p) return
    if (ptr.current.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      if (!s.moved && Math.hypot(e.clientX - s.last[0], e.clientY - s.last[1]) < 5) return
      s.moved = true
      sc.panBy(dx, dy)
      const t = performance.now(), dt = Math.max((t - s.last[2]) / 1000, 0.008)
      s.v = [s.v[0] * 0.6 + (dx / dt) * 0.4, s.v[1] * 0.6 + (dy / dt) * 0.4]
      s.last = [e.clientX, e.clientY, t]
      p.x = e.clientX; p.y = e.clientY
      setPin((o) => (o ? null : o))
    } else if (ptr.current.size === 2 && s.pinch) {
      p.x = e.clientX; p.y = e.clientY
      const [a, b] = [...ptr.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x), cy = (a.y + b.y) / 2
      sc.zoomBy(d / s.pinch.d)
      let da = ang - s.pinch.ang; da = Math.atan2(Math.sin(da), Math.cos(da))
      if (Math.abs(da) < 0.5) sc.twist(da)
      sc.tiltBy(-(cy - s.pinch.cy) * 0.006)
      s.pinch = { d, ang, cy }
    }
  }
  const onUp = (e) => {
    const sc = sceneRef.current, s = g.current
    const wasOne = ptr.current.size === 1
    ptr.current.delete(e.pointerId)
    if (!wasOne) { s.pinch = null; return }
    const t = performance.now()
    if (!s.moved && t - s.t0 < 350) {
      if (t - s.lastTap < 320 && Math.hypot(e.clientX - s.lastTapPos[0], e.clientY - s.lastTapPos[1]) < 40) {
        const hit = sc.pick(e.clientX, e.clientY)
        if (hit) sc.flyTo({ lat: hit.lat, lon: hit.lon, L: Math.max(sc.minL, sc.cam.L * 0.42) }, 900, { arc: 0 })
        s.lastTap = 0
      } else { s.lastTap = t; s.lastTapPos = [e.clientX, e.clientY]; setUi(true) }
    } else if (s.moved && t - s.last[2] < 90) {
      sc.setVelocity(s.v[0], s.v[1])
    }
  }
  useEffect(() => {
    const el = canvasRef.current
    const wheel = (e) => { e.preventDefault(); sceneRef.current?.cancelFlight(); sceneRef.current?.zoomBy(Math.exp(-e.deltaY * 0.0018)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  // ---- pins, search, tour
  const selectPin = (p) => {
    cancelTour()
    setSearch(null)
    flyToPin(p)
    setPin(p)
  }
  const switchWorld = (wid) => {
    if (wid === id) return
    navigate(`/globe/${wid}`)
  }

  const startTour = async () => {
    if (tour) { cancelTour(); sceneRef.current.cancelFlight(); return }
    const token = ++tourToken.current
    setPin(null); setSearch(null); setSheet(null)
    const sc = sceneRef.current
    for (const pid of world.tour) {
      if (tourToken.current !== token) return
      const p = world.pins.find((x) => x.id === pid)
      setTour({ title: p.name, caption: world.tourCaptions[pid] || p.text })
      await flyToPin(p, { ms: 6500, L: world.noSurface ? 1.7 : Math.max(sc.minL * 3, 0.55), tilt: world.noSurface ? 0 : 0.35 })
      if (tourToken.current !== token) return
      await new Promise((r) => setTimeout(r, 7500))
    }
    if (tourToken.current !== token) return
    setTour(null)
    sc.flyTo({ lat: sc.cam.lat * 0.4, L: world.rings ? 6 : 3.9, tilt: 0 }, 5000)
  }

  const beThere = (p) => navigate(p.placeHref || `/view/${p.place}`)
  // Jupiter: dive from the current view into the live Drift mode. The location is a hint, not exact: the
  // Drift sky always has the Great Red Spot to the south, so a view near the spot looks that way, others turn with longitude.
  const dive = () => {
    const sc = sceneRef.current
    if (!sc) return
    const grs = world.pins.find((p) => p.id === 'grs')
    let yaw = -90
    if (grs) {
      const near = Math.abs(((sc.cam.lon - grs.lon + 540) % 360) - 180) < 35 && Math.abs(sc.cam.lat - grs.lat) < 30
      if (!near) yaw = -90 + (((sc.cam.lon - grs.lon + 540) % 360) - 180) * 0.8
    }
    navigate(`/drift?station=1&autostart&yaw=${Math.round(yaw)}`)
  }

  const results = useMemo(() => {
    if (!search) return []
    const q = search.trim().toLowerCase()
    return WORLD_ORDER.flatMap((wid) => WORLDS[wid].pins.map((p) => ({ ...p, world: wid }))).filter((p) => !q || p.name.toLowerCase().includes(q)).sort((a, b) => (a.world === id ? -1 : 0) - (b.world === id ? -1 : 0)).slice(0, 8)
  }, [search, id])

  const openFacts = () => {
    const sc = sceneRef.current
    const info = sunInfo(world, now())
    const au = world.sunBody === 'mars' || true ? world.sunAu : 1
    setFacts({ sub: info.sub, approx: info.approx, lightMin: (au * 8.317).toFixed(1) })
    setSheet('facts')
  }

  const focusTime = () => {
    const sc = sceneRef.current
    if (!sc || !facts) return null
    const lat = pin ? pin.lat : sc.cam.lat, lon = pin ? pin.lon : sc.cam.lon
    return { text: fmtClock(localSolarHours(lon, facts.sub.lon)), where: pin ? pin.name : 'the centre of the view' }
  }

  const noteChip = [status.failed && 'Tiles failed to load: showing the low-resolution map only.', status.pending && 'Texture pending: this is a procedural placeholder, not a real map.', world.note].filter(Boolean).join(' ')

  return (
    <div className={`globe ${ui ? '' : 'quiet'}`} data-world={id}>
      {debug && <pre className="globe-debug" ref={debugRef} />}
      <div className="globe-stage"><canvas ref={canvasRef} className="globe-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} /></div>
      <div className="globe-scrim top" /><div className="globe-scrim bot" />

      <div className="globe-pins" aria-label="Landmarks">
        {world.pins.map((p) => (
          <button key={p.id} ref={(el) => { pinEls.current[p.id] = el }} className={`gpin ${pin?.id === p.id ? 'sel' : ''}`} onClick={() => selectPin(p)} aria-label={p.name}>
            <span className="gpin-dot" /><span className="gpin-label">{p.name}</span>
          </button>
        ))}
      </div>

      <header className="globe-top">
        <div className="globe-title">
          <div className="t-eyebrow">Globe</div>
          <h1 className="globe-name">{world.name}</h1>
          <div className="globe-hud" ref={hudRef} />
        </div>
        <div className="globe-buttons">
          <IconButton label="Back" onClick={() => navigate('/')}><IconBack /></IconButton>
          <IconButton label="Search landmarks" on={search !== null} onClick={() => setSearch(search === null ? '' : null)}><IconSearch /></IconButton>
          <IconButton label={tour ? 'Stop tour' : 'Start tour'} on={!!tour} onClick={startTour}><IconPlay stop={!!tour} /></IconButton>
          <IconButton label="Facts" onClick={openFacts}><IconFacts /></IconButton>
          <IconButton label="North up" onClick={() => sceneRef.current?.northUp()}><IconCompass /></IconButton>
          <MusicButton />
          <IconButton label="About and credits" onClick={() => setSheet('about')}><IconInfo /></IconButton>
        </div>
        {search !== null && (
          <div className="globe-search glass">
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search landmarks on any world" aria-label="Search landmarks" />
            <ul>
              {results.map((p) => (
                <li key={p.world + p.id}><button onClick={() => { if (p.world !== id) { switchWorld(p.world) } else selectPin(p) }}>{p.name}<span>{WORLDS[p.world].name}</span></button></li>
              ))}
              {results.length === 0 && <li className="none">Nothing by that name</li>}
            </ul>
          </div>
        )}
        {noteChip && <div className="globe-note glass">{noteChip}</div>}
      </header>

      {id === 'mars' && snd.supported && !pin && (
        <div className="globe-snd"><IconButton label="Wind sound" on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton></div>
      )}

      {canDive && !pin && !tour && (
        <button className="globe-dive glass" onClick={dive}>Dive in<span>live, inside the clouds</span></button>
      )}

      {world.dem && !pin && !tour && (
        <label className="globe-exag glass">
          <span>Relief ×{exag.toFixed(1)}</span>
          <input type="range" min="1" max="5" step="0.5" value={exag} onChange={(e) => setExag(+e.target.value)} aria-label="Relief exaggeration" />
        </label>
      )}

      {tour && (
        <div className="globe-caption glass" role="status">
          <div className="gc-title t-display">{tour.title}</div>
          <p>{tour.caption}</p>
        </div>
      )}

      {pin && !tour && (
        <div className="globe-card glass">
          <button className="gcard-x" onClick={() => setPin(null)} aria-label="Close">×</button>
          <div className="gcard-title t-display">{pin.name}</div>
          <p className="gcard-text">{pin.text}</p>
          <div className="gcard-num">{pin.num}</div>
          <div className="gcard-meta">{fmtLat(pin.lat)}, {fmtLon(pin.lon)}</div>
          {(pin.place || pin.placeHref) && <button className="gcard-go" onClick={() => beThere(pin)}>Be there</button>}
        </div>
      )}

      <nav className="globe-worlds" aria-label="Worlds">
        {WORLD_ORDER.map((wid) => (
          <button key={wid} className={wid === id ? 'on' : ''} onClick={() => switchWorld(wid)} aria-label={WORLDS[wid].name} aria-current={wid === id}>
            <span className="disc" style={{ background: DISC[wid] }} />
            <span className="wl">{WORLDS[wid].name.replace('The ', '')}</span>
          </button>
        ))}
      </nav>

      {sheet && (
        <div className="globe-sheet-wrap" onClick={() => setSheet(null)}>
          <section className="globe-sheet glass" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={sheet === 'facts' ? `${world.name} facts` : 'About and credits'}>
            <button className="gcard-x" onClick={() => setSheet(null)} aria-label="Close">×</button>
            {sheet === 'facts' && facts && (
              <>
                <h2 className="t-display">{world.name}</h2>
                <dl>
                  {world.facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
                  <div><dt>Sunlight takes</dt><dd>about {facts.lightMin} minutes to arrive{world.sunBody ? '' : ' (approximate)'}</dd></div>
                  {focusTime() && <div><dt>Local solar time</dt><dd>{focusTime().text} at {focusTime().where}{facts.approx ? ' (approximate: lighting here is illustrative)' : ''}</dd></div>}
                </dl>
              </>
            )}
            {sheet === 'about' && (
              <>
                <h2 className="t-display">About this globe</h2>
                <p>{world.credit}</p>
                {world.note && <p>{world.note}</p>}
                <p>Landmark positions are curated from the IAU planetary nomenclature and mission documents. Sun direction and the star field come from the IAU rotation elements of each world (Archinal et al.) and astronomy-engine.</p>
                {world.jupiter && <p>Jupiter's relief is invented: heights are guessed from cloud brightness (bright = high), and the extra cloud layers, their slow sliding and the fine swirls up close are made up to look like cloud decks. Colours and bands are from the Cassini map. The Great Red Spot's position is approximate.</p>}
                <p>On Mars and the Moon the terrain is raised from NASA elevation tiles (true height, multiplied by the Relief slider). The elevation data is coarser than the imagery, so fine detail is shading, not geometry. Other worlds use relief shading only.</p>
                <p className="mute">NASA imagery is in the public domain. Please credit NASA/JPL, USGS and the mission teams named above.</p>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
