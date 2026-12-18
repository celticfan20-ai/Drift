import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { IconInfo, IconMore, IconSound } from '../../ui/Icons.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet, PeekSheet } from '../../ui/layout/Sheet.jsx'
import { IconButton, NightButton, useIdle, Section, Readout } from '../../ui/Chrome.jsx'
import { MusicButton } from '../../ui/MusicButton.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { useSound, SoundHint } from '../../audio/useSound.jsx'
import { setMusicSleep, stopMusicQuiet } from '../../lib/audio/musicStore.js'
import { StationScene } from './StationScene.js'
import { STATION_SITES, DEFAULT_SITE } from './sites.js'
import { lstLabel, lightWord, nextSunEclipse, atmosphereAt, zonalWind, lightVsEarth, earthDist, sunDistKm } from '../../lib/astro/station.js'
import { MOONS } from '../../lib/astro/jovian.js'
import './station.css'
import { ConditionsCard, ConditionsStrip } from '../../ui/ConditionsCard.jsx'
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

const SPOTS = {
  sun: { title: 'The Sun', note: 'From here the Sun is a hundredth of a degree wide… no: about a tenth of a degree, a fifth the width it has over Earth. Sunlight is 1/27 as strong, yet the sky stays bright because your eyes adapt. Shadows are crisp because the Sun is so small.' },
  moon: { title: 'A Galilean moon', note: 'The four big moons hang in the sky as real discs, in their true places and phases. Io, the nearest, looks about six times wider than the Sun. When one slides in front of the Sun, the clouds dim.' },
  towers: { title: 'Cloud towers', note: 'Pop-up towers of ammonia ice rise tens of kilometres above the deck. Juno images show them about 50 km across, casting shadows on the layers below, and they are linked to the shallow lightning that Juno discovered.' },
  deck: { title: 'The deck below', note: 'Through gaps you see a darker, browner layer far below. Light from the Sun picks out the cloud shadows on it. This is the deep deck of ammonium hydrosulfide and water clouds, hidden from the Sun most of the time.' },
  sky: { title: 'The sky above', note: 'The sky is a pale, dim blue: hydrogen and helium scatter blue light just as air does on Earth, but there is only about half as much gas above you, so the blue is thin. High, thin haze tints it tan and pink.' },
}

export default function StationMode({ siteId = DEFAULT_SITE }) {
  const site = STATION_SITES[siteId]?.ready ? STATION_SITES[siteId] : STATION_SITES[DEFAULT_SITE]
  const cdSite = useMemo(() => ({ lat: site.lat, lon: site.lonE, altKm: site.altKm, label: site.short }), [site])
  const q = useMemo(() => new URLSearchParams(window.location.search), [])
  const debug = useMemo(() => ({
    lat: q.has('lat') ? Number(q.get('lat')) : undefined,
    scale: q.has('scale') ? Number(q.get('scale')) : undefined,
    fps: q.has('fps') ? Number(q.get('fps')) : undefined,
    speed: q.has('speed') ? Number(q.get('speed')) : undefined,
    keep: q.has('keep'),
    freeze: q.has('freeze'),
    flash: q.has('flash') ? Number(q.get('flash')) : undefined,
    clouds: q.get('clouds') || undefined, // 'raymarch' keeps the volumetric march; default is lit puffs
    nopuffs: q.has('nopuffs'),
    zoom: q.has('zoom') ? Number(q.get('zoom')) : undefined, // photo look: 0 whole picture .. 1 fill the screen
    pan: q.has('pan') ? Number(q.get('pan')) : undefined, // photo look: fix the view centre (0..1 across the painting)
    look: q.get('look') || undefined,       // 'photo' = the painted panorama look (remembered), 'puffs' = back to the lit-puff scene
    comp: q.get('comp') || undefined,       // composition a / b / c (src/modes/station/composition.js)
  }), [q])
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
  const idle = useIdle(5000, sheet !== 'peek' || sleepOpen || curious || !!card)
  const sleep = useSleepTimer()

  const soundState = useMemo(() => ({ depth: 0 }), [])
  const getListener = useCallback(() => ({ fwd: [0, 0, -1], up: [0, 1, 0] }), [])
  const snd = useSound({ scape: 'jupiter', state: soundState, getListener, sleepGain: 1 - sleep.fade })
  const fireRef = useRef(snd.fire)
  fireRef.current = snd.fire
  useEffect(() => { setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  useEffect(() => { if (sleep.done) { stopMusicQuiet(); snd.stopQuiet() } }, [sleep.done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { sceneRef.current?.setDim(sleep.fade * 0.85) }, [sleep.fade])

  // the scene
  useEffect(() => {
    const s = new StationScene(canvasRef.current, {
      site, debug,
      onThunder: (a) => fireRef.current('thunder', a),
      onFrame: (sc) => {
        for (const [id, el] of Object.entries(spotRefs.current)) {
          if (!el) continue
          const p = sc.spotScreen(id)
          if (p && p.vis) { el.style.transform = `translate(${p.x}px, ${p.y}px)`; el.style.opacity = '1'; el.style.pointerEvents = 'auto' } else { el.style.opacity = '0'; el.style.pointerEvents = 'none' }
        }
      },
    })
    sceneRef.current = s
    if (q.has('dbg')) window.__station = s
    const iv = setInterval(() => {
      const k = s.sky
      setInfo({ lst: k.lst, el: k.sun.el, az: k.sun.az, cover: k.sunCover, date: s.date })
    }, 1000)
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
  }, [site])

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
      <TopBar onBack={() => navigate('/')} right={<IconButton label="Station options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton>}>
        <h1 className="tb-title t-display">Station · Jupiter</h1>
      </TopBar>
      <Sheet open={actions} onClose={() => setActions(false)} title="Station">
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
          <div className="v-card-body">{card.note}</div>
        </div>
      )}

      <SoundHint show={snd.hint && !snd.on} onTap={snd.start} />
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />

      <PeekSheet state={sheet} setState={setSheetRaw} label="Conditions"
        peek={<><ConditionsStrip body="jupiter" site={cdSite} className="st-cd" /><div className="v-time t-mono">{site.short} <span className="v-dot">·</span> {info ? `${lstLabel(info.lst)} local` : '…'} <span className="v-dot">·</span> {info ? lightWord(info.el) : ''}</div></>}>
        {sky && d && (
          <div className="v-body">
            <ConditionsCard body="jupiter" site={cdSite} />
            <Section title="Here">
              <Readout label="Place" tag="TYPICAL" sub={site.blurb}>{site.name} · {nf1.format(site.lat)}°N</Readout>
              <Readout label="Height" tag="ESTIMATED" sub="You hover a few kilometres above the ammonia cloud tops. Jupiter has no ground, so heights count up from where the pressure is 1 bar.">
                <span className="t-mono">+{nf0.format(site.altKm)}<span className="unit"> km</span></span> above the 1-bar level
              </Readout>
              <Readout label="Air" tag="TYPICAL" sub="A Galileo-probe-like profile, not a live reading from this spot.">
                <span className="t-mono">{nf2.format(atm.pressureBar)}<span className="unit"> bar</span> · {nf0.format(atm.tempK - 273.15)}<span className="unit"> °C</span></span>
              </Readout>
              <Readout label="Wind" tag="TYPICAL" sub="Eastward wind at this latitude from the Cassini, Voyager and Hubble cloud-tracking profile, relative to Jupiter's rotation. You drift with the air, so you feel none of it; only the shear between layers moves the clouds past you.">
                <span className="t-mono">≈ {nf0.format(wind)}<span className="unit"> m/s</span></span> east (≈ {nf0.format(wind * 2.237)} mph)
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
              <Readout label="Earth" tag="LIVE" sub={`${nf0.format(ed.km / 1e6 * 1000) / 1000} million km: its light takes ${nf0.format(ed.lightMin)} minutes to arrive.`}>
                <span className="t-mono">{nf1.format(ed.km / 1e6)}<span className="unit"> million km</span></span> · {nf0.format(ed.lightMin)} light-minutes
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
              {sceneRef.current?.photo && <button className="v-chip" onClick={() => { sceneRef.current?.cycleZoom(); setSheet('closed') }}>Zoom: whole picture / middle / fill (double-tap the picture too)</button>}
              <button className="v-chip" onClick={() => { const u = new URL(window.location.href); u.searchParams.set('look', sceneRef.current?.photo ? 'puffs' : 'photo'); window.location.assign(u) }}>
                Look: {sceneRef.current?.photo ? 'painted (tap for lit clouds)' : 'lit clouds (tap for painted)'}
              </button>
            </Section>
            <Section title="Why does it look like this?">
              <p>The clouds you see are ammonia ice, white where the crystals are fresh. Higher up, sunlight turns some of the chemistry into a reddish-tan haze, the same stuff that makes Jupiter&rsquo;s belts orange. It tints the sky near the horizon.</p>
              <p>The sky above is thin and blue because hydrogen and helium scatter blue light, as air does. The Sun looks small, a tenth of a degree, because Jupiter is 5.2 times farther away, and its light is only 1/27 as strong. Your eyes would adjust, so it would feel like a bright day.</p>
              <p>Shadows are long and sharp at sunset because the Sun is nearly a point of light. Far below you the deeper clouds, mostly hidden, show through gaps.</p>
              <p className="v-small"><b>What is real:</b> the Sun&rsquo;s position, the time of day at this longitude, the four moons&rsquo; positions, sizes and phases, the size of the planet and its curved horizon, the wind profile and the air&rsquo;s pressure scale. <b>What is invented:</b> the exact arrangement of the clouds, their shapes, and the colours of the haze. This is a plausible simulation, not a photograph; nobody has seen Jupiter from here. The clouds are also sped up about 8× so you can see them move. In the painted look the picture is an artist&rsquo;s painting that slowly drifts, and only the Sun&rsquo;s brightness, the time-of-day tint and the lightning follow the real sky.</p>
              <p className="v-small">Sources and confidence notes: docs/station/RESEARCH.md. Cloud and sky values come from Galileo probe, Juno and Cassini results.</p>
            </Section>
          </div>
        )}
      </PeekSheet>
    </div>
  )
}
