import { useCallback, useEffect, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { MARS_PLACES, MARS_FACTS } from '../../data/places/mars.js'
import {
  now as astroNow, setOffset, getOffset, isOverridden, sunAtSite, sunEvents, earthFromSite, starsAtSite, marsLocalTime,
  distanceFromEarth, lightTime, formatDuration, formatSolar12, sunWords, compassWord,
} from '../../lib/astro/index.js'
import { SkyViewer } from './SkyViewer.js'
import './view.css'

const DAY_MS = 88775244 // one Mars sol in ms
const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const userTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Tag({ kind }) {
  return <span className={`v-tag ${kind.toLowerCase()}`}>{kind}</span>
}

function Row({ label, kind, children }) {
  return (
    <div className="v-row">
      <div className="v-row-head">
        <span className="v-row-label">{label}</span>
        <Tag kind={kind} />
      </div>
      <div className="v-row-body">{children}</div>
    </div>
  )
}

export default function ViewMode({ placeId }) {
  const place = MARS_PLACES[placeId]
  const canvasRef = useRef(null)
  const viewerRef = useRef(null)
  const pinRefs = useRef({})
  const [offset, setOff] = useState(0)
  const [, tick] = useState(0)
  const [sheet, setSheet] = useState('closed') // closed | open
  const [tab, setTab] = useState('now')
  const [curious, setCurious] = useState(false)
  const [tiltOn, setTiltOn] = useState(false)
  const [card, setCard] = useState(null)

  const moment = astroNow()

  // viewer lifecycle
  useEffect(() => {
    if (!place) return
    const v = new SkyViewer(canvasRef.current, place.site)
    viewerRef.current = v
    v.setTime(astroNow())
    const s0 = v.sky.sun
    // open facing the Sun while it is low enough to see, otherwise west
    if (s0.alt > -10 && s0.alt < 40) v.lookAt(s0.az, 8)
    return () => v.dispose()
  }, [place])

  // live re-render + sky refresh every few seconds (and immediately when scrubbing)
  useEffect(() => {
    const id = setInterval(() => {
      tick((n) => n + 1)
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
    let raf
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const v = viewerRef.current
      if (!v || !v.sky) return
      const { sun, earth } = v.sky
      const items = { sun: [sun.alt, sun.az], earth: [earth.alt, earth.az] }
      for (const [id, [alt, az]] of Object.entries(items)) {
        const el = pinRefs.current[id]
        if (!el) continue
        const p = alt > -1 ? v.project(alt, az) : null
        el.style.opacity = p ? 1 : 0
        el.style.pointerEvents = p ? 'auto' : 'none'
        if (p) el.style.transform = `translate(${p.x}px, ${p.y}px)`
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const toggleTilt = useCallback(async () => {
    const v = viewerRef.current
    if (tiltOn) { v.disableTilt(); setTiltOn(false) } else setTiltOn(await v.enableTilt())
  }, [tiltOn])

  if (!place) {
    return (
      <div className="v-missing">
        <button onClick={() => navigate('/')}>‹ Home</button>
        <p>No such place yet.</p>
      </div>
    )
  }

  const sun = sunAtSite(place.site, moment)
  const earth = earthFromSite(place.site, moment)
  const lm = marsLocalTime(place.site, moment)
  const ev = sunEvents(place.site, moment)
  const next = [ev.sunrise && ['Sunrise', ev.sunrise], ev.sunset && ['Sunset', ev.sunset]].filter(Boolean).sort((a, b) => a[1].date - b[1].date)
  const dist = distanceFromEarth('mars', moment)
  const delay = lightTime('mars', moment)
  const live = offset === 0
  const bright = starsAtSite(place.site, moment, { minAlt: 0, maxMag: 1.6 }).slice(0, 4)

  const looks = [
    { id: 'sun', title: 'The Sun', where: sun.alt > -1 ? `${Math.round(sun.alt)}° up, ${compassWord(sun.az)}` : 'below the horizon', alt: sun.alt, az: sun.az, note: `About ${(sun.angularDiameterDeg * 60).toFixed(0)} arcminutes across from here, roughly two-thirds the size it has from Earth (NASA).` },
    { id: 'earth', title: 'Earth', where: earth.alt > 0 ? `${Math.round(earth.alt)}° up, ${compassWord(earth.az)}` : 'below the horizon', alt: earth.alt, az: earth.az, note: `${nf0.format(Math.round(earth.distanceKm / 1e6))} million km away, about ${earth.magnitude.toFixed(1)} magnitude (estimated), never more than ${earth.elongationDeg.toFixed(0)}° from the Sun in Mars's sky right now.` },
    ...bright.map((s) => ({ id: s.name || `star${s.ra}`, title: s.name || 'Bright star', where: `${Math.round(s.alt)}° up, ${compassWord(s.az)}`, alt: s.alt, az: s.az, note: `Magnitude ${s.mag.toFixed(1)}. Stars sit where they do from Earth's sky, but Mars's north pole points near Deneb, not Polaris.` })),
  ]

  const goLook = (l) => { viewerRef.current.lookAt(l.az, Math.max(l.alt, 3)); setCard(l); setSheet('closed') }
  const sliderVal = Math.round((offset / DAY_MS) * 100)

  return (
    <div className="v-root">
      <canvas ref={canvasRef} className="v-canvas" />

      {['sun', 'earth'].map((id) => (
        <button key={id} ref={(el) => (pinRefs.current[id] = el)} className={`v-pin ${curious || sheet === 'open' ? 'show' : ''} ${id}`} onClick={() => setCard(looks.find((l) => l.id === id))}>
          <span className="v-pin-dot" />
          <span className="v-pin-label">{id === 'sun' ? 'Sun' : 'Earth'}</span>
        </button>
      ))}

      <div className="v-top">
        <div>
          <div className="v-place">{place.name}</div>
          <div className="v-time">
            {lm.text12} <span className="v-dot">·</span> {sun.state}
          </div>
        </div>
        <div className="v-buttons">
          <button onClick={() => navigate('/')} aria-label="Home">‹</button>
          <button className={curious ? 'on' : ''} onClick={() => setCurious(!curious)} aria-label="Show what to look for"><span className="glyph">i</span></button>
          <button className={tiltOn ? 'on' : ''} onClick={toggleTilt} aria-label="Tilt to look">⟲</button>
        </div>
      </div>

      {!place.photo && <div className="v-pending">Photo panorama pending — showing the real sky over bare ground.</div>}

      {card && (
        <div className="v-card" onClick={() => setCard(null)}>
          <div className="v-card-title">{card.title}</div>
          <div className="v-card-body">{card.where}. {card.note}</div>
        </div>
      )}

      <div className={`v-sheet ${sheet}`}>
        <button className="v-grab" onClick={() => setSheet(sheet === 'open' ? 'closed' : 'open')} aria-label="Toggle details">
          <span className="v-grab-bar" />
        </button>

        <div className="v-scrub">
          <input type="range" min={-100} max={100} step={1} value={sliderVal} onChange={(e) => setOff((Number(e.target.value) / 100) * DAY_MS)} aria-label="Scrub time within one local day" />
          <div className="v-scrub-row">
            <span>{live ? (isOverridden() ? 'Test time' : 'Live') : `Viewing ${userTime(moment)} your time · ${lm.text12} Mars`}</span>
            {!live && <button className="v-chip" onClick={() => setOff(0)}>Back to live</button>}
          </div>
        </div>

        {sheet === 'open' && (
          <div className="v-body">
            <div className="v-tabs">
              {[['now', 'Now'], ['look', 'Look for'], ['about', 'About']].map(([id, t]) => (
                <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{t}</button>
              ))}
            </div>

            {tab === 'now' && (
              <>
                <Row label="Local time" kind="LIVE">
                  <div className="v-big">{lm.text12}</div>
                  <div className="v-sub">Mean solar time at {place.name}, sol {nf0.format(lm.sol)} for the rover. Sun-clock (true solar) time: {formatSolar12(sun.solarHours)}.</div>
                </Row>
                <Row label="Sun" kind="LIVE">
                  <div>{sunWords(sun.alt, sun.az)}</div>
                  {next.map(([name, e]) => (
                    <div key={name} className="v-sub">{name} in {place.name.split(' ')[0]}: {formatSolar12(e.solarHours)} Mars time · {userTime(e.date)} your time</div>
                  ))}
                </Row>
                <Row label="Earth from here" kind="LIVE">
                  <div>{nf0.format(Math.round(dist.km / 1e6))} million km away · light takes {formatDuration(delay.seconds)}</div>
                  <div className="v-sub">{earth.alt > 0 ? `In the sky now, ${Math.round(earth.alt)}° up in the ${compassWord(earth.az)}.` : 'Below the horizon right now.'} Brightness ≈ magnitude {earth.magnitude.toFixed(1)} <Tag kind="ESTIMATED" /></div>
                </Row>
                <Row label="Gravity" kind="TYPICAL"><div>{MARS_FACTS.gravity}</div></Row>
                <Row label="Temperature" kind="TYPICAL">
                  <div>{MARS_FACTS.temperature}</div>
                  <div className="v-sub">A planet-wide average, not a reading from {place.name}. {MARS_FACTS.temperatureNote}.</div>
                </Row>
              </>
            )}

            {tab === 'look' && (
              <div className="v-list">
                {looks.map((l) => (
                  <button key={l.id} className="v-look" onClick={() => goLook(l)}>
                    <span className="v-look-title">{l.title}</span>
                    <span className="v-look-where">{l.where}</span>
                  </button>
                ))}
                <div className="v-sub">Rover-photo hotspots (rocks, ridges, crater rim) arrive with the real panorama.</div>
              </div>
            )}

            {tab === 'about' && (
              <div className="v-about">
                <p>{place.about}</p>
                <p className="v-sub">Everything labelled LIVE is computed now from planetary ephemerides and each world’s IAU spin axis: the Sun and Earth positions use astronomy-engine (MIT); Mars time follows NASA GISS Mars24 (Allison &amp; McEwen 2000); stars are from the Hipparcos catalogue via d3-celestial (BSD-3). TYPICAL values are long-term averages, not measurements from this spot.</p>
                <p className="v-sub">Panorama credit: pending (NASA/JPL-Caltech imagery to be added).</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
