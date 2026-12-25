import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCover } from '../../lib/perf/power.js'
import { GlobeScene } from './GlobeScene.js'
import { placeLabels } from './labels.js'
import { WORLDS, WORLD_ORDER, getWorld } from './worlds.js'
import { sunDirection, approxMoonSun, subSolar, localSolarHours, angDist } from './geo.js'
import { IconMore, IconSound } from '../../ui/Icons.jsx'
import { MusicRow } from '../../ui/MusicButton.jsx'

import { useSound } from '../../audio/useSound.jsx'
import { IconButton } from '../../ui/Chrome.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet } from '../../ui/layout/Sheet.jsx'
import { ConditionsCard, ConditionsStrip, marsKeyFor } from '../../ui/ConditionsCard.jsx'
import { navigate } from '../../lib/router.js'
import { now } from '../../lib/astro/index.js'
import { setMusicView } from '../../lib/audio/musicStore.js'
import { jovianEvents, MOONS } from '../../lib/astro/jovian.js'
import { formatDistance, gravityText, L, useUnits } from '../../lib/units.js'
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

const fmtKm = (km) => formatDistance(km)
const fmtLat = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`
const fmtLon = (v) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`
const SPEEDS = [[1, '1×'], [60, '60×'], [600, '600×'], [3600, '3600×']]
const fmtDur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); if (m < 60) return `${m} min`; const h = Math.floor(m / 60); return h < 48 ? `${h} h ${m % 60} min` : `${Math.floor(h / 24)} d ${h % 24} h` }
const EV_NAME = { transit: 'transit', shadow: 'shadow transit' }
const fmtClock = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

function sunInfo(world, date) {
  const s = world.sunBody ? sunDirection(world.sunBody, date) : approxMoonSun(world.orbitDays, date)
  return { sub: subSolar(s), approx: !world.sunBody }
}

export default function GlobeMode({ bodyId }) {
  useUnits()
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
  const [actions, setActions] = useState(false)
  const [tour, setTour] = useState(null) // { caption, title }
  const [facts, setFacts] = useState(null)
  const [ui, setUi] = useState(true)
  const [live, setLive] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [moonCard, setMoonCard] = useState(null)
  const [tele, setTele] = useState(false)
  const moonEls = useRef({})
  const clockRef = useRef(null)
  const evRef = useRef(null)
  const evData = useRef({ from: 0, list: [] })
  const tourToken = useRef(0)
  // ambient sound reuses the Mars wind scape (only Mars has a scape of its own); silent elsewhere
  const soundState = useMemo(() => ({ windMs: 5 }), [])
  const getListener = useCallback(() => ({ fwd: [1, 0, 0], up: [0, 1, 0] }), [])
  const snd = useSound({ scape: 'mars', state: soundState, getListener })
  useEffect(() => { if (id !== 'mars' && snd.on) snd.stopQuiet() }, [id, snd])
  // the music keeps the time of the landmark you opened (else of the world's named site), and Jupiter's running clock unless it races
  useEffect(() => {
    const spot = pin && Number.isFinite(pin.lat) ? { lat: pin.lat, lon: pin.lon } : {}
    setMusicView({ ...spot, now: () => { const sc = sceneRef.current; return sc?.liveOn && sc.speed <= 60 && sc.simMs ? new Date(sc.simMs) : now() } })
    return () => setMusicView(null)
  }, [pin, id])
  const labelRank = useRef(1)

  // the world you are on is always in sight in the picker
  const worldsRef = useRef(null), first = useRef(true)
  useEffect(() => {
    const nav = worldsRef.current, on = nav?.querySelector('.on')
    if (on) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [id])

  // scene lifecycle: one renderer for the page, worlds swapped inside it
  useEffect(() => {
    const scene = new GlobeScene(canvasRef.current, {
      onStatus: (s) => setStatus((o) => ({ ...o, ...s })),
      onTele: (t) => setTele(t),
      onFrame: (sc) => {
        const L = sc.cam.L
        labelRank.current = L > 1.5 ? 1 : L > 0.6 ? 2 : 3
        const w = sc.world
        const dv = !!w.jupiter && L < 0.9
        if (dv !== diveRef.current) { diveRef.current = dv; setCanDive(dv) }
        const seen = []
        for (const p of w.pins) {
          const el = pinEls.current[p.id]
          if (!el) continue
          const pp = sc.pinPos(p)
          const q = sc.project(pp.lat, pp.lon)
          el.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0)`
          const ok = q.facing && q.y > sc.H * 0.2 && q.y < sc.H - 130 // keep pins clear of the title and the world picker
          el.style.opacity = ok ? '1' : '0'
          el.style.pointerEvents = ok ? 'auto' : 'none'
          const lab = p.rank <= labelRank.current
          el.classList.toggle('lab', lab)
          if (ok) seen.push({ el, x: q.x, y: q.y, w: lab ? (el._lw ||= el.querySelector('.gpin-label')?.offsetWidth || 0) : 0, flip: el.classList.contains('flip') })
        }
        placeLabels(seen, sc.W)
        for (const s of seen) s.el.classList.toggle('flip', s.flip)
        if (w.jupiter && sc.moonScr) {
          for (const m of sc.moonScr) {
            const el = moonEls.current[m.id]
            if (!el) continue
            const ok = m.vis && m.y > sc.H * 0.18 && m.y < sc.H - 150
            el.style.transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`
            el.style.opacity = ok ? '1' : '0'
            el.style.pointerEvents = ok ? 'auto' : 'none'
            el.classList.toggle('flip', m.x > sc.W * 0.58)
          }
          if (sc.liveOn && clockRef.current) {
            const t = sc.simMs, d = new Date(t)
            clockRef.current.textContent = d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(sc.speed > 1 ? { second: '2-digit' } : {}) })
            const ed = evData.current
            if (t > ed.from + 48 * 3600000 || t < ed.from - 60000 || !ed.list.length) { ed.from = t; ed.list = jovianEvents(d, 120, { stepMin: 4 }) }
            const nx = ed.list.find((e) => (e.end || e.start) > t)
            if (evRef.current) {
              if (!nx) evRef.current.textContent = 'Next event: none in the next five days'
              else if (nx.start.getTime() <= t) evRef.current.textContent = `${MOONS.find((m) => m.id === nx.moon).name} ${EV_NAME[nx.kind]} under way${nx.end ? ` · ends in ${fmtDur(nx.end - t)}` : ''}`
              else evRef.current.textContent = `Next: ${MOONS.find((m) => m.id === nx.moon).name} ${EV_NAME[nx.kind]} in ${fmtDur(nx.start - t)}`
              evRef.current.dataset.start = nx ? nx.start.getTime() : ''
            }
          }
        }
        if (hudRef.current) hudRef.current.textContent = `${fmtKm(sc.altitudeKm)} above the surface\n${fmtLat(sc.cam.lat)} ${fmtLon(sc.cam.lon)}`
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
    const q0 = new URLSearchParams(window.location.search)
    const wantLive = !!world.jupiter && q0.get('live') !== '0'
    const sp0 = [1, 60, 600, 3600].includes(+q0.get('speed')) ? +q0.get('speed') : 1
    sc.setLive(wantLive, sp0)
    setLive(wantLive); setSpeed(sp0); setMoonCard(null)
    if (wantLive) { sc.cam = { ...sc.cam, L: Math.max(sc.cam.L, 4.4) } }
    // open facing the lit side, a little past noon, so the terminator is in view
    sc.cam = { ...sc.cam, lon: sunInfo(world, now()).sub.lon + 32, lat: world.rings ? 20 : 14 }
    if (wantLive) sc.cam.L = 4.4
    const q = new URLSearchParams(window.location.search)
    if (q.has('lat')) sc.cam = { ...sc.cam, lat: +q.get('lat'), lon: +q.get('lon') || 0, L: +q.get('L') || sc.cam.L }
    if (q.has('sunlon')) sc.pinSun(+q.get('sunlon')) // perf tests / debugging: fixed Sun, degrees east of the camera
    if (q.has('exag')) { setExag(+q.get('exag')); sc.setExaggeration(+q.get('exag')) }
    sc.invalidate()
  }, [world])

  // refresh the Sun every minute (terminator creeps), only while visible
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) sceneRef.current?.setDate(now()) }, 60000) // (the live clock ignores this)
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
    const pp = sc.pinPos(p)
    return sc.flyTo({ lat: pp.lat, lon: pp.lon, L, tilt: opts.tilt ?? 0, heading: 0 }, opts.ms ?? 2600)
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

  const toggleLive = () => {
    const sc = sceneRef.current
    if (live) { sc.setLive(false); sc.setDate(now()); setLive(false) } else { sc.setDate(now()); sc.setLive(true, speed); setLive(true) }
  }
  const pickSpeed = (v) => { setSpeed(v); sceneRef.current?.setSpeed(v) }
  const jumpToEvent = () => {
    const sc = sceneRef.current
    const st = +evRef.current?.dataset.start
    if (!sc || !st) return
    setPin(null); setMoonCard(null)
    sc.jumpTo(st - 8 * 60000); pickSpeed(1)
    if (!sc.tele) sc.earthView() // what a telescope on Earth sees
  }
  const openMoon = (m) => { setPin(null); setMoonCard(MOONS.find((x) => x.id === m.id)); setUi(true) }

  const beThere = (p) => navigate(p.placeHref || `/view/${p.place}`)
  // Jupiter: dive from the current view into the live Drift mode. The location is a hint, not exact: the
  // Drift sky always has the Great Red Spot to the south, so a view near the spot looks that way, others turn with longitude.
  const dive = () => {
    const sc = sceneRef.current
    if (!sc) return
    const grs = world.pins.find((p) => p.id === 'grs')
    let yaw = -90
    if (grs) {
      const gp = sc.pinPos(grs)
      const near = Math.abs(((sc.cam.lon - gp.lon + 540) % 360) - 180) < 35 && Math.abs(sc.cam.lat - gp.lat) < 30
      if (!near) yaw = -90 + (((sc.cam.lon - gp.lon + 540) % 360) - 180) * 0.8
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
    return { text: fmtClock(localSolarHours(lon, facts.sub.lon)), where: pin ? pin.name : 'the center of the view' }
  }

  // where "Conditions" are read: the open pin, else the centre of the view (only while the sheet is open)
  const cdSite = (() => {
    const sc = sceneRef.current
    const lat = pin ? pin.lat : sc?.cam?.lat, lon = pin ? pin.lon : sc?.cam?.lon
    if (lat == null || lon == null || Number.isNaN(lat)) return null
    return { key: id === 'mars' ? marsKeyFor(lat, lon) : undefined, lat, lon, altKm: 0, label: pin ? pin.name : 'center of view' }
  })()

  const noteChip = [status.failed && 'Tiles failed to load: showing the low-resolution map only.', status.pending && 'Texture pending: this is a procedural placeholder, not a real map.', world.note].filter(Boolean).join(' ')

  useCover(!!sheet) // facts or credits lie over the globe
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

      {world.jupiter && (
        <div className="globe-pins globe-moons" aria-label="Galilean moons">
          {MOONS.map((m) => (
            <button key={m.id} ref={(el) => { moonEls.current[m.id] = el }} className="gpin gmoon lab" onClick={() => openMoon(m)} aria-label={m.name} style={{ opacity: 0 }}>
              <span className="gpin-dot" style={{ background: `rgb(${m.color.map((c) => Math.round(c * 255)).join(',')})` }} /><span className="gpin-label">{m.name}</span>
            </button>
          ))}
        </div>
      )}

      <header className="globe-top">
        <TopBar onBack={() => navigate('/')} right={<IconButton label="Globe options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton>}>
          <div className="globe-title">
            <h1 className="globe-name tb-title t-display">{world.name}</h1>
            <div className="globe-hud" ref={hudRef} />
          </div>
        </TopBar>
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

      <Sheet open={actions} onClose={() => setActions(false)} title={world.name}>
        <div className="m-row"><span><b>Search landmarks</b><small>On any world</small></span><button className="seg-btn" onClick={() => { setActions(false); setSearch('') }}>Search</button></div>
        <div className="m-row"><span><b>Guided tour</b></span><button className="seg-btn" onClick={() => { setActions(false); startTour() }}>{tour ? 'Stop' : 'Start'}</button></div>
        <div className="m-row"><span><b>Facts and conditions</b></span><button className="seg-btn" onClick={() => { setActions(false); openFacts() }}>Open</button></div>
        <div className="m-row"><span><b>North up</b></span><button className="seg-btn" onClick={() => { setActions(false); sceneRef.current?.northUp() }}>Reset</button></div>
        <MusicRow />
        <div className="m-row"><span><b>About and credits</b></span><button className="seg-btn" onClick={() => { setActions(false); setSheet('about') }}>Open</button></div>
        {canDive && (<>
          <div className="m-row"><span><b>Float</b><small>Live Drift, inside the clouds</small></span><button className="seg-btn" onClick={() => { setActions(false); dive() }}>Go</button></div>
          <div className="m-row"><span><b>Station</b><small>One fixed spot, real Sun and moons</small></span><button className="seg-btn" onClick={() => navigate('/station/jupiter')}>Go</button></div>
        </>)}
      </Sheet>

      {!pin && !tour && !moonCard && (world.jupiter || world.dem || (id === 'mars' && snd.supported)) && (
        <div className="globe-ctl glass" role="group" aria-label="Globe controls">
          {world.jupiter && (
            <div className="globe-live" role="group" aria-label="Live rotation">
              <div className="gl-row">
                <button className={`gl-toggle ${live ? 'on' : ''}`} onClick={toggleLive} aria-pressed={live}><span className="gl-dot" />{live ? 'Live' : 'Paused'}</button>
                {live && SPEEDS.map(([v, l]) => (<button key={v} className={`gl-speed ${speed === v ? 'on' : ''}`} onClick={() => pickSpeed(v)} aria-pressed={speed === v}>{l}</button>))}
              </div>
              {live && <div className="gl-row gl-row2"><div className="gl-time t-mono" ref={clockRef} /><button className={`gl-earth ${tele ? 'on' : ''}`} onClick={() => sceneRef.current?.earthView()} aria-pressed={tele}>Earth view</button></div>}
              {live && <button className="gl-event" ref={evRef} onClick={jumpToEvent} />}
            </div>
          )}
          {world.dem && (
            <label className="globe-exag">
              <span>Relief ×{exag.toFixed(1)}</span>
              <input type="range" min="1" max="5" step="0.5" value={exag} onChange={(e) => setExag(+e.target.value)} aria-label="Relief exaggeration" />
            </label>
          )}
          {id === 'mars' && snd.supported && <IconButton label="Wind sound" on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton>}
        </div>
      )}

      {tour && (
        <div className="globe-caption glass" role="status">
          <div className="gc-title t-display">{tour.title}</div>
          <p>{L(tour.caption)}</p>
        </div>
      )}

      {moonCard && !tour && (
        <div className="globe-card glass">
          <button className="gcard-x" onClick={() => setMoonCard(null)} aria-label="Close">×</button>
          <div className="gcard-title t-display">{moonCard.name}</div>
          <p className="gcard-text">{L(moonCard.text)}</p>
          <div className="gcard-num">{L(moonCard.num)}</div>
          <div className="gcard-meta">Position from astronomy-engine · drawn larger than true scale</div>
        </div>
      )}

      {pin && !tour && (
        <div className="globe-card glass">
          <button className="gcard-x" onClick={() => setPin(null)} aria-label="Close">×</button>
          <div className="gcard-title t-display">{pin.name}</div>
          <p className="gcard-text">{L(pin.text)}</p>
          <div className="gcard-num">{L(pin.num)}</div>
          <div className="gcard-meta">{fmtLat(pin.lat)}, {fmtLon(pin.lon)}</div>
          <ConditionsStrip body={id} site={cdSite} className="gcard-cd" />
          {(pin.place || pin.placeHref) && <button className="gcard-go" onClick={() => beThere(pin)}>Be there</button>}
        </div>
      )}

      <nav ref={worldsRef} className="globe-worlds" aria-label="Worlds">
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
                <ConditionsCard body={id} site={cdSite} />
                <dl>
                  {world.facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{L(gravityText(v))}</dd></div>))}
                  <div><dt>Sunlight takes</dt><dd>about {facts.lightMin} minutes to arrive{world.sunBody ? '' : ' (approximate)'}</dd></div>
                  {focusTime() && <div><dt>Local solar time</dt><dd>{focusTime().text} at {focusTime().where}{facts.approx ? ' (approximate: lighting here is illustrative)' : ''}</dd></div>}
                </dl>
              </>
            )}
            {sheet === 'about' && (
              <>
                <h2 className="t-display">About this globe</h2>
                <p>{world.credit}</p>
                {world.note && <p>{L(world.note)}</p>}
                <p>Landmark positions are curated from the IAU planetary nomenclature and mission documents. Sun direction and the star field come from the IAU rotation elements of each world (Archinal et al.) and astronomy-engine.</p>
                {world.jupiter && (
                  <>
                    <h3 className="t-display gl-h">Live Jupiter: what is real, what is modelled</h3>
                    <ul className="gl-list">
                      <li><b>Real:</b> the planet's rotation (System III, 9 h 55 m 29.7 s) and the time shown, the Sun's direction and the terminator, the positions of Io, Europa, Ganymede and Callisto (astronomy-engine), where their shadows fall, and the transit times in "Next event" (as seen from Earth).</li>
                      <li><b>Differential rotation</b> is modelled: the equatorial band slides at the System I rate (9 h 50 m 30 s), belts at about the System II rate, and the highest latitudes slower, with the shear kept gentle. It starts from "now" each time you open the page, so the map is the real December 2000 Cassini picture until it has had time to slide.</li>
                      <li><b>The Great Red Spot's longitude is approximate:</b> 66° System II on 13 December 2024, drifting about 21° a year, converted to the map's frame. The spot itself is the one in the 2000 photograph, moved there.</li>
                      <li><b>Lightning positions are modelled</b> from Juno's findings that it clusters near the poles; individual flashes are random, and the places repeat because the storm regions are fixed.</li>
                      <li><b>Auroras are modelled:</b> Jupiter's auroras are mostly ultraviolet; the colors here follow Hubble's false-color images. Their shape and position (a magnetic axis tilted about 10°) are approximate, and the bright spot follows Io's real position.</li>
                      <li>Moons are drawn larger than true scale so they can be seen. Their colors are simplified.</li>
                    </ul>
                  </>
                )}
                {world.jupiter && <p>Jupiter's relief is invented: heights are guessed from cloud brightness (bright = high), and the extra cloud layers, their slow sliding and the fine swirls up close are made up to look like cloud decks. Colors and bands are from the Cassini map. The Great Red Spot's position is approximate.</p>}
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
