import { useCallback, useEffect, useRef, useState } from 'react'
import { lightLeft, PLACE_LIGHT } from '../../lib/astro/light.js'
import TopBar from '../../ui/layout/TopBar.jsx'
import { Sheet } from '../../ui/layout/Sheet.jsx'
import { IconButton, useIdle } from '../../ui/Chrome.jsx'
import { IconInfo, IconMusic, IconRecenter } from '../../ui/Icons.jsx'
import { SceneLoading } from '../../ui/SceneLoading.jsx'
import { WindowRows } from '../../ui/Ambient.jsx'
import { TiltButton } from '../../ui/TiltRow.jsx'
import { useSound } from '../../audio/useSound.jsx'
import { SoundRow, SoundNote } from '../../ui/SoundRow.jsx'
import { MusicRow } from '../../ui/MusicButton.jsx'
import { tiltSupported } from '../../lib/tilt.js'
import { useMusicState, musicSupported, stopMusicQuiet, restoreMusic, toggleMusic, setMusicView, musicLabel } from '../../lib/audio/musicStore.js'
import { now } from '../../lib/astro/clock.js'
import { L, useUnits } from '../../lib/units.js'
import { navigate } from '../../lib/router.js'
import { visitFor } from '../map/atlas.js'
import { WatchClock } from './clock.js'
import './watch.css'

const SPEED = 'drift.watch.speed'
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

/** One Watch scene, full screen. Everything on top of the picture hides after a few seconds; a tap brings it back. */
export default function WatchScene({ scene: W }) {
  const host = useRef(null), api = useRef(null), clock = useRef(null), sun = useRef(null)
  const [speed, setSpeed] = useState(() => (new URLSearchParams(location.search).get('speed') || read(SPEED)) === 'real' ? 'real' : 'relaxed')
  const [loaded, setLoaded] = useState(false), [failed, setFailed] = useState(false), [cover, setCover] = useState(false)
  const [then, setThen] = useState(false), [info, setInfo] = useState(false), [moved, setMoved] = useState(false), [out, setOut] = useState(null)
  useUnits() // the scenes write metric; L() shows it in the units chosen in More
  const snd = useSound({ scape: W.hum || null })
  const mu = useMusicState(), music = mu.playing
  const idle = useIdle(4500, info || !loaded || failed, true), hidden = idle
  const [epoch, setEpoch] = useState(() => W.epochs?.find((e) => e.id === new URLSearchParams(location.search).get('epoch'))?.id || 'now')
  if (!clock.current) { clock.current = new WatchClock(speed === 'real' ? 1 : W.rate); const e = W.epochs?.find((x) => x.id === epoch); if (e?.at) clock.current.setEpoch(e.id, e.at) }

  useEffect(() => {
    let dead = false, inst = null, timer = 0, last = performance.now()
    ;(async () => {
      try {
        const { default: Scene } = await W.load()
        if (dead) return
        inst = api.current = new Scene(host.current, { clock: clock.current, params: new URLSearchParams(location.search) })
        const f = inst.frame.bind(inst); inst.frame = (dt, t) => { clock.current.tick(dt); f(dt, t) }
        inst.stage.onHold = () => setMoved(true)
        inst.changed = () => { if (dead) return; const o = inst.readout(); setOut(o); if (o?.view) setView(o.view); if (!inst.stage.look.held) setMoved(false) }
        await inst.load()
        if (dead) return
        window.__scene = inst
        setOut(inst.readout()); setLoaded(true)
        timer = setInterval(() => { if (!document.hidden) setOut(inst.readout()) }, 500)
      } catch (e) { if (!dead) { console.error('watch', e); setFailed(true) } }
    })()
    return () => { dead = true; clearInterval(timer); void last; if (window.__scene === inst) window.__scene = null; try { inst?.dispose() } finally { api.current = null } }
  }, [W])
  // music stays off in here until its button is tapped; outside, your own choice comes back
  useEffect(() => { stopMusicQuiet(); return () => { setMusicView(null); restoreMusic() } }, [])
  // it follows the light in the picture: how high the Sun stands there, and whether it is climbing
  useEffect(() => {
    const s = out?.sun; if (!s || !Number.isFinite(s.el)) return
    const was = sun.current, rising = s.rising ?? (was && Math.abs(s.el - was.el) > 0.01 ? s.el > was.el : was?.rising)
    sun.current = { el: was && Math.abs(s.el - was.el) <= 0.01 ? was.el : s.el, rising }
    setMusicView({ el: s.el, rising })
  }, [out])

  const pick = useCallback(async (s) => {
    setSpeed(s); write(SPEED, s)
    const jump = clock.current.setRate(s === 'real' ? 1 : W.rate)
    if (Math.abs(jump) > 5000 && api.current?.jump) { setCover(true); await api.current.jump(); setCover(false); setOut(api.current?.readout() ?? null) }
  }, [W])
  const covered = async (f) => { setCover(true); if (api.current) api.current.card = null; try { await f() } finally { setCover(false); setMoved(false); setOut(api.current?.readout() ?? null) } }
  const [view, setView] = useState(() => new URLSearchParams(location.search).get('view') || W.views?.[0].id)
  const pickView = (v) => { setView(v.id); covered(() => api.current?.view?.(v.id)) }
  const pickEpoch = (e) => { if (e.id === epoch) return; setEpoch(e.id); clock.current.setEpoch(e.id, e.at); covered(() => api.current?.again?.()) }
  const recenter = () => { api.current?.stage.look.recenter(); setMoved(false) }

  // beside a star its light is only days old: this is for things seen from home
  const fromHome = !out?.flying && !(W.id === 'pleiades' && view !== 'sky'), light = fromHome && PLACE_LIGHT[W.id] ? lightLeft(PLACE_LIGHT[W.id], now()) : null
  const canPoint = W.point && tiltSupported() && !out?.flying && (!W.views || view === W.point)
  const real = speed === 'real', trip = () => covered(() => api.current?.trip?.())
  const time = out?.date ? out.date.toLocaleTimeString([], { ...(Math.abs(out.date - now()) > 72e6 && { weekday: 'long' }), hour: 'numeric', minute: '2-digit' }) : ''
  const goTo = W.id === 'sky' && out?.card ? visitFor(out.card) : null
  return (
    <div className={`w-root ${hidden ? 'calm' : ''}`}>
      <div className="w-host" ref={host} aria-label={W.name} role="img" />
      <SceneLoading name={W.world} loaded={loaded && !cover} failed={failed} />
      <div className="w-shade" aria-hidden="true" />
      <TopBar right={<><TiltButton /><IconButton label="About this view" onClick={() => setInfo(true)}><IconInfo /></IconButton></>} />
      {loaded && !failed && (out?.skipTo || out?.note || out?.card || (then && light)) && (
        <div className="w-note" role="status">
          {out.skipTo && <b>Skipping ahead to {out.skipTo.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b>}
          {out.card && <b>{out.card.name}</b>}{out.card && <span>{L(out.card.fact)}</span>}{out.card && fromHome && lightLeft(out.card.name) && <span className="w-then">{lightLeft(out.card.name).text}</span>}
          {goTo && <button className="w-go" onClick={() => navigate(goTo)}>Go there</button>}
          {then && light && !out.card && <><b>Light’s travel time</b><span>{light.text}</span></>}
          {out.note && <span>{out.note}</span>}
        </div>
      )}
      {loaded && !failed && (
        <div className="w-foot">
          <div className="w-text" aria-live="off">
            {out?.light && <div className="t-eyebrow w-light">{out.light}</div>}
            <h1 className="w-title t-display">{out?.title || W.name}</h1>
            <p className="w-sub t-mono">{L(out?.line)}</p>
            {light && <button className="w-ago" aria-pressed={then} onClick={() => setThen(!then)}>{then ? 'Hide' : 'When this light left'}</button>}
            <p className="w-speed">{out?.still ? out.still : real ? (out?.realNote || 'Real speed, right now.') : (out?.fastNote || `Time is sped up ${W.rate} times.`)}{W.clocked && time && epoch === 'now' ? ` Showing ${time}, your time.` : ''}</p>
          </div>
          {W.views && <div className="w-row"><div className="seg w-seg" role="group" aria-label="What to see">{W.views.map((v) => <button key={v.id} className={!out?.flying && view === v.id ? 'on' : ''} aria-pressed={!out?.flying && view === v.id} onClick={() => pickView(v)}>{v.label}</button>)}</div></div>}
          {(W.epochs || W.again) && <div className="w-row">
            {W.epochs && <div className="seg w-seg" role="group" aria-label="Day">{W.epochs.map((e) => <button key={e.id} className={epoch === e.id ? 'on' : ''} aria-pressed={epoch === e.id} onClick={() => pickEpoch(e)}>{e.label}</button>)}</div>}
            <span className="w-gap" />
            {W.again && <button className="w-pill glass" onClick={() => covered(() => api.current?.again?.())}>{W.again}</button>}
          </div>}
          <div className="w-row">
            {W.trip ? <button className={`w-pill w-trip glass ${out?.flying ? 'on' : ''}`} aria-pressed={!!out?.flying} onClick={trip}>{out?.flying ? 'Stop' : W.trip}</button> : W.place ? null : <div className="seg w-seg" role="group" aria-label="Speed">{[['real', 'Real'], ['relaxed', 'Relaxed']].map(([k, l]) => <button key={k} className={speed === k ? 'on' : ''} aria-pressed={speed === k} onClick={() => pick(k)}>{l}</button>)}</div>}
            {canPoint && <button className={`w-pill w-trip glass ${out?.pointing ? 'on' : ''}`} aria-pressed={!!out?.pointing} onClick={() => api.current?.point().then(() => setOut(api.current?.readout() ?? null))}>{out?.pointing ? 'Stop pointing' : 'Point at the sky'}</button>}
            <span className="w-gap" />
            {moved && <button className="w-pill glass" onClick={recenter}><IconRecenter /> Recenter</button>}
            {musicSupported() && <button className={`w-pill glass ${music ? 'on' : ''}`} aria-label={music ? `${musicLabel(mu)}. Turn it off` : 'Quiet music'} aria-pressed={music} onClick={() => toggleMusic(false)}><IconMusic off={!music} /> Music</button>}
          </div>
          <p className="w-credit">{W.credit}</p>
        </div>
      )}
      <Sheet open={info} onClose={() => setInfo(false)} title={W.name}>
        <WindowRows onDone={() => setInfo(false)} />
        {W.hum && <SoundRow snd={snd} world={W.hum} />}
        <MusicRow remember={false} />
        <dl className="w-about">{(out?.about || W.about).map(([k, t]) => <div key={k}><dt className={`w-tag ${k.split(' ')[0].toLowerCase()}`}>{k}</dt><dd>{L(t)}</dd></div>)}</dl>
        {W.hum && <SoundNote world={W.hum} />}
        {W.stories && <><h3 className="w-h">Stories</h3><dl className="w-about">{W.stories.map(([k, t]) => <div key={k}><dt className="w-tag">{k}</dt><dd>{t}</dd></div>)}</dl></>}
        {light && <p className="w-more">Light’s travel time: {light.text}</p>}
        {out?.more && <p className="w-more">{L(out.more)}</p>}
        {info && api.current?.stage?.sharpness && <Sharpness stage={api.current.stage} />}
        <p className="w-more">{W.air ? '' : 'Space is silent. '}The music button plays calm music made by the app, which follows this world and the light in the picture: it is not a sound from space.</p>
        <p className="w-more">Drag to look around, pinch to zoom. The view stays where you leave it until you tap Recenter.</p>
        <p className="w-more">{W.credit}</p>
      </Sheet>
    </div>
  )
}

/** What the phone is holding at this moment, read from the picture itself. */
function Sharpness({ stage }) {
  const [v, set] = useState(() => stage.sharpness())
  useEffect(() => { const t = setInterval(() => set(stage.sharpness()), 1000); return () => clearInterval(t) }, [stage])
  return <p className="w-more">Picture right now: {v.w} by {v.h} pixels ({v.out.toFixed(1)}x){v.direct ? '' : `, built up over several frames drawn at ${v.ray.toFixed(1)}x`}. It softens if the phone falls behind and sharpens again after a calm stretch.</p>
}
