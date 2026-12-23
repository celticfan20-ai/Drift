import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconMore, IconRecenter, IconSound } from '../../ui/Icons.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet, PeekSheet } from '../../ui/layout/Sheet.jsx'
import { IconButton, NightButton, useIdle, Section, Readout } from '../../ui/Chrome.jsx'
import { MusicButton } from '../../ui/MusicButton.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { listenerFromLook } from '../../audio/synth.js'
import { useSound, SoundHint } from '../../audio/useSound.jsx'
import { setMusicSleep, stopMusicQuiet } from '../../lib/audio/musicStore.js'
import { StationScene } from './StationScene.js'
import { STATION_SITES, DEFAULT_SITE } from './sites.js'
import { SPOTS } from './spots.js'
import { formatAltitude, formatDistance, formatTemp, formatWind, L, useUnits } from '../../lib/units.js'
import { lstLabel, lightWord, nextSunEclipse, atmosphereAt, zonalWind, lightVsEarth, earthDist, sunDistKm } from '../../lib/astro/station.js'
import { MOONS } from '../../lib/astro/jovian.js'
import { SceneLoading, useSceneLoaded } from '../../ui/SceneLoading.jsx'
import './station.css'
import { ConditionsCard, ConditionsStrip } from '../../ui/ConditionsCard.jsx'
import { usePreview, PreviewBar, PreviewRow } from '../../ui/PreviewTime.jsx'
import { MotionRow, MotionNote } from '../../ui/MotionRow.jsx'
import { createPinPlacer } from '../view/pinPlace.js'
import '../view/view.css'
import '../view/jupiterView.css'

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const dur = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return h < 48 ? `${h} h ${m % 60} min` : `${Math.floor(h / 24)} d ${h % 24} h`
}
const userTime = (d) => d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })


export default function StationMode({ siteId = DEFAULT_SITE }) {
  useUnits()
  const site = STATION_SITES[siteId]?.ready ? STATION_SITES[siteId] : STATION_SITES[DEFAULT_SITE]
  const cdSite = useMemo(() => ({ lat: site.lat, lon: site.lonE, altKm: site.altKm, label: site.short }), [site])
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const num = (k) => (q.has(k) ? Number(q.get(k)) : undefined)
  const debug = useMemo(() => ({
    lat: num('lat'), fps: num('fps'), speed: num('speed'), flash: num('flash'), yaw: num('yaw'), pitch: num('pitch'),
    keep: q.has('keep'), freeze: q.has('freeze'),
  }), [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const spotRefs = useRef({})
  const [info, setInfo] = useState(null)
  const [sheet, setSheetRaw] = useState('peek') // the Conditions sheet: peek (tag chips) / half / full
  const setSheet = (v) => setSheetRaw(v === 'closed' ? 'peek' : v === 'open' ? 'half' : v)
  const [actions, setActions] = useState(false)
  const [sleepOpen, setSleepOpen] = useState(false)
  const [curious, setCurious] = useState(false)
  const [card, setCard] = useState(null)
  const [next, setNext] = useState(null)
  const readSky = (s) => setInfo({ failed: s.failed, lst: s.sky.lst, el: s.sky.sun.el, az: s.sky.sun.az, cover: s.sky.sunCover, date: s.date })
  const pv = usePreview('jupiter', site.lat, site.lonE, (mark) => { const s = sceneRef.current; if (!s) return; s.showNow(); readSky(s); if (mark === 'sunrise' || mark === 'sunset') s.faceSun() })
  const idle = useIdle(5000, pv.open || sheet !== 'peek' || sleepOpen || curious || !!card)
  const sleep = useSleepTimer()

  const loaded = useSceneLoaded(() => !!sceneRef.current?.ready, siteId)
  const soundState = useMemo(() => ({ depth: 0 }), [])
  const getListener = useCallback(() => { const l = sceneRef.current?.getLook(); return l ? listenerFromLook(l.az, l.alt) : null }, [])
  const snd = useSound({ scape: 'jupiter', state: soundState, getListener, sleepGain: 1 - sleep.fade })
  const fireRef = useRef(snd.fire)
  fireRef.current = snd.fire
  useEffect(() => { setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  useEffect(() => { if (sleep.done) { stopMusicQuiet(); snd.stopQuiet() } }, [sleep.done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sceneRef.current?.setDim(sleep.fade * 0.85) }, [sleep.fade])

  // the scene
  useEffect(() => {
    const placePin = createPinPlacer(canvasRef.current.parentElement)
    const s = new StationScene(canvasRef.current, {
      site, debug,
      onThunder: (a) => fireRef.current('thunder', a),
      onFrame: (sc) => {
        for (const [id, el] of Object.entries(spotRefs.current)) {
          if (!el) continue
          const p = sc.spotScreen(id)
          placePin(el, p?.vis ? p : null)
        }
      },
    })
    sceneRef.current = s
    if (q.has('dbg')) window.__station = s
    const iv = setInterval(() => readSky(s), 1000)
    return () => { clearInterval(iv); s.dispose(); sceneRef.current = null; window.__station = undefined }
  }, [site, debug, q])

  // "Next event": the next time a moon crosses the Sun, and the next sunrise or sunset. Computed off the frame, every few minutes.
  useEffect(() => {
    let dead = false, timer
    const run = () => {
      const s = sceneRef.current
      if (!s || dead) return
      const d = s.date
      const ecl = nextSunEclipse(s.site, d, 72)
      let rs = null
      const t0 = d.getTime(), up0 = s.sky.sun.el > 0
      for (let m = 2; m < 12 * 60; m += 2) {
        const sk = s.skyAt(new Date(t0 + m * 60000))
        if ((sk.sun.el > 0) !== up0) { rs = { rises: !up0, at: new Date(t0 + m * 60000) }; break }
      }
      setNext({ ecl, rs })
      timer = setTimeout(run, 5 * 60000)
    }
    timer = setTimeout(run, 800)
    return () => { dead = true; clearTimeout(timer) }
  }, [site, pv.offset])

  const openSpot = (id) => { setCard(SPOTS[id]); setSheet('closed') }
  const faceSun = () => sceneRef.current?.faceSun()

  const sky = sceneRef.current?.sky
  const d = info?.date
  const atm = atmosphereAt(site.altKm)
  const wind = zonalWind(site.lat)
  const ed = d ? earthDist(d) : null
  const eclTxt = next?.ecl
    ? (next.ecl.underway ? `${MOONS.find((m) => m.id === next.ecl.moon)?.name} is covering the Sun now`
      : `${MOONS.find((m) => m.id === next.ecl.moon)?.name} ${next.ecl.total ? 'covers' : 'partly covers'} the Sun in ${dur(next.ecl.start - d)}`)
    : next ? 'No moon crosses the Sun in the next 3 days' : ''
  const rsTxt = next?.rs && d ? `${next.rs.rises ? 'Sunrise' : 'Sunset'} in ${dur(next.rs.at - d)}` : ''

  return (
    <div className={`v-root st-root ${idle ? 'idle' : ''}`} style={{ '--accent': 'var(--accent-jupiter)' }}>
      <canvas ref={canvasRef} className="v-canvas" onClick={() => setCard(null)} />
      <div className="v-scrim" />
      <SceneLoading name="Jupiter" loaded={loaded} failed={!!info?.failed} />
      <TopBar onBack={() => navigate('/')} right={<><IconButton label="Recenter the view" onClick={() => sceneRef.current?.recenter()}><IconRecenter /></IconButton><IconButton label="Station options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton></>}>
        <h1 className="tb-title t-display">Station · Jupiter</h1>
      </TopBar>
      {info && loaded && info.el < -3 && <p className="st-cap">Exposure-adapted — real night here is near-dark.</p>}
      <Sheet open={actions} onClose={() => setActions(false)} title="Station">
        <PreviewRow p={pv} onOpen={() => { setActions(false); setSheet('closed') }} />
        <MotionRow />
        <div className="m-row"><span><b>Things to look for</b><small>Tap labels on the Sun, moons, towers and sky</small></span><button className="seg-btn" onClick={() => { setCurious(!curious); setCard(null); setActions(false) }}>{curious ? 'Hide' : 'Show'}</button></div>
        <div className="m-row"><span><b>Sound</b><small>Wind and thunder</small></span><IconButton label={snd.on ? 'Sound off' : 'Sound on'} on={snd.on} onClick={snd.toggle}><IconSound off={!snd.on} /></IconButton></div>
        <div className="m-row"><span><b>Music</b></span><MusicButton /></div>
        <div className="m-row"><span><b>Sleep timer</b></span><SleepButton on={sleep.active} onClick={() => { setActions(false); setSleepOpen(true) }} /></div>
        <div className="m-row"><span><b>Night mode</b></span><NightButton /></div>
        <div className="m-row"><span><b>Face the Sun</b></span><button className="seg-btn" onClick={() => { faceSun(); setActions(false) }}>Face</button></div>
      </Sheet>

      {curious && Object.keys(SPOTS).map((id) => (
        <button key={id} ref={(el) => (spotRefs.current[id] = el)} className="v-pin show st-spot" onClick={(e) => { e.stopPropagation(); openSpot(id) }}>
          <span className="v-pin-dot" /><span className="v-pin-label">{SPOTS[id].title}</span>
        </button>
      ))}

      {card && (
        <div className="v-card glass" onClick={() => setCard(null)}>
          <div className="v-card-title t-display">{card.title}</div>
          <div className="v-card-body">{L(card.note)}</div>
        </div>
      )}

      <SoundHint show={snd.hint && !snd.on} onTap={snd.start} />
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />

      <PeekSheet state={sheet} setState={setSheetRaw} label="Conditions"
        peek={<><PreviewBar p={pv} /><ConditionsStrip body="jupiter" site={cdSite} date={pv.on ? d : undefined} className="st-cd" /><div className="v-time t-mono">{site.short} <span className="v-dot">·</span> {info ? `${lstLabel(info.lst)} local` : '…'} <span className="v-dot">·</span> {info ? lightWord(info.el) : ''}</div></>}>
        {sky && d && (
          <div className="v-body">
            <ConditionsCard body="jupiter" site={cdSite} date={pv.on ? d : undefined} />
            <Section title="Here">
              <Readout label="Place" tag="TYPICAL" sub={L(site.blurb)}>{site.name} · {nf1.format(site.lat)}°N</Readout>
              <Readout label="Height" tag="ESTIMATED" sub="You hover a few kilometres above the ammonia cloud tops. Jupiter has no ground, so heights count up from where the pressure is 1 bar.">
                <span className="t-mono">+{formatAltitude(site.altKm)}</span> above the 1-bar level
              </Readout>
              <Readout label="Air" tag="TYPICAL" sub="A Galileo-probe-like profile, not a live reading from this spot.">
                <span className="t-mono">{nf2.format(atm.pressureBar)}<span className="unit"> bar</span> · {formatTemp(atm.tempK - 273.15)}</span>
              </Readout>
              <Readout label="Wind" tag="TYPICAL" sub="Eastward wind at this latitude from the Cassini, Voyager and Hubble cloud-tracking profile, relative to Jupiter's rotation. You drift with the air, so you feel none of it; only the shear between layers moves the clouds past you.">
                <span className="t-mono">≈ {formatWind(wind)}</span> east
              </Readout>
            </Section>
            <Section title="Sky now">
              <Readout label="Local solar time" tag="LIVE" sub="Jupiter's day is 9 h 55 min. This clock runs 24 equal hours across it, from System III rotation and the real Sun.">
                <span className="t-mono">{lstLabel(sky.lst)}</span> · {lightWord(sky.sun.el)}
              </Readout>
              <Readout label="Sun" tag="LIVE" sub={`Elevation ${nf1.format(sky.sun.el)}°, azimuth ${nf0.format(sky.sun.az)}°. It is ${nf2.format(sky.sun.radiusDeg * 2)}° across, a fifth of its width over Earth.${rsTxt ? ` ${rsTxt}.` : ''}`}>
                {sky.sun.el > -1 ? `${nf0.format(Math.max(0, sky.sun.el))}° above the horizon` : 'Below the horizon'}
              </Readout>
              <Readout label="Light level" tag="LIVE" sub="Inverse-square: Jupiter is about 5.2 times farther from the Sun than Earth.">
                1/{nf1.format(1 / lightVsEarth(d))} of Earth&rsquo;s sunlight
              </Readout>
              <Readout label="Earth" tag="LIVE" sub={`${formatDistance(ed.km)}: its light takes ${nf0.format(ed.lightMin)} minutes to arrive.`}>
                <span className="t-mono">{formatDistance(ed.km)}</span> · {nf0.format(ed.lightMin)} light-minutes
              </Readout>
              <div className="v-list">
                {sky.moons.map((m) => (
                  <div key={m.id} className="v-ev"><span className="v-ev-k">{m.name}<span className="v-ev-d">{m.el > -1.5 ? `${nf0.format(m.az)}° az · ${nf0.format(m.el)}° up · ${nf2.format(m.angRadiusDeg * 2)}° wide · ${nf0.format(m.phase * 100)}% lit` : 'below the horizon'}</span></span></div>
                ))}
              </div>
              <Readout label="Next eclipse of the Sun" tag="LIVE" sub="A moon in front of the Sun. At this latitude the moons' shadows rarely fall here, so it can be a long wait.">
                {eclTxt || 'working it out…'}{next?.ecl && !next.ecl.underway ? ` (${userTime(next.ecl.start)} your time)` : ''}
              </Readout>
              <button className="v-chip" onClick={faceSun}>Face the Sun</button>
            </Section>
            <Section title="Why does it look like this?">
              <p className="v-note">3D reconstruction, not a photograph. Based on Juno, Galileo and Cassini results.</p>
              <p>The clouds you see are ammonia ice, white where the crystals are fresh. The tan, ochre and brown of the belts are chemicals that sunlight makes in the upper air.</p>
              <p>Above the clouds there is only hydrogen and helium, about half as much gas as over your head on Earth. It scatters blue light most, so the sky away from the Sun is blue, and near a low Sun it turns orange-red. A thin haze of ammonia ice whitens the horizon.</p>
              <p>The Sun looks small, a tenth of a degree, because Jupiter is 5.2 times farther away, and its light is only 1/27 as strong. Your eyes would adjust, so it would feel like a bright day. Night is very nearly black: what you see then is lifted so the shapes show.</p>
              <p><b>Lightning:</b> Jupiter has plenty, and Juno has watched it light the clouds from inside. Most of it flashes at high latitudes and little near the equator, where you are, so how often you see it here is a guess. You see a glow, not a bolt, because the strikes are buried in cloud.</p>
              <MotionNote what="The cloud" lightning />
              <p className="v-small"><b>What is real:</b> the Sun&rsquo;s position and color, the time of day at this longitude, the moons&rsquo; and stars&rsquo; places, the moons&rsquo; phases, the cloud colors and the sky&rsquo;s scattering.</p>
              <p className="v-small"><b>What is generated:</b> the cloud shapes. They are computed, all the way round, from what Juno and Galileo tell us about towers and decks; nobody has photographed this view. The sky&rsquo;s brightness is raised so it is not near-navy, and the moons are drawn 4.5 times their true size.</p>
              <p className="v-small">Sources and confidence notes: docs/station/RESEARCH.md. Cloud and sky values come from Galileo probe, Juno and Cassini results.</p>
            </Section>
          </div>
        )}
      </PeekSheet>
    </div>
  )
}
