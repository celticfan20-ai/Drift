import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { JUPITER_PLACE as place } from '../../data/places/jupiter.js'
import { atmosphereAt, HOTSPOTS } from '../drift/jupiter.js'
import { useSound, SoundHint } from '../../audio/useSound.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { now as astroNow, sunAtSite, sunEvents, formatSolar12, sunWords } from '../../lib/astro/index.js'
import { PanoramaViewer } from './PanoramaViewer.js'
import { IconMore, IconSound } from '../../ui/Icons.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet } from '../../ui/layout/Sheet.jsx'
import { setMusicSleep, stopMusicQuiet, startMusic, getMusicState } from '../../lib/audio/musicStore.js'
import { MusicButton } from '../../ui/MusicButton.jsx'

import { IconButton, NightButton, useIdle, SheetGrab, Section, Readout } from '../../ui/Chrome.jsx'
import './view.css'
import './jupiterView.css'
import { startLoop } from '../../lib/perf/power.js'

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const userTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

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
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [actions, setActions] = useState(false)
  const [sheet, setSheet] = useState('closed')
  const [curious, setCurious] = useState(false)
  const [sleepOpen, setSleepOpen] = useState(false)
  const [tiltOn, setTiltOn] = useState(false)
  const [card, setCard] = useState(null)
  const [, tick] = useState(0)
  const idle = useIdle(4000, sheet === 'open' || !!card || sleepOpen)

  // sound: the shared engine with the Jupiter soundscape; the listener turns with the view
  const sleep = useSleepTimer()
  const soundState = useMemo(() => ({ depth: 0 }), [])
  const getListener = useCallback(() => {
    const v = viewerRef.current
    if (!v) return null
    const y = v.yaw, p = v.pitch
    const f = [Math.cos(p) * Math.cos(y), Math.sin(p), Math.cos(p) * Math.sin(y)] // viewer frame: x forward, z right
    const u = [-Math.sin(p) * Math.cos(y), Math.cos(p), -Math.sin(p) * Math.sin(y)]
    return { fwd: [f[2], f[1], -f[0]], up: [u[2], u[1], -u[0]] }
  }, [])
  const snd = useSound({ scape: 'jupiter', state: soundState, getListener, sleepGain: 1 - sleep.fade })
  const fireRef = useRef(snd.fire)
  fireRef.current = snd.fire
  useEffect(() => { viewerRef.current?.setCalm?.(sleep.fade) }, [sleep.fade])
  // the sleep timer also fades, darkens and thins the music; it stops quietly at the end (the choice is kept)
  useEffect(() => { setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  const musicWasDone = useRef(false)
  useEffect(() => {
    if (sleep.done) { musicWasDone.current = true; stopMusicQuiet() }
    else if (musicWasDone.current) { musicWasDone.current = false; if (getMusicState().pref === 'on') startMusic(false) }
  }, [sleep.done])
  useEffect(() => { if (sleep.done) snd.stopQuiet() }, [sleep.done]) // eslint-disable-line react-hooks/exhaustive-deps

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
    let timer
    const fl = place.lightning.map(() => ({ t0: -9, pulses: [] }))
    const trigger = () => {
      if (document.hidden) { timer = setTimeout(trigger, 4000); return } // no flashes or thunder in the background
      const i = Math.floor(Math.random() * fl.length)
      const t = performance.now() / 1000
      const n = 1 + Math.floor(Math.random() * 3)
      fl[i].t0 = t
      fl[i].pulses = Array.from({ length: n }, (_, k) => [k * (0.11 + Math.random() * 0.1), 0.07 + Math.random() * 0.1, 0.5 + Math.random() * 0.5])
      // the thunder arrives from the flash's direction (viewer frame x forward, z right -> audio frame)
      const d = viewerRef.current?.dirFromImage(place.lightning[i].u, place.lightning[i].v)
      fireRef.current('thunder', { strength: 1, dist: 140 + Math.random() * 160, pos: d ? [d[2] * 9, d[1] * 9, -d[0] * 9] : null })
      timer = setTimeout(trigger, 6000 + Math.random() * 13000)
    }
    timer = setTimeout(trigger, 3500)
    const loop = () => {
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
    const stopLoop = startLoop(loop)
    return () => { stopLoop(); clearTimeout(timer) }
  }, [])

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
    <div className={`v-root ${idle ? 'idle' : ''}`} style={{ '--accent': 'var(--accent-jupiter)' }}>
      <canvas ref={canvasRef} className="v-canvas" />
      {place.lightning.map((_, i) => (
        <div key={i} className="jv-flash" ref={(el) => (flashRefs.current[i] = el)} />
      ))}
      <div className="v-scrim" />
      {!ready && !failed && <div className="jv-loading"><span className="loading-note">Descending…</span></div>}
      {failed && <div className="jv-loading"><span className="loading-note">The image could not be loaded.</span></div>}

      <TopBar onBack={() => navigate('/')} right={<IconButton label="Options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton>}>
        <h1 className="tb-title t-display">{place.name}</h1>
        <div className="tb-sub t-mono">{place.line} <span className="v-dot">·</span> {sun.state}</div>
      </TopBar>
      <Sheet open={actions} onClose={() => setActions(false)} title={place.name}>
        <div className="m-row"><span><b>Things to look for</b></span><button className="seg-btn" onClick={() => { setCurious(!curious); setSheet(curious ? 'closed' : 'open'); setActions(false) }}>{curious ? 'Hide' : 'Show'}</button></div>
        <div className="m-row"><span><b>Sound</b></span><IconButton label={snd.on ? 'Sound off' : 'Sound on'} on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton></div>
        <div className="m-row"><span><b>Tilt to look</b></span><button className="seg-btn" onClick={() => { toggleTilt(); setActions(false) }}>{tiltOn ? 'Turn off' : 'Turn on'}</button></div>
        <div className="m-row"><span><b>Music</b></span><MusicButton /></div>
        <div className="m-row"><span><b>Sleep timer</b></span><SleepButton on={sleep.active} onClick={() => { setActions(false); setSleepOpen(true) }} /></div>
        <div className="m-row"><span><b>Night mode</b></span><NightButton /></div>
      </Sheet>

      <SoundHint show={snd.hint && !snd.on} onTap={snd.start} />
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />

      {card && (
        <div className="v-card glass" onClick={() => setCard(null)}>
          <div className="v-card-title t-display">{card.title}</div>
          <div className="v-card-body">{card.note}</div>
        </div>
      )}

      <div className={`v-sheet glass ${sheet}`}>
        <SheetGrab open={sheet === 'open'} setOpen={(o) => setSheet(o ? 'open' : 'closed')} />
        {sheet === 'open' && (
          <div className="v-body">
            <Section title="Here">
              <Readout label="Altitude" tag="TYPICAL" sub={place.station.caption}>
                <span className="t-mono">≈ {alt}<span className="unit"> km</span></span> above the 1-bar level
              </Readout>
              <Readout label="Air" tag="TYPICAL" sub="A Galileo-probe-like profile, not a live reading from this spot.">
                <span className="t-mono">{nf1.format(atm.pressureBar)}<span className="unit"> bar</span> · {nf0.format(atm.tempC)}<span className="unit"> °C</span> · {nf0.format(atm.windMph)}<span className="unit"> mph</span></span>
              </Readout>
            </Section>

            <Section title="Sky now">
              <Readout label="Sun" tag="LIVE" sub={`${next.map(([name, e]) => `${name} ${formatSolar12(e.solarHours)} Jupiter time · ${userTime(e.date)} your time`).join('  ·  ')}. The picture shows golden hour, the one time of day rendered so far.`}>
                {sunWords(sun.alt, sun.az)}
              </Readout>
              <div className="v-list">
                {spots.map((s) => (
                  <button key={s.id} className="v-look" onClick={() => go(s)}>
                    <span className="v-look-title">{s.title}</span>
                  </button>
                ))}
              </div>
            </Section>

            <Section title="Why it looks like this">
              <p>{place.about}</p>
              <p className="v-small">{place.credit}</p>
              <p className="v-small">Lightning flashes and thunder are added live on top of the still image. Live values come from the real Jupiter rotation and Sun position; typical values are long-term averages.</p>
              <button className="v-chip" onClick={() => navigate('/drift')}>Try the real-time version (Drift)</button>
            </Section>
          </div>
        )}
      </div>
    </div>
  )
}
