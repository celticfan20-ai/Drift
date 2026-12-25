import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { compassWord } from '../../lib/astro/index.js'
import { siteFor, conditionsSite, formatLatLon, WORLD_NAMES } from '../../lib/conditions/sites.js'
import { solarAt, sunEventsAt } from '../../lib/conditions/solar.js'
import { clock12 } from '../../lib/conditions/util.js'
import { pointIds, worldSky } from '../../lib/astro/worldsky.js'
import { IconMore, IconRecenter } from '../../ui/Icons.jsx'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet, PeekSheet } from '../../ui/layout/Sheet.jsx'
import { WindowRows } from '../../ui/Ambient.jsx'
import { MusicRow } from '../../ui/MusicButton.jsx'
import { ConditionsCard, ConditionsStrip } from '../../ui/ConditionsCard.jsx'
import { useSleepTimer, SleepVeil, SleepButton, SleepSheet } from '../../audio/sleep.jsx'
import { setMusicSleep, stopMusicQuiet, startMusic, getMusicState } from '../../lib/audio/musicStore.js'
import { IconButton, NightButton, useIdle, Section, Readout } from '../../ui/Chrome.jsx'
import { L, useUnits } from '../../lib/units.js'
import { SceneLoading, useSceneLoaded } from '../../ui/SceneLoading.jsx'
import { usePreview, PreviewBar, PreviewRow } from '../../ui/PreviewTime.jsx'
import { useSound } from '../../audio/useSound.jsx'
import { listenerFromLook } from '../../audio/synth.js'
import { SoundRow, SoundNote } from '../../ui/SoundRow.jsx'
import { MotionRow, MotionNote } from '../../ui/MotionRow.jsx'
import { startLoop } from '../../lib/perf/power.js'
import { createPinPlacer } from '../view/pinPlace.js'
import { WorldViewer } from './WorldViewer.js'
import { GasViewer } from './GasViewer.js'
import { STAND } from './info.js'
import { describeHere } from './card.js'
import '../view/view.css'
import './stand.css'

const SOLAR_DAY_H = { moon: 708.7, mercury: 4222.6, venus: 2802, mars: 24.66, titan: 382.7, io: 42.46, europa: 85.2, saturn: 10.6, uranus: 17.2, neptune: 16.1 }
const HAZY = { venus: 1, titan: 1 }
const MOVES = { venus: 'The haze', titan: 'The haze', io: 'The plume', saturn: 'The cloud', uranus: 'The cloud', neptune: 'The cloud' } // what drifts; nothing does on the others
const NAMES = { jupiter: 'Jupiter', earth: 'Earth', io: 'Io', europa: 'Europa', ganymede: 'Ganymede', callisto: 'Callisto', titan: 'Titan', triton: 'Triton' }
const span = (ms) => { const h = ms / 3.6e6; return h < 1 ? `${Math.round(h * 60)} minutes` : h < 48 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days` }

/** /stand/:world: a named place on another world, seen from the ground (or the cloud tops) at this moment. */
export default function StandMode({ world }) {
  const info = STAND[world], site = info ? siteFor(world) : null
  useEffect(() => { if (!info) navigate('/worlds', { replace: true }) }, [info])
  return info ? <Stand key={world} world={world} info={info} site={site} /> : null
}

function Stand({ world, info, site }) {
  useUnits()
  const from = useRef(new URLSearchParams(window.location.search).get('from') === 'weather') // Back returns to where you came from
  const canvasRef = useRef(null), viewerRef = useRef(null), pinRefs = useRef({})
  const [now, setNow] = useState(() => clockNow())
  const [sheet, setSheet] = useState('closed')
  const [actions, setActions] = useState(false)
  const [labels, setLabels] = useState(false)
  const [card, setCard] = useState(null)
  const [sleepOpen, setSleepOpen] = useState(false)
  const pv = usePreview(world, site.lat, site.lon, (mark) => {
    const t = clockNow(), v = viewerRef.current
    setNow(t); v?.setTime(t)
    if (v && !HAZY[world] && (mark === 'sunrise' || mark === 'sunset')) v.lookAt(v.sky.sun.az, 3)
  })
  const idle = useIdle(4000, pv.open || sheet === 'open' || !!card || sleepOpen || actions)
  const csite = useMemo(() => conditionsSite(site), [site])
  const hazy = !!HAZY[world]
  const pins = useMemo(() => (hazy ? [] : [['sun', 'Sun'], ...['earth', 'jupiter', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'triton'].filter((id) => info.look.includes(id) && !pointIds(world).some((p) => p.id === id)).map((id) => [id, NAMES[id]]), ...pointIds(world).filter((p) => ['venus', 'earth', 'jupiter', 'saturn'].includes(p.id)).map((p) => [p.id, p.name])]), [world, info, hazy])

  // the sleep timer dims the scene and fades the music
  const sleep = useSleepTimer()
  useEffect(() => { viewerRef.current?.setCalm(sleep.fade); setMusicSleep(sleep.fade); return () => setMusicSleep(0) }, [sleep.fade])
  const getListener = useCallback(() => { const l = viewerRef.current?.getLook(); return l ? listenerFromLook(l.az, l.alt) : null }, [])
  const snd = useSound({ scape: world, getListener, sleepGain: 1 - sleep.fade })
  const sndRef = useRef(snd); sndRef.current = snd
  const slept = useRef(false)
  useEffect(() => {
    if (sleep.done) { slept.current = true; stopMusicQuiet(); sndRef.current.stopQuiet() } else if (slept.current) { slept.current = false; if (getMusicState().pref === 'on') startMusic(false) }
  }, [sleep.done])

  useEffect(() => {
    const v = new (info.giant ? GasViewer : WorldViewer)(canvasRef.current, site, world)
    viewerRef.current = v
    v.setTime(clockNow())
    v.onStrike = (p) => sndRef.current.fire('thunder', p)
    v.onTap = (x, y) => { const o = v.pick(x, y); setCard(o ? describeHere(o, clockNow()) : null) }
    // the open worlds under a black sky open toward a low Sun, where the shadows are long
    const s = v.sky.sun
    if ((world === 'moon' || world === 'mercury' || info.giant) && s.alt > -0.5 && s.alt < 26) v.setHome(s.az + 6, 1)
    else v.setHome(...info.home)
    const q = new URLSearchParams(window.location.search) // screenshots: ?yaw=<azimuth>&pitch=<deg>&fov=<deg>
    if (q.has('yaw')) v.lookAt(Number(q.get('yaw')), Number(q.get('pitch') || 0))
    if (q.has('fov')) v.fov = v.targetFov = (Number(q.get('fov')) * Math.PI) / 180
    if (q.has('debug') || q.has('dbg')) window.__sky = v
    const id = setInterval(() => { if (document.hidden) return; const t = clockNow(); setNow(t); v.setTime(t) }, 4000)
    const place = createPinPlacer(canvasRef.current.parentElement)
    const stop = startLoop(() => {
      if (!v.sky) return
      const items = { sun: { alt: v.sky.sun.alt, az: v.sky.sun.az, vis: 1 } }
      for (const o of v.sky.objects) items[o.id] = o
      const taken = []
      for (const [pid] of pins) { const el = pinRefs.current[pid], o = items[pid]; 
        if (!el || !o) continue
        let r = o.kind === 'disc' ? Math.round((o.data.radius / Math.tan(v.fov / 2)) * window.innerHeight * 0.54) : 0
        const at = o.alt > -1 && o.vis > 0.12 ? v.project(o.alt, o.az) : null
        if (r > 46 && at && at.x + r + 90 > window.innerWidth && at.x - r - 90 < 0) r = 0 // the name stands clear of the disc, unless there is no room beside it
        if (el._r !== r) { el._r = r; el.style.setProperty('--r', `${r}px`) }
        place(el, at, taken, r)
      }
    })
    return () => { clearInterval(id); stop(); v.dispose(); viewerRef.current = null; if (window.__sky === v) delete window.__sky }
  }, [site, world, info, pins])

  const openPin = useCallback((id) => {
    const sk = viewerRef.current?.sky; if (!sk) return
    const o = id === 'sun' ? { kind: 'sun', id, name: 'Sun', data: sk.sun } : sk.objects.find((x) => x.id === id)
    if (o) setCard(describeHere(o, clockNow()))
  }, [])
  const goLook = (o) => {
    const v = viewerRef.current
    v?.lookAt(o.az, Math.max(o.alt, 3))
    if (v && o.id === 'earth') v.targetFov = (34 * Math.PI) / 180 // small from here: a closer look (Recenter widens the view again)
    setActions(false); setSheet('closed')
  }

  const shown = pv.on ? now : undefined // the cards follow the clock by themselves; in a preview they show its moment
  const sol = solarAt(world, site.lat, site.lon, now)
  const minute = Math.floor(now.getTime() / 600000)
  const ev = useMemo(() => sunEventsAt(world, site.lat, site.lon, new Date(minute * 600000)), [world, site, minute])
  const next = [ev.rise && ['Sunrise', ev.rise], ev.set && ['Sunset', ev.set]].filter(Boolean).sort((a, b) => a[1] - b[1])
  const covered = (viewerRef.current?.cover ?? 0) > 0.5 && sol.el > 0
  const dark = (covered || sol.el < (hazy ? -9 : -0.5)) && !pv.on
  const nextDay = useMemo(() => { // the next time the Sun stands at a good height for looking at the land
    if (!dark) return null
    const t0 = minute * 600000, el = (t) => solarAt(world, site.lat, site.lon, new Date(t)).el; let best = null, top = -90
    const step = (SOLAR_DAY_H[world] || 24) * 3.6e6 / 48
    for (let i = 1; i <= 50; i++) { const e = el(t0 + i * step); if (e > 14 && !(worldSky(world, site, new Date(t0 + i * step), { stars: false }).sunCover > 0.02)) return t0 + i * step; if (e > top) { top = e; best = t0 + i * step } }
    return top > 1 ? best : null
  }, [dark, world, site, minute])
  const state = sol.el > 12 ? 'Day' : sol.el > 0 ? 'Low Sun' : hazy && sol.el > -9 ? 'Twilight' : 'Night'
  const loaded = useSceneLoaded(() => !!viewerRef.current?.loaded, world)
  const sky = viewerRef.current?.sky, eclipse = covered
  const targets = sky && !hazy ? [{ id: 'sun', name: 'The Sun', alt: sky.sun.alt, az: sky.sun.az, up: sky.sun.alt > -0.3 }, ...sky.objects.filter((o) => o.kind !== 'star' && !o.data?.hidden && !(info.giant && o.vis < 0.12)).sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0)).map((o) => ({ id: o.id, name: o.name, alt: o.alt, az: o.az, up: o.alt + (o.data?.radius ?? 0) * 57.3 > 0 }))].filter((o, i) => o.up || i === 0) : []
  const where = (o) => (o.up ? `${Math.max(0, Math.round(o.alt))}° up, ${compassWord(o.az)}` : 'below the horizon')

  return (
    <div className={`v-root mars-root stand-root ${idle ? 'idle' : ''}`} style={{ '--accent': `var(--accent-${world}, var(--accent-jupiter))` }}>
      <canvas ref={canvasRef} className="v-canvas" />
      <div className="v-scrim" />
      {pins.map(([id, name]) => (
        <button key={id} ref={(el) => (pinRefs.current[id] = el)} className={`v-pin ${id === 'sun' ? '' : 'tag'} ${labels || sheet === 'open' ? 'show' : ''} ${id}`} aria-label={name} onClick={() => openPin(id)}>
          <span className="v-pin-dot" /><span className="v-pin-label">{name}</span>
        </button>
      ))}
      <SceneLoading name={WORLD_NAMES[world]} loaded={loaded} failed={!loaded && !!viewerRef.current?.failed} />
      <TopBar onBack={() => navigate(from.current ? `/weather/${world}` : '/worlds')} right={<><IconButton label="Recenter the view" onClick={() => viewerRef.current?.recenter()}><IconRecenter /></IconButton><IconButton label="Options" on={actions} onClick={() => setActions(true)}><IconMore /></IconButton></>}>
        <h1 className="tb-title t-display">{site.name}</h1>
        <div className="tb-sub t-mono">{clock12(sol.hours)} <span className="v-dot">·</span> {eclipse ? 'Eclipse' : state}</div>
        {(sol.el < (hazy ? -9 : -0.5) || eclipse) && <div className="v-cap">{eclipse ? `${world === 'moon' ? 'Earth' : 'Jupiter'} has covered the Sun. Sunlight glows through its air. Brightened.` : info.night}</div>}
        {!pv.on && !pv.open && dark && nextDay && <button className="v-chip st-day" onClick={() => pv.set(nextDay - clockNow(), 'day')}>{eclipse ? 'See daylight' : 'It is night here. See daylight'}</button>}
        {pv.on && !pv.open && <button className="v-chip st-day" onClick={pv.live}>Previewing daylight. Back to live</button>}
      </TopBar>

      <Sheet open={actions} onClose={() => setActions(false)} title={site.name}>
        <PreviewRow p={pv} onOpen={() => { setActions(false); setSheet('closed') }} />
        {MOVES[world] && <MotionRow />}
        {targets.filter((t) => t.up).slice(0, 4).map((t) => <div className="m-row" key={t.id}><span><b>Look at {t.name.replace('The', 'the')}</b><small>{where(t)}</small></span><button className="seg-btn" onClick={() => goLook(t)}>Look</button></div>)}
        {!hazy && <div className="m-row"><span><b>What to look for</b><small>Labels on the Sun, planets and moons</small></span><button className="seg-btn" onClick={() => { setLabels(!labels); setActions(false) }}>{labels ? 'Hide' : 'Show'}</button></div>}
        <WindowRows onDone={() => setActions(false)} />
        <SoundRow snd={snd} world={world} />
        <MusicRow />
        <div className="m-row"><span><b>Sleep timer</b></span><SleepButton on={sleep.active} onClick={() => { setActions(false); setSleepOpen(true) }} /></div>
        <div className="m-row"><span><b>Night mode</b></span><NightButton /></div>
      </Sheet>
      <SleepSheet open={sleepOpen} onClose={() => setSleepOpen(false)} timer={sleep} />
      <SleepVeil fade={sleep.fade} done={sleep.done} onWake={sleep.cancel} />

      {card && (
        <div className="v-card glass" onClick={() => setCard(null)}>
          <div className="v-card-head"><div className="v-card-title t-display">{card.title}</div><span className="v-card-kind t-mono">{card.kindLabel}</span></div>
          <div className="v-card-body">{L(card.what)}</div>
          <dl className="v-card-rows">{card.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="t-mono">{L(v)}</dd></div>)}</dl>
        </div>
      )}

      <PeekSheet state={sheet === 'open' ? 'half' : 'peek'} setState={(s) => setSheet(s === 'peek' ? 'closed' : 'open')} label="Conditions" peek={<><PreviewBar p={pv} /><ConditionsStrip body={world} site={csite} date={shown} className="st-cd" /></>}>
        {sheet === 'open' && (
          <div className="v-body">
            <Section title="Why it looks like this">
              <p className="v-note">3D reconstruction, not a photograph. {info.based}</p>
              <p>{L(info.about)}</p>
              {info.extra && <p>{L(info.extra)}</p>}
              {info.lightning && <p><b>Lightning:</b> {L(info.lightning)}</p>}
              <SoundNote world={world} />
              {MOVES[world] && <MotionNote what={MOVES[world]} lightning={world === 'saturn'} />}
              <p className="v-small"><b>What is real:</b> {L(info.real)}</p>
              <p className="v-small"><b>What is invented:</b> {L(info.made)}</p>
            </Section>
            <ConditionsCard body={world} site={csite} date={shown} />
            <Section title={pv.on ? 'Sky at the previewed time' : 'Sky now'}>
              <Readout label="Sun" tag={pv.on ? 'COMPUTED' : 'LIVE'} sub={next.map(([n, d]) => `${n} in ${span(d - now)}`).join('  ·  ') || (ev.polar === 'day' ? 'It does not set here at this season.' : 'It does not rise here at this season.')}>
                {sol.el > 0 ? `${Math.round(sol.el)}° above the horizon` : `${Math.round(-sol.el)}° below the horizon`}
              </Readout>
              <div className="v-list">{targets.map((t) => <button key={t.id} className="v-look" onClick={() => goLook(t)}><span className="v-look-title">{t.name}</span><span className="v-look-where t-mono">{where(t)}</span></button>)}</div>
              <p className="v-small">{WORLD_NAMES[world]}, {formatLatLon(site.lat, site.lon)}. Positions come from planetary ephemerides (astronomy-engine) and each world’s IAU rotation, for this moment. Stars are from the Hipparcos catalogue.</p>
            </Section>
          </div>
        )}
      </PeekSheet>
    </div>
  )
}
