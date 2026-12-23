import { useEffect, useRef, useState, useCallback } from 'react'
import { JupiterScene } from './scene/JupiterScene.js'
import { Ambience } from './audio/ambience.js'
import { STATIONS, HOTSPOTS, atmosphereAt, sunStatus } from './jupiter.js'
import { navigate } from '../../lib/router.js'
import { IconBack, IconInfo, IconSound, IconRecenter, IconChevron } from '../../ui/Icons.jsx'
import { setMusicSleep, stopMusicQuiet, startMusic, getMusicState, onSoundVolume, setSceneSound, musicLabel, useMusicState } from '../../lib/audio/musicStore.js'
import { MusicButton } from '../../ui/MusicButton.jsx'

import { IconButton, NightButton } from '../../ui/Chrome.jsx'
import { formatAltitude, formatTemp, formatWind, L, useUnits } from '../../lib/units.js'
import './drift.css'
import { startLoop, useCover } from '../../lib/perf/power.js'

const HOTSPOT_IDS = ['sun', 'storm', 'grs', 'below', 'above']
const SESSION_HOLD = 150 // seconds to rest at each station during the guided descent
const WIND_DOWN = 45 // seconds for sound and picture to fade to black at the end

export default function DriftMode() {
  useUnits()
  // read per visit, so debug URLs work when arriving by in-app navigation too
  const params = new URLSearchParams(window.location.search)
  const [debug] = useState(() => ({
    station: params.has('station') ? Number(params.get('station')) : undefined,
    sunDeg: params.has('sun') ? Number(params.get('sun')) : undefined,
    noFlash: params.has('noflash'),
    yawDeg: params.has('yaw') ? Number(params.get('yaw')) : undefined,
    perf: params.has('perf'),
    tier: params.has('tier') ? Number(params.get('tier')) : undefined,
    flashHold: params.has('flashhold'),
  }))
  const AUTOSTART = params.has('autostart')
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const audioRef = useRef(new Ambience())
  const spotRefs = useRef({})
  const hideTimer = useRef(null)
  const sessionRef = useRef({ id: 0, soundBefore: false })

  const [started, setStarted] = useState(AUTOSTART)
  const [uiVisible, setUiVisible] = useState(true)
  const [curious, setCurious] = useState(params.has('learn'))
  const [soundOn, setSoundOn] = useState(false)
  const [tiltOn, setTiltOn] = useState(false)
  const [state, setState] = useState(null)
  const [card, setCard] = useState(null)
  const [caption, setCaption] = useState(null)
  const [session, setSession] = useState(false)
  const [dim, setDim] = useState(0)
  useEffect(() => onSoundVolume((v) => audioRef.current.setUserVolume(v)), [])
  useEffect(() => { if (!soundOn) return undefined; setSceneSound('jupiter'); return () => setSceneSound(null) }, [soundOn])
  const music = useMusicState()
  useEffect(() => { setMusicSleep(dim, dim ? WIND_DOWN / 4 : 2); return () => setMusicSleep(0) }, [dim])

  useCover(dim > 0 && !session, 0) // the guided descent has ended in the dark: stop drawing until a tap wakes it

  // scene lifecycle
  useEffect(() => {
    const s = new JupiterScene(canvasRef.current, {
      debug,
      onFlash: (f) => audioRef.current.thunder(f),
    })
    sceneRef.current = s
    // the picture shakes with each gust of wind you hear
    const audio = audioRef.current
    audio.onGust = (k) => s.gust(k, true)
    const session0 = sessionRef.current
    const iv = setInterval(() => setState(s.getState()), 400)
    return () => {
      clearInterval(iv)
      audio.onGust = null
      session0.id++ // stops a running guided descent
      try { audio.dispose() } catch { /* never block leaving */ } // frees the AudioContext
      s.dispose()
    }
  }, [])

  // hotspot positions follow the view every frame, without re-rendering React
  useEffect(() => {
    if (!curious) return
    const tick = () => {
      const s = sceneRef.current
      if (!s) return
      const dirs = s.hotspotDirs()
      for (const id of HOTSPOT_IDS) {
        const el = spotRefs.current[id]
        if (!el) continue
        const p = dirs[id] ? s.project(dirs[id]) : null
        if (p) {
          el.style.transform = `translate(${p.x}px, ${p.y}px)`
          el.style.opacity = '1'
          el.style.pointerEvents = 'auto'
        } else {
          el.style.opacity = '0'
          el.style.pointerEvents = 'none'
        }
      }
    }
    tick()
    return startLoop(tick) // capped, and asleep while the page is hidden
  }, [curious])

  // controls fade away when you stop touching
  const poke = useCallback(() => {
    setUiVisible(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setUiVisible(false), 5000)
  }, [])
  useEffect(() => {
    if (!started) return
    poke()
    window.addEventListener('pointerdown', poke)
    return () => window.removeEventListener('pointerdown', poke)
  }, [started, poke])

  // station caption on arrival
  const stationIndex = state?.stationIndex ?? 0
  const moving = state?.moving ?? false
  useEffect(() => {
    if (!started || moving) return
    setCaption(STATIONS[stationIndex])
    const t = setTimeout(() => setCaption(null), 9000)
    return () => clearTimeout(t)
  }, [stationIndex, moving, started])

  useEffect(() => {
    audioRef.current.setDepth(stationIndex / (STATIONS.length - 1))
  }, [stationIndex])

  const begin = () => {
    setStarted(true)
    audioRef.current.start()
    setSoundOn(true)
  }

  const toggleSound = () => {
    const a = audioRef.current
    if (soundOn) a.mute()
    else a.ctx ? a.resume() : a.start()
    setSoundOn(!soundOn)
  }

  const toggleTilt = async () => {
    const s = sceneRef.current
    if (tiltOn) {
      s.disableTilt()
      setTiltOn(false)
    } else {
      setTiltOn(await s.enableTilt())
    }
  }

  const go = (dir) => {
    setCard(null)
    setCaption(null)
    sceneRef.current.goToStation(stationIndex + dir)
  }

  // Guided descent: float through all four stations with a long rest at each, then fade the
  // sound and the picture to black so you can fall asleep or just stop. Any tap wakes it.
  const startSession = async () => {
    const ref = sessionRef.current
    const run = ++ref.id
    const alive = () => ref.id === run
    const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
    ref.soundBefore = soundOn
    setSession(true)
    setCard(null)
    setCurious(false)
    sceneRef.current.goToStation(0)
    await wait(SESSION_HOLD)
    for (let i = 1; i < STATIONS.length; i++) {
      if (!alive()) return
      sceneRef.current.goToStation(i)
      await wait(SESSION_HOLD + 30)
    }
    if (!alive()) return
    setDim(1)
    audioRef.current.fadeOut(WIND_DOWN)
    await wait(WIND_DOWN + 5)
    if (!alive()) return
    ref.musicBefore = getMusicState().playing
    stopMusicQuiet()
    setSession(false)
    setSoundOn(false)
  }

  const wake = () => {
    const ref = sessionRef.current
    ref.id++
    setSession(false)
    setDim(0)
    if (ref.musicBefore) { ref.musicBefore = false; startMusic(false) }
    if (ref.soundBefore) {
      audioRef.current.resume()
      setSoundOn(true)
    }
  }

  const openSpot = (id) => {
    const station = STATIONS[stationIndex].id
    const h = HOTSPOTS[id]
    setCard(h.title ? h : h[station])
  }

  const atm = state ? atmosphereAt(state.alt) : null
  const sun = state ? sunStatus(state.sunDeg) : null
  const station = STATIONS[stationIndex]

  return (
    <div className="app">
      <canvas ref={canvasRef} className="scene" />

      {!started && (
        <div className="intro" onClick={begin}>
          <div className="intro-inner">
            <div className="brand">Drift</div>
            <h1>Jupiter</h1>
            <p>Float in the clouds of the largest planet.</p>
            <div className="begin">Tap to begin · headphones on</div>
          </div>
        </div>
      )}

      {started && (
        <>
          <div className={`top ${uiVisible || curious ? 'show' : ''}`}>
            <div className="place">
              <div className="place-world">Jupiter</div>
              <div className="place-station">{moving ? 'Drifting…' : station.name}</div>
            </div>
            <div className="buttons">
              <IconButton label="Home" onClick={() => navigate('/')}><IconBack /></IconButton>
              <IconButton label="Curious mode" on={curious} onClick={() => { setCurious(!curious); setCard(null) }}><IconInfo /></IconButton>
              <IconButton label={soundOn ? 'Sound off' : 'Sound on'} on={soundOn} onClick={toggleSound}><IconSound off={!soundOn} /></IconButton>
              <MusicButton />
              <IconButton label="Tilt to look" on={tiltOn} onClick={toggleTilt}><IconRecenter /></IconButton>
              <IconButton label={session ? 'End guided descent' : 'Guided descent'} on={session} onClick={session ? wake : startSession}>
                <span style={{ fontSize: 16, lineHeight: 1 }}>↓</span>
              </IconButton>
              <NightButton />
            </div>
          </div>

          {curious && atm && (
            <div className="readout">
              <Stat label="Altitude" value={`${state.alt >= 0 ? '+' : '−'}${formatAltitude(Math.abs(Math.round(state.alt)))}`} />
              <Stat label="Pressure" value={`${atm.pressureBar.toFixed(atm.pressureBar < 1 ? 2 : 1)} bar`} />
              <Stat label="Temp" value={formatTemp(atm.tempC)} />
              <Stat label="Wind" value={`≈${formatWind(atm.windMs, { sig: 2 })}`} />
              <Stat label="Gravity" value="2.5× Earth" />
              <Stat label="Sun" value={sun.label} />
              {music.playing && <Stat label="Music" value={musicLabel(music).replace('Music: ', '')} />}
              <div className="stat-sub" style={{ maxWidth: 250, lineHeight: 1.4, marginTop: 6 }}>
                LIVE sun angle for a fixed spot at the Great Red Spot’s latitude (about 22°S), from Jupiter’s IAU spin. The clouds drift relative to the planet’s spin, so you float over a place, not a particular cloud. Pressure, temperature and wind are typical estimates, not live readings.
              </div>
            </div>
          )}

          {curious &&
            HOTSPOT_IDS.map((id) => {
              const h = HOTSPOTS[id]
              const title = h.title || h[station.id]?.title
              return (
                <button
                  key={id}
                  ref={(el) => (spotRefs.current[id] = el)}
                  className="spot"
                  onClick={(e) => { e.stopPropagation(); openSpot(id) }}
                >
                  <span className="spot-dot" />
                  <span className="spot-label">{title}</span>
                </button>
              )
            })}

          {caption && !card && (
            <div className="caption" key={caption.id}>
              <div className="caption-title">{caption.name}</div>
              <div className="caption-body">{L(caption.caption)}</div>
            </div>
          )}

          {card && (
            <div className="card" onClick={() => setCard(null)}>
              <div className="card-title">{card.title}</div>
              <div className="card-body">{L(card.body)}</div>
              <div className="card-close">Tap to close</div>
            </div>
          )}

          <div className={`depth ${uiVisible ? 'show' : ''}`}>
            <button disabled={stationIndex === 0 || moving} onClick={() => go(-1)} aria-label="Rise">
              <IconChevron style={{ transform: 'rotate(-90deg)' }} />
            </button>
            <div className="depth-track">
              {STATIONS.map((s, i) => (
                <span key={s.id} className={`depth-dot ${i === stationIndex ? 'cur' : ''}`} />
              ))}
            </div>
            <button disabled={stationIndex === STATIONS.length - 1 || moving} onClick={() => go(1)} aria-label="Descend">
              <IconChevron style={{ transform: 'rotate(90deg)' }} />
            </button>
          </div>

          <div
            onClick={wake}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 50,
              background: '#000',
              opacity: dim,
              transition: dim ? `opacity ${WIND_DOWN}s linear` : 'opacity 0.8s ease',
              pointerEvents: dim ? 'auto' : 'none',
            }}
          />
        </>
      )}
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {sub && <span className="stat-sub"> {sub}</span>}
      </div>
    </div>
  )
}
