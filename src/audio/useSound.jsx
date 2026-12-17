import { useCallback, useEffect, useRef, useState } from 'react'
import { SoundEngine } from './engine.js'
import { SCAPES } from './scapes.js'
import { IconSound } from '../ui/Icons.jsx'
import { startLoop } from '../lib/perf/power.js'
import { onSoundVolume, effectiveSound } from '../lib/audio/musicStore.js'

const KEY = 'drift.sound'
export const readSoundPref = () => { try { return localStorage.getItem(KEY) } catch { return null } } // 'on' | 'off' | null
const writeSoundPref = (v) => { try { localStorage.setItem(KEY, v) } catch { /* private mode: not remembered */ } }

/**
 * Sound for a View screen. It stays silent until the user taps:
 *  - first touch shows a calm "Tap for sound" hint that fades by itself (only if no choice is stored);
 *  - the sound button toggles it, and the choice is remembered (localStorage);
 *  - if the last choice was "on", the first tap anywhere resumes it (browsers need that gesture).
 * `state` is pushed to the soundscape (e.g. { sunAlt }); `getListener()` returns { fwd, up } in the
 * audio frame each frame, so thunder and gusts stay where they are in the world as you turn.
 */
export function useSound({ scape, state, getListener, sleepGain = 1 }) {
  const engineRef = useRef(null)
  const [on, setOn] = useState(false)
  const [hint, setHint] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state
  const listenerRef = useRef(getListener)
  listenerRef.current = getListener
  const supported = SoundEngine.supported()

  const engine = useCallback(() => (engineRef.current ||= new SoundEngine(SCAPES)), [])
  const start = useCallback(async () => {
    if (!supported) return false
    const ok = await engine().play(scape, stateRef.current)
    setOn(ok)
    setHint(false)
    return ok
  }, [engine, scape, supported])

  const startRemembered = useCallback(async () => { if (await start()) writeSoundPref('on') }, [start])
  const toggle = useCallback(async () => {
    if (on) { engine().stop(); setOn(false); writeSoundPref('off') } else await startRemembered()
  }, [on, startRemembered, engine])

  // first touch: show the hint (or quietly resume a remembered "on") ...
  useEffect(() => {
    if (!supported) return
    let hintTimer, shown = false
    const down = () => {
      if (shown || engineRef.current?.playing) return
      shown = true
      // the first-visit "Tap for music and sound" hint is shown once, app-wide, by <MusicHost/>
    }
    const up = () => { if (readSoundPref() === 'on' && !engineRef.current?.playing) start() }
    window.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); clearTimeout(hintTimer) }
  }, [supported, start])

  // the shared "Tap for music and sound" hint also starts this screen's sound
  useEffect(() => {
    const go = () => { if (readSoundPref() !== 'off') startRemembered() }
    window.addEventListener('drift:sound-start', go)
    return () => window.removeEventListener('drift:sound-start', go)
  }, [startRemembered])
  // the user's Sound volume (and the music/sound balance)
  useEffect(() => onSoundVolume((v) => engineRef.current?.setUserVolume(v)), [])
  useEffect(() => { if (on) engineRef.current?.setUserVolume(effectiveSound()) }, [on])

  // ... and keep the soundscape in step with the sky and with where you look
  useEffect(() => { if (on) engineRef.current?.update(state) }, [on, state])
  useEffect(() => {
    if (!on) return
    const loop = () => {
      const l = listenerRef.current?.()
      if (l) engineRef.current?.setListener(l.fwd, l.up)
    }
    return startLoop(loop, { fps: () => 20 }) // the listener only needs to turn smoothly, not at 60 Hz
  }, [on])
  useEffect(() => { engineRef.current?.setSleepGain(sleepGain) }, [sleepGain])
  useEffect(() => () => engineRef.current?.dispose(), [])
  // debug: ?audiodebug exposes the engine so headless runs can read its level
  useEffect(() => { if (new URLSearchParams(window.location.search).has('audiodebug')) window.__sound = { engine: engineRef, start } }, [start])

  const stopQuiet = useCallback(() => { engineRef.current?.stop(); setOn(false) }, []) // sleep timer ended: not a user choice
  const fire = useCallback((e, a) => engineRef.current?.fire(e, a), [])
  return { on, toggle, hint, setHint, start: startRemembered, stopQuiet, fire, supported }
}

// "Tap for sound": a calm pill that appears on first touch and fades by itself.
export function SoundHint({ show, onTap }) {
  if (!show) return null
  return (
    <button className="sound-hint glass" onClick={onTap}>
      <IconSound off={false} width={18} height={18} />
      <span>Tap for sound</span>
    </button>
  )
}
