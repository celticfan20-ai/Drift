import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { MARS_PLACES, MARS_FACTS } from '../../data/places/mars.js'
import {
  now as astroNow, setOffset, getOffset, isOverridden, sunAtSite, sunEvents, earthFromSite, starsAtSite, marsLocalTime,
  distanceFromEarth, lightTime, formatDuration, formatSolar12, sunWords, compassWord,
} from '../../lib/astro/index.js'
import { planetsFromSite, moonsFromSite } from '../../lib/astro/skyobjects.js'
import { nextQuickEvents, nextSlowEvents } from '../../lib/astro/events.js'
import { describeObject } from '../../lib/astro/objectinfo.js'
import { SkyViewer } from './SkyViewer.js'
import { PHOTO } from './mars/photo.js'
import { IconInfo, IconMore, IconRecenter, IconSound } from '../../ui/Icons.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet, PeekSheet } from '../../ui/layout/Sheet.jsx'
import { setMusicSleep, stopMusicQuiet, startMusic, getMusicState } from '../../lib/audio/musicStore.js'
import { MusicButton } from '../../ui/MusicButton.jsx'
import { ConditionsCard, ConditionsStrip, useRoverLatest } from '../../ui/ConditionsCard.jsx'
import { roverForSite, roverSkyInput } from '../../lib/conditions/marsData.js'
import { MARS_SITES } from '../../lib/astro/mars.js'
import { marsSkyClimate } from '../../lib/conditions/mars.js'

import { useSound, SoundHint } from '../../audio/useSound.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { listenerFromLook } from '../../audio/synth.js'
import { IconButton, NightButton, useIdle, Section, Readout } from '../../ui/Chrome.jsx'
import { formatDistance, formatGravity, formatTemp, L, useUnits } from '../../lib/units.js'
import { createPinPlacer } from './pinPlace.js'
import './view.css'
import { SceneLoading, useSceneLoaded } from '../../ui/SceneLoading.jsx'
import { startLoop } from '../../lib/perf/power.js'

const PIN_IDS = ['sun', 'earth', 'venus', 'jupiter', 'saturn', 'phobos', 'deimos']
const PIN_NAMES = { sun: 'Sun', earth: 'Earth', venus: 'Venus', jupiter: 'Jupiter', saturn: 'Saturn', phobos: 'Phobos', deimos: 'Deimos' }
const DAY_MS = 88775244 // one Mars sol in ms
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
function clockText(ms) {
  const t = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), sc = t % 60
  const hh = String(h).padStart(2, '0'), mm = String(m).padStart(2, '0'), ss = String(sc).padStart(2, '0')
  return d > 0 ? `${d}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`
}
// a live countdown in mono; ticks once a second against the (possibly scrubbed) clock
function Countdown({ at }) {
  const [, t] = useState(0)
  useEffect(() => { const id = setInterval(() => t((n) => n + 1), 1000); return () => clearInterval(id) }, [])
  return <span className="t-mono v-cd">{clockText(at - astroNow())}</span>
}
const userTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export default function ViewMode({ placeId }) {
  useUnits()
  const place = MARS_PLACES[placeId]
  const canvasRef = useRef(null)
  const viewerRef = useRef(null)
  const pinRefs = useRef({})
  const [offset, setOff] = useState(0)
  const [, tick] = useState(0)
  const [sheet, setSheet] = useState('closed') // closed | open (peek | half)
  const [actions, setActions] = useState(false)
  const [curious, setCurious] = useState(false)
  const [tiltOn, setTiltOn] = useState(false)
  const [card, setCard] = useState(null)
  const [sleepOpen, setSleepOpen] = useState(false)
  const [slowEv, setSlowEv] = useState(null)
  const [mode, setMode] = useState('3d') // Jezero only: '3d' | 'photo'
  const photo = mode === 'photo'
  const debug = useMemo(() => new URLSearchParams(window.location.search).has('debug'), [])
  const idle = useIdle(4000, sheet === 'open' || !!card || sleepOpen)

  const moment = astroNow()
  const loaded = useSceneLoaded(() => !!viewerRef.current?.loaded, placeId)

  // sound (Mars wind follows the Sun's altitude) and the sleep timer
  const sleep = useSleepTimer()
  const sunAltNow = place ? Math.round(sunAtSite(place.site, moment).alt * 2) / 2 : 30
  const soundState = useMemo(() => ({ sunAlt: sunAltNow }), [sunAltNow])
  const getListener = useCallback(() => { const l = viewerRef.current?.getLook(); return l ? listenerFromLook(l.az, l.alt) : null }, [])
  const snd = useSound({ scape: 'mars', state: soundState, getListener, sleepGain: 1 - sleep.fade })
  useEffect(() => { viewerRef.current?.setCalm(sleep.fade) }, [sleep.fade])
  // the sleep timer also fades, darkens and thins the music; it stops quietly at the end (the choice is kept)
  useEffect(() => { setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  const musicWasDone = useRef(false)
  useEffect(() => {
    if (sleep.done) { musicWasDone.current = true; stopMusicQuiet() }
    else if (musicWasDone.current) { musicWasDone.current = false; if (getMusicState().pref === 'on') startMusic(false) }
  }, [sleep.done])
  useEffect(() => { if (sleep.done) snd.stopQuiet() }, [sleep.done]) // eslint-disable-line react-hooks/exhaustive-deps

  const roverRef = useRef(null) // real rover input for the sky (wind), when loaded; null = typical values
  const roverData = useRoverLatest(place ? roverForSite(place.site) : undefined)
  useEffect(() => {
    roverRef.current = roverData ? roverSkyInput(roverData, Date.now()) : null
    const ms = place && MARS_SITES[place.site]
    if (ms) viewerRef.current?.setClimate(marsSkyClimate({ key: place.site, lat: ms.lat, lon: ms.lonEast }, astroNow(), roverRef.current))
  }, [roverData]) // eslint-disable-line react-hooks/exhaustive-deps
  // viewer lifecycle
  useEffect(() => {
    if (!place) return
    const v = new SkyViewer(canvasRef.current, place.site)
    viewerRef.current = v
    const ms = MARS_SITES[place.site]
    v.setClimate(marsSkyClimate({ key: place.site, lat: ms.lat, lon: ms.lonEast }, astroNow(), roverRef.current))
    v.setTime(astroNow())
    v.onTap = (x, y) => {
      const o = v.pick(x, y)
      setCard(o ? { ...describeObject(o, astroNow()), key: o.id } : null)
    }
    const s0 = v.sky.sun
    // open facing the Sun while it is low enough to see, otherwise west
    if (s0.alt > -10 && s0.alt < 40) v.setHome(s0.az, 0)
    else v.setHome(place.openAz ?? 270, 0)
    // debug / screenshot params: ?yaw=<deg az>&pitch=<deg>&fov=<deg>
    const q = new URLSearchParams(window.location.search)
    if (q.has('yaw')) v.lookAt(Number(q.get('yaw')), Number(q.get('pitch') || 10))
    if (q.has('debug') || q.has('dbg')) window.__sky = v
    if (q.has('fov')) { v.fov = v.targetFov = Number(q.get('fov')) * Math.PI / 180 }
    setMode('3d')
    if (q.get('mode') === 'photo' && place.photo) pickMode('photo')
    return () => { v.dispose(); viewerRef.current = null }
  }, [place]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickMode = async (m) => {
    const v = viewerRef.current
    try { await v?.setMode(m) } catch { return } // the photo did not load: stay in 3D
    if (viewerRef.current === v) { setMode(m); setCard(null) }
  }

  // live re-render + sky refresh every few seconds (and immediately when scrubbing)
  useEffect(() => {
    const id = setInterval(() => {
      tick((n) => n + 1)
      const ms = place && MARS_SITES[place.site]
      if (ms) viewerRef.current?.setClimate(marsSkyClimate({ key: place.site, lat: ms.lat, lon: ms.lonEast }, astroNow(), roverRef.current))
      viewerRef.current?.setTime(astroNow())
    }, 4000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    setOffset(offset)
    viewerRef.current?.setTime(astroNow())
    tick((n) => n + 1)
  }, [offset])
  useEffect(() => () => setOffset(0), [])

  // pins follow the view
  useEffect(() => {
    const loop = () => {
      const v = viewerRef.current
      if (!v || !v.sky) return
      const { sun, objects } = v.sky
      const items = { sun: { alt: sun.alt, az: sun.az, vis: 1 } }
      for (const o of objects) items[o.id] = o
      for (const id of PIN_IDS) {
        const el = pinRefs.current[id]
        const o = items[id]
        if (!el || !o) continue
        const p = v.mode === '3d' && o.alt > -1 && o.vis > 0.12 ? v.project(o.alt, o.az) : null
        placePin(el, p)
      }
    }
    const placePin = createPinPlacer(canvasRef.current.parentElement)
    return startLoop(loop)
  }, [])

  // slower scans (Phobos transit, conjunctions) run once when the sheet opens, off the render path
  useEffect(() => {
    if (sheet !== 'open' || !place) return
    setSlowEv(null)
    const id = setTimeout(() => setSlowEv(nextSlowEvents(place.site, astroNow())), 60)
    return () => clearTimeout(id)
  }, [sheet, place])

  const openPin = useCallback((id) => {
    const sk = viewerRef.current?.sky
    if (!sk) return
    const o = id === 'sun' ? { kind: 'sun', id, name: 'Sun', data: sk.sun } : sk.objects.find((x) => x.id === id)
    if (o) setCard({ ...describeObject(o, astroNow()), key: id })
  }, [])

  const toggleTilt = useCallback(async () => {
    const v = viewerRef.current
    if (tiltOn) { v.disableTilt(); setTiltOn(false) } else setTiltOn(await v.enableTilt())
  }, [tiltOn])

  if (!place) {
    return (
      <div className="v-missing">
        <button onClick={() => navigate('/')}>Home</button>
        <p>No such place yet.</p>
      </div>
    )
  }

  const sun = sunAtSite(place.site, moment)
  const earth = earthFromSite(place.site, moment)
  const lm = marsLocalTime(place.site, moment)
  const ev = sunEvents(place.site, moment)
  const next = [ev.sunrise && ['Sunrise', ev.sunrise], ev.sunset && ['Sunset', ev.sunset]].filter(Boolean).sort((a, b) => a[1].date - b[1].date)
  const quickKey = Math.floor(moment.getTime() / 60000)
  const quickEv = useMemo(() => nextQuickEvents(place.site, moment), [quickKey, place.site]) // eslint-disable-line react-hooks/exhaustive-deps
  const dist = distanceFromEarth('mars', moment)
  const delay = lightTime('mars', moment)
  const live = offset === 0
  const bright = starsAtSite(place.site, moment, { minAlt: 0, maxMag: 1.6 }).slice(0, 4)
  const planets = planetsFromSite(place.site, moment)
  const moons = moonsFromSite(place.site, moment)
  const transit = moons.find((m) => m.inTransit)
  const lookWhere = (o) => (o.alt > 0 ? `${Math.round(o.alt)}° up, ${compassWord(o.az)}` : 'below the horizon')

  const looks = [
    { id: 'sun', title: 'The Sun', where: sun.alt > -1 ? `${Math.round(sun.alt)}° up, ${compassWord(sun.az)}` : 'below the horizon', alt: sun.alt, az: sun.az, note: `About ${(sun.angularDiameterDeg * 60).toFixed(0)} arcminutes across from here, roughly two-thirds the size it has from Earth (NASA).` },
    { id: 'earth', title: 'Earth', where: earth.alt > 0 ? `${Math.round(earth.alt)}° up, ${compassWord(earth.az)}` : 'below the horizon', alt: earth.alt, az: earth.az, note: `${formatDistance(earth.distanceKm)} away, about ${earth.magnitude.toFixed(1)} magnitude (estimated), never more than ${earth.elongationDeg.toFixed(0)}° from the Sun in Mars's sky right now.` },
    ...planets.map((p) => ({ id: p.id, title: p.name, where: lookWhere(p), alt: p.alt, az: p.az, note: `A planet, about magnitude ${p.magnitude.toFixed(1)} from here (estimated), ${formatDistance(p.distanceKm)} away.` })),
    ...moons.map((m) => ({ id: m.id, title: m.name, where: lookWhere(m), alt: m.alt, az: m.az, note: m.id === 'phobos'
      ? `Mars’s inner moon, about ${(m.angularDiameterDeg * 60).toFixed(0)} arcminutes across from here and ${Math.round(m.illuminatedFraction * 100)}% lit. It circles Mars faster than Mars spins, so it rises in the west and sets in the east, two or three times a sol. Its position here is modelled: the orbit, speed and phase geometry are real, the exact timing is not tied to an ephemeris.`
      : `Mars’s outer moon, about ${(m.angularDiameterDeg * 60).toFixed(0)} arcminutes across, ${Math.round(m.illuminatedFraction * 100)}% lit. It is barely slower than Mars’s spin, so it hangs in the sky for days. Its position here is modelled, not ephemeris-exact.` })),
    ...bright.map((s) => ({ id: s.name || `star${s.ra}`, title: s.name || 'Bright star', where: `${Math.round(s.alt)}° up, ${compassWord(s.az)}`, alt: s.alt, az: s.az, note: `Magnitude ${s.mag.toFixed(1)}. Stars sit where they do from Earth's sky, but Mars's north pole points near Deneb, not Polaris.` })),
  ]

  const goLook = (l) => { viewerRef.current.lookAt(l.az, Math.max(l.alt, 3)); setCard(l); setSheet('closed') }
  const sliderVal = Math.round((offset / DAY_MS) * 100)

  const short = place.name.split(' ')[0]
  return (
    <div className={`v-root mars-root ${idle ? 'idle' : ''}`} style={{ '--accent': 'var(--accent-mars)' }}>
      <canvas ref={canvasRef} className="v-canvas" />
      <div className="v-scrim" />

      {PIN_IDS.map((id) => (
        <button key={id} ref={(el) => (pinRefs.current[id] = el)} className={`v-pin ${id === 'sun' ? '' : 'tag'} ${curious || sheet === 'open' ? 'show' : ''} ${id}`} aria-label={PIN_NAMES[id]} onClick={() => openPin(id)}>
          <span className="v-pin-dot" />
          <span className="v-pin-label">{PIN_NAMES[id]}</span>
        </button>
      ))}

      <SceneLoading name="Mars" loaded={loaded} />
      <TopBar onBack={() => navigate('/')} right={<><IconButton label="Recenter the view" onClick={() => viewerRef.current?.recenter()}><IconRecenter /></IconButton><IconButton label="Options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton></>}>
        <h1 className="tb-title t-display">{place.name}</h1>
        <div className="tb-sub t-mono">{lm.text12} <span className="v-dot">·</span> {sun.state}</div>
        {place.photo && <div className="v-modes" role="group" aria-label="View">{[['3d', '3D'], ['photo', 'Photo']].map(([id, label]) => <button key={id} aria-pressed={mode === id} onClick={() => pickMode(id)}>{label}</button>)}</div>}
        {photo && <div className="v-cap">{PHOTO.credit}</div>}
        {!photo && sun.alt < -9 && <div className="v-cap">Exposure-adapted — real night here is near-dark.</div>}
        {transit && <div className="v-event glass">{transit.name} is crossing the Sun <span className="v-event-tag t-mono">MODELLED</span></div>}
      </TopBar>
      <Sheet open={actions} onClose={() => setActions(false)} title={place.name}>
        <div className="m-row"><span><b>What to look for</b><small>Labels on the Sun, Earth and landmarks</small></span><button className="seg-btn" onClick={() => { setCurious(!curious); setActions(false) }}>{curious ? 'Hide' : 'Show'}</button></div>
        <div className="m-row"><span><b>Tilt to look</b><small>Move the phone to look around</small></span><button className="seg-btn" onClick={() => { toggleTilt(); setActions(false) }}>{tiltOn ? 'Turn off' : 'Turn on'}</button></div>
        {snd.supported && <div className="m-row"><span><b>Sound</b></span><IconButton label={snd.on ? 'Sound off' : 'Sound on'} on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton></div>}
        <div className="m-row"><span><b>Music</b></span><MusicButton /></div>
        <div className="m-row"><span><b>Sleep timer</b></span><SleepButton on={sleep.active} onClick={() => { setActions(false); setSleepOpen(true) }} /></div>
        <div className="m-row"><span><b>Night mode</b></span><NightButton /></div>
      </Sheet>

      <SoundHint show={snd.hint && !snd.on && !card && sheet !== 'open'} onTap={snd.start} />
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />

      {card && (
        <div className="v-card glass" onClick={() => setCard(null)}>
          <div className="v-card-head">
            <div className="v-card-title t-display">{card.title}</div>
            {card.kindLabel && <span className="v-card-kind t-mono">{card.kindLabel}</span>}
          </div>
          {card.rows ? (
            <>
              <div className="v-card-body">{L(card.what)}</div>
              <dl className="v-card-rows">
                {card.rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd className="t-mono">{L(v)}</dd></div>))}
              </dl>
              {card.note && <div className="v-card-note">{L(card.note)}</div>}
            </>
          ) : (
            <div className="v-card-body">{card.where}. {L(card.note)}</div>
          )}
        </div>
      )}

      <PeekSheet state={sheet === 'open' ? 'half' : 'peek'} setState={(st) => setSheet(st === 'peek' ? 'closed' : 'open')} label="Conditions"
        peek={<>
        <ConditionsStrip body="mars" site={{ key: place.site, lat: MARS_SITES[place.site].lat, lon: MARS_SITES[place.site].lonEast, label: place.name }} className="st-cd" />
        {debug && <div className="v-scrub">
          <input type="range" min={-100} max={100} step={1} value={sliderVal} onChange={(e) => setOff((Number(e.target.value) / 100) * DAY_MS)} aria-label="Scrub time within one local day" />
          <div className="v-scrub-row t-mono">
            <span>{live ? (isOverridden() ? 'Test time' : 'Live') : `${userTime(moment)} your time · ${lm.text12} Mars`}</span>
            {!live && <button className="v-chip" onClick={() => setOff(0)}>Back to live</button>}
          </div>
        </div>}</>}>
        {sheet === 'open' && (
          <div className="v-body">
            <ConditionsCard body="mars" site={{ key: place.site, lat: MARS_SITES[place.site].lat, lon: MARS_SITES[place.site].lonEast, label: place.name }} date={live ? undefined : moment} />
            <Section title="Here">
              <Readout label="Local time" tag="LIVE" sub={`Mean solar time at ${place.name}, sol ${nf0.format(lm.sol)} for the rover. Sun-clock time: ${formatSolar12(sun.solarHours)}.`}>
                <span className="big t-mono">{lm.text12}</span>
              </Readout>
              <Readout label="Gravity" tag="TYPICAL"><span className="t-mono">{formatGravity(MARS_FACTS.gravityMs2)}</span></Readout>
              <Readout label="Temperature" tag="TYPICAL" sub={`A planet-wide average, not a reading from ${place.name}. ${MARS_FACTS.temperatureNote}.`}>
                <span className="t-mono">Average ≈ {formatTemp(MARS_FACTS.temperatureC)}</span>
              </Readout>
            </Section>

            <Section title="Sky now">
              <Readout label="Sun" tag="LIVE" sub={next.map(([name, e]) => `${name} ${formatSolar12(e.solarHours)} Mars time · ${userTime(e.date)} your time`).join('  ·  ')}>
                {sunWords(sun.alt, sun.az)}
              </Readout>
              <Readout label="Earth from here" tag="LIVE" sub={`${earth.alt > 0 ? `In the sky now, ${Math.round(earth.alt)}° up in the ${compassWord(earth.az)}.` : 'Below the horizon right now.'} Brightness ≈ magnitude ${earth.magnitude.toFixed(1)} (estimated).`}>
                <span className="t-mono">{formatDistance(dist.km)}</span> · light takes {formatDuration(delay.seconds)}
              </Readout>
              <div className="v-list">
                {looks.map((l) => (
                  <button key={l.id} className="v-look" onClick={() => goLook(l)}>
                    <span className="v-look-title">{l.title}</span>
                    <span className="v-look-where t-mono">{l.where}</span>
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Next up">
              <div className="v-events">
                {quickEv.map((e) => (
                  <div key={e.id} className="v-ev"><span className="v-ev-k">{e.label}</span><Countdown at={e.at} /></div>
                ))}
                {slowEv === null && <div className="v-ev dim"><span className="v-ev-k">Checking Phobos and the planets…</span></div>}
                {slowEv && slowEv.map((e) => (
                  <div key={e.id} className="v-ev"><span className="v-ev-k">{e.label}<span className="v-ev-d t-mono">{e.detail}</span></span><Countdown at={e.at} /></div>
                ))}
                {slowEv && !slowEv.some((e) => e.id === 'phobos-transit') && <div className="v-ev dim"><span className="v-ev-k">No Phobos transit in the next 120 sols (modelled)</span></div>}
              </div>
              <p className="v-small">Times count down in real hours on Earth’s clock. Sunrise, sunset and Earth are computed; Phobos’s timing is modelled, not an ephemeris.</p>
            </Section>

            <Section title="Why it looks like this">
              <p className="v-note">{photo ? `${PHOTO.credit}. A daytime picture: it does not follow the clock.` : '3D reconstruction, not a photograph. Based on NASA rover images of this place.'}</p>
              <p>{L(place.about)}</p>
              <p className="v-small">Everything marked live is computed now from planetary ephemerides and each world’s IAU spin axis: Sun and Earth positions use astronomy-engine (MIT); Mars time follows NASA GISS Mars24 (Allison &amp; McEwen 2000); stars are from the Hipparcos catalogue via d3-celestial (BSD-3). Typical values are long-term averages, not measurements from this spot.</p>
              <p className="v-small"><b>What is real:</b> {place.real}</p>
              <p className="v-small"><b>What is generated:</b> {place.generated}</p>
            </Section>
          </div>
        )}
      </PeekSheet>
    </div>
  )
}
