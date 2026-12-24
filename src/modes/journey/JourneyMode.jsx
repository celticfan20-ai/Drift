import { useCallback, useEffect, useRef, useState } from 'react'
import { navigate } from '../../lib/router.js'
import { whenReleased } from '../../lib/gl/contexts.js'
import { keepAwake } from '../../lib/ambient.js'
import { startMusic, restoreMusic, setMusicView, musicSupported } from '../../lib/audio/musicStore.js'
import { WatchClock } from '../watch/clock.js'
import { useIdle } from '../../ui/Chrome.jsx'
import Screen from '../../ui/layout/Screen.jsx'
import { STOPS, STOP_S, MINUTES, wordAt } from './stops.js'
import '../watch/watch.css'
import './journey.css'

const FADE = 5000
/** The Night journey: twenty calm minutes from home to another galaxy. It never dims and never ends by itself: the last place stays. */
export default function JourneyMode() {
  const [on, setOn] = useState(() => new URLSearchParams(location.search).has('go'))
  if (on) return <Ride onLeave={() => setOn(false)} />
  return (
    <Screen className="jo-intro" title="Night journey" lede={`About ${MINUTES} minutes, from home to another galaxy. ${STOPS.length} places, a few quiet words at each.`} back={{ label: 'Home', onClick: () => navigate('/') }}>
      <button className="jo-begin" onClick={() => { if (musicSupported()) startMusic(false); setOn(true) }}>Begin</button>
      <p className="jo-note">Pause or skip at any time, or drag to look around. The screen stays on, and the last place stays for as long as you like.</p>
      <ol className="jo-stops">{STOPS.map((s) => <li key={s.id}><img src={`/watch/cards/${s.id}.webp`} alt="" loading="lazy" decoding="async" /><span>{s.scene.name}</span></li>)}</ol>
    </Screen>
  )
}

function Ride({ onLeave }) {
  const host = useRef(null), veil = useRef(null), live = useRef({ i: -1, inst: null, t: 0, busy: false, dead: false })
  const [at, setAt] = useState(0), [paused, setPaused] = useState(false), [word, setWord] = useState(-1), [failed, setFailed] = useState(false)
  const idle = useIdle(4500, paused, true), pausedRef = useRef(false); pausedRef.current = paused

  const go = useCallback(async (i) => {
    const L = live.current; if (L.busy || L.dead || i >= STOPS.length) return
    L.busy = true; setWord(-1); setFailed(false)
    try {
      const S = STOPS[i], { default: Scene } = await S.scene.load() // the code first, while the old picture still moves
      if (L.dead) return
      if (L.inst) { // hold its last picture over the change, then let that fade
        const st = L.inst.stage, from = st.renderer.domElement, v = veil.current
        try { st.finish(); v.width = Math.min(from.width, 1320); v.height = Math.round(v.width * from.height / from.width); v.getContext('2d').drawImage(from, 0, 0, v.width, v.height) } catch { v.getContext('2d').clearRect(0, 0, v.width, v.height) }
        v.style.transition = 'none'; v.style.opacity = '1'; void v.offsetWidth
        L.inst.dispose(); L.inst = null; await whenReleased(); if (L.dead) return
      }
      const clock = new WatchClock(S.scene.rate), inst = new Scene(host.current, { clock, params: new URLSearchParams(S.view ? `view=${S.view}` : '') }); L.inst = inst
      const f = inst.frame.bind(inst); inst.frame = (dt, t) => { const d = pausedRef.current ? 0 : dt; clock.tick(d); f(d, t) }
      inst.changed = () => {}; inst.stage.onHold = () => {}
      await inst.load(); if (L.dead) return
      window.__scene = inst; L.i = i; L.t = 0; setAt(i)
      const o = inst.readout?.(); setMusicView({ world: S.scene.hum || 'pleiades', el: o?.sun?.el ?? -30 })
      setTimeout(() => { const v = veil.current; if (v && !L.dead) { v.style.transition = `opacity ${FADE}ms ease-in-out`; v.style.opacity = '0' } }, 700)
      STOPS[i + 1]?.scene.load().catch(() => {})
    } catch (e) { console.error('journey', e); if (!L.dead) { L.i = i; L.t = 0; setAt(i); setFailed(true) } } finally { L.busy = false }
  }, [])
  useEffect(() => {
    const L = live.current; L.dead = false; const sleep = keepAwake(); go(Math.min(STOPS.length - 1, Number(new URLSearchParams(location.search).get('stop')) || 0))
    const id = setInterval(() => {
      if (pausedRef.current || document.hidden || L.busy || L.i < 0) return
      L.t += 0.25; setWord(wordAt(L.t)); if (L.t >= STOP_S && L.i < STOPS.length - 1) go(L.i + 1)
    }, 250)
    return () => { L.dead = true; clearInterval(id); sleep(); setMusicView(null); restoreMusic(); if (window.__scene === L.inst) window.__scene = null; try { L.inst?.dispose() } catch { /* already gone */ } L.inst = null }
  }, [go])

  const S = STOPS[at], last = at === STOPS.length - 1
  return (
    <div className={`w-root jo ${idle ? 'calm' : ''}`}>
      <div className="w-host" ref={host} role="img" aria-label={S.scene.name} />
      <canvas className="jo-veil" ref={veil} aria-hidden="true" />
      <div className="jo-low" aria-hidden="true" />
      <p className={`jo-word ${word >= 0 ? 'show' : ''}`} aria-live="polite">{word >= 0 ? S.words[word] : S.words[Math.max(0, S.words.length - 1)]}</p>
      <div className="jo-bar">
        <div className="jo-dots" aria-label={`Stop ${at + 1} of ${STOPS.length}: ${S.scene.name}`}>{STOPS.map((s, i) => <i key={s.id} className={i === at ? 'on' : i < at ? 'was' : ''} />)}</div>
        <div className="jo-name">{S.scene.name}{failed ? ' could not open' : ''}</div>
        <div className="w-row">
          <button className="w-pill glass" onClick={onLeave}>End</button><span className="w-gap" />
          <button className={`w-pill glass ${paused ? 'on' : ''}`} aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Go on' : 'Pause'}</button>
          {last ? <button className="w-pill glass" onClick={() => navigate(`/watch/${S.id}`)}>Stay here</button> : <button className="w-pill glass" onClick={() => { setPaused(false); go(at + 1) }}>Skip</button>}
        </div>
      </div>
    </div>
  )
}
