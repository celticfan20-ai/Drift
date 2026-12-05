import { useEffect, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { JUPITER_PLACE as place } from '../../data/places/jupiter.js'
import { atmosphereAt, HOTSPOTS } from '../drift/jupiter.js'
import { Ambience } from '../drift/audio/ambience.js'
import { now as astroNow, sunAtSite, sunEvents, formatSolar12, sunWords } from '../../lib/astro/index.js'
import { PanoramaViewer } from './PanoramaViewer.js'
import './view.css'
import './jupiterView.css'

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const userTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Tag({ kind }) {
  return <span className={`v-tag ${kind.toLowerCase()}`}>{kind}</span>
}

// 4096 where the device can hold it comfortably, otherwise 2048.
function pickSize(maxTex) {
  const mem = navigator.deviceMemory || 4
  const small = Math.min(window.screen.width, window.screen.height) < 500
  const params = new URLSearchParams(window.location.search)
  if (params.get('res')) return Number(params.get('res')) >= 4096 ? 4096 : 2048
  return maxTex >= 4096 && mem >= 4 && !(small && mem < 6) ? 4096 : 2048
}

export default function JupiterView() {
  const canvasRef = useRef(null)
  const viewerRef = useRef(null)
  const flashRefs = useRef([])
  const audioRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [sheet, setSheet] = useState('closed')
  const [tab, setTab] = useState('now')
  const [curious, setCurious] = useState(false)
  const [sound, setSound] = useState(false)
  const [tiltOn, setTiltOn] = useState(false)
  const [card, setCard] = useState(null)
  const [, tick] = useState(0)

  useEffect(() => {
    const v = new PanoramaViewer(canvasRef.current, place)
    viewerRef.current = v
    const size = pickSize(v.maxTexture)
    let dead = false
    v.load(place.files[size])
      .catch(() => (size === 4096 ? v.load(place.files[2048]) : Promise.reject()))
      .then(() => {
        const q = new URLSearchParams(window.location.search)
        if (q.has('yaw')) v.lookAt(Number(q.get('yaw')), Number(q.get('pitch') || 6))
        if (!dead) setReady(true)
      })
      .catch(() => !dead && setFailed(true))
    return () => { dead = true; v.dispose() }
  }, [])

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 15000)
    return () => clearInterval(id)
  }, [])

  // Lightning: short additive glow bursts at fixed spots far below, now and then.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('noflash')) return
    let raf, timer
    const fl = place.lightning.map(() => ({ t0: -9, pulses: [] }))
    const trigger = () => {
      const i = Math.floor(Math.random() * fl.length)
      const t = performance.now() / 1000
      const n = 1 + Math.floor(Math.random() * 3)
      fl[i].t0 = t
      fl[i].pulses = Array.from({ length: n }, (_, k) => [k * (0.11 + Math.random() * 0.1), 0.07 + Math.random() * 0.1, 0.5 + Math.random() * 0.5])
      audioRef.current?.thunder({ strength: 1, dist: 140 + Math.random() * 160 })
      timer = setTimeout(trigger, 6000 + Math.random() * 13000)
    }
    timer = setTimeout(trigger, 3500)
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const v = viewerRef.current
      if (!v) return
      const t = performance.now() / 1000
      place.lightning.forEach((s, i) => {
        const el = flashRefs.current[i]
        if (!el) return
        let a = 0
        for (const [off, len, amp] of fl[i].pulses) {
          const x = (t - fl[i].t0 - off) / len
          if (x >= 0 && x < 1) a = Math.max(a, amp * Math.pow(1 - x, 2))
        }
        const p = a > 0.01 ? v.project(v.dirFromImage(s.u, s.v)) : null
        el.style.opacity = p ? a : 0
        if (p) el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${(78 * Math.PI) / 180 / v.fov})`
      })
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); clearTimeout(timer) }
  }, [])

  useEffect(() => () => audioRef.current?.ctx?.close?.(), [])

  const toggleSound = () => {
    if (!audioRef.current) audioRef.current = new Ambience()
    const a = audioRef.current
    if (sound) { a.mute(); setSound(false) } else { a.ctx ? a.resume() : a.start(); setSound(true) }
  }
  const toggleTilt = async () => {
    const v = viewerRef.current
    if (tiltOn) { v.disableTilt(); setTiltOn(false) } else setTiltOn(await v.enableTilt())
  }

  const moment = astroNow()
  const sun = sunAtSite(place.site, moment)
  const ev = sunEvents(place.site, moment)
  const next = [ev.sunrise && ['Sunrise', ev.sunrise], ev.sunset && ['Sunset', ev.sunset]].filter(Boolean).sort((a, b) => a[1].date - b[1].date)
  const alt = place.station.alt
  const atm = atmosphereAt(alt)

  const spots = [
    { id: 'sun', title: HOTSPOTS.sun.title, note: HOTSPOTS.sun.body, yaw: 18, pitch: 6 },
    { id: 'storm', title: 'Far below: lightning', note: HOTSPOTS.storm.body, yaw: 60, pitch: -25 },
    { id: 'towers', title: 'Standing above the deck', note: HOTSPOTS.below.ammonia.body, yaw: -60, pitch: 8 },
  ]
  const go = (s) => { viewerRef.current.lookAt(s.yaw, s.pitch); setCard(s); setSheet('closed') }

  return (
    <div className="v-root">
      <canvas ref={canvasRef} className="v-canvas" />
      {place.lightning.map((s, i) => (
        <div key={i} className="jv-flash" ref={(el) => (flashRefs.current[i] = el)} />
      ))}
      {!ready && !failed && <div className="jv-loading"><span>Descending…</span></div>}
      {failed && <div className="jv-loading"><span>The image could not be loaded.</span></div>}

      <div className="v-top">
        <div>
          <div className="v-place">{place.name}</div>
          <div className="v-time">{place.line} <span className="v-dot">·</span> {sun.state}</div>
        </div>
        <div className="v-buttons">
          <button onClick={() => navigate('/')} aria-label="Home">‹</button>
          <button className={curious ? 'on' : ''} onClick={() => { setCurious(!curious); setSheet(curious ? 'closed' : 'open'); setTab('look') }} aria-label="Things to look for"><span className="glyph">i</span></button>
          <button className={sound ? 'on' : ''} onClick={toggleSound} aria-label="Sound">♪</button>
          <button className={tiltOn ? 'on' : ''} onClick={toggleTilt} aria-label="Tilt to look">⟲</button>
        </div>
      </div>

      {card && (
        <div className="v-card" onClick={() => setCard(null)}>
          <div className="v-card-title">{card.title}</div>
          <div className="v-card-body">{card.note}</div>
        </div>
      )}

      <div className={`v-sheet ${sheet}`}>
        <button className="v-grab" onClick={() => setSheet(sheet === 'open' ? 'closed' : 'open')} aria-label="Toggle details">
          <span className="v-grab-bar" />
        </button>
        {sheet === 'open' && (
          <div className="v-body">
            <div className="v-tabs">
              {[['now', 'Now'], ['look', 'Look for'], ['about', 'About']].map(([id, t]) => (
                <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{t}</button>
              ))}
            </div>
            {tab === 'now' && (
              <>
                <div className="v-row">
                  <div className="v-row-head"><span className="v-row-label">Altitude</span><Tag kind="TYPICAL" /></div>
                  <div className="v-row-body">≈ {alt} km above the 1-bar level (the usual “cloud-top” reference)</div>
                  <div className="v-sub">{place.station.caption}</div>
                </div>
                <div className="v-row">
                  <div className="v-row-head"><span className="v-row-label">Air here</span><Tag kind="TYPICAL" /></div>
                  <div className="v-row-body">{nf1.format(atm.pressureBar)} bar · {nf0.format(atm.tempC)} °C ({nf0.format(atm.tempF)} °F) · winds ≈ {nf0.format(atm.windMph)} mph</div>
                  <div className="v-sub">A Galileo-probe-like profile, not a live reading from this spot.</div>
                </div>
                <div className="v-row">
                  <div className="v-row-head"><span className="v-row-label">Sun</span><Tag kind="LIVE" /></div>
                  <div className="v-row-body">{sunWords(sun.alt, sun.az)}</div>
                  {next.map(([name, e]) => (
                    <div key={name} className="v-sub">{name} at the Great Red Spot’s latitude: {formatSolar12(e.solarHours)} Jupiter time · {userTime(e.date)} your time</div>
                  ))}
                  <div className="v-sub">The picture shows golden hour, the one time of day rendered so far.</div>
                </div>
              </>
            )}
            {tab === 'look' && (
              <div className="v-list">
                {spots.map((s) => (
                  <button key={s.id} className="v-look" onClick={() => go(s)}>
                    <span className="v-look-title">{s.title}</span>
                  </button>
                ))}
              </div>
            )}
            {tab === 'about' && (
              <div className="v-about">
                <p>{place.about}</p>
                <p className="v-sub">{place.credit}</p>
                <p className="v-sub">Lightning flashes and thunder are added live on top of the still image. LIVE values come from the real Jupiter rotation and Sun position; TYPICAL values are long-term averages.</p>
                <button className="v-chip" onClick={() => navigate('/drift')}>Try the real-time version (Drift)</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
