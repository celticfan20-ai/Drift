import { useCallback, useEffect, useRef, useState } from 'react'
import { SoundEngine } from './engine.js'
import { SCAPES } from './scapes.js'
import { isAirless } from './worlds.js'
import { IconSound } from '../ui/Icons.jsx'
import { startLoop } from '../lib/perf/power.js'
import { onSoundVolume, effectiveSound, setSceneSound } from '../lib/audio/musicStore.js'

const KEY = 'drift.sound', SUIT = 'drift.sound.suit' // the suit hum on airless worlds is its own choice: switching it off keeps the wind elsewhere
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode: not remembered */ } }
export const readSoundPref = (scape) => (isAirless(scape) ? read(SUIT) : null) ?? read(KEY) // 'on' | 'off' | null
const writeSoundPref = (v, scape) => write(isAirless(scape) ? SUIT : KEY, v)

/**
 * Sound for a View screen. It stays silent until the user taps:
 *  - the sound button toggles it, and the choice is remembered (localStorage);
 *  - if the last choice was "on", the first tap anywhere resumes it (browsers need that gesture).
 * `state` is pushed to the soundscape (e.g. { windMs }); `getListener()` returns { fwd, up } in the
 * audio frame each frame, so thunder and gusts stay where they are in the world as you turn.
 */
export function useSound({ scape, state, getListener, sleepGain = 1 }) {
  const engineRef = useRef(null)
  const [on, setOn] = useState(false)
  const [hint, setHint] = useState(false)
  const stopped = useRef(false) // the sleep timer ended it: a stray tap must not bring it back
  const stateRef = useRef(state)
  stateRef.current = state
  const listenerRef = useRef(getListener)
  listenerRef.current = getListener
  const supported = SoundEngine.supported()

  const engine = useCallback(() => (engineRef.current ||= new SoundEngine(SCAPES)), [])
  const start = useCallback(async () => {
    if (!supported || !scape) return false
    stopped.current = false
    const ok = await engine().play(scape, stateRef.current)
    setOn(ok)
    setHint(false)
    return ok
  }, [engine, scape, supported])

  const startRemembered = useCallback(async () => { if (await start()) writeSoundPref('on', scape) }, [start, scape])
  const toggle = useCallback(async () => {
    if (on) { engine().stop(); setOn(false); writeSoundPref('off', scape) } else await startRemembered()
  }, [on, startRemembered, engine, scape])

  // a remembered "on" comes back by itself if this page has already been unlocked by a tap, or else on the first tap.
  // Any later tap also wakes sound that a phone call or the lock screen left paused.
  useEffect(() => {
    if (!supported || !scape) return undefined
    const go = () => { if (engineRef.current?.playing) engineRef.current.nudge(); else if (readSoundPref(scape) === 'on' && !stopped.current) start() }
    if (SoundEngine.unlocked()) go()
    window.addEventListener('pointerup', go, { passive: true })
    return () => window.removeEventListener('pointerup', go)
  }, [supported, start, scape])

  // the shared "Tap for music and sound" hint also starts this screen's sound
  useEffect(() => {
    const go = () => { if (readSoundPref(scape) !== 'off') startRemembered() }
    window.addEventListener('drift:sound-start', go)
    return () => window.removeEventListener('drift:sound-start', go)
  }, [startRemembered, scape])
  // the user's Sound volume (and the music/sound balance)
  useEffect(() => onSoundVolume((v) => engineRef.current?.setUserVolume(v)), [])
  useEffect(() => { if (on) engineRef.current?.setUserVolume(effectiveSound()) }, [on])

  useEffect(() => { if (!on) return undefined; setSceneSound(scape); return () => setSceneSound(null) }, [on, scape]) // the music makes room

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
  useEffect(() => { engineRef.current?.setSleepGain(sleepGain); if (sleepGain === 1) stopped.current = false }, [sleepGain, on])
  useEffect(() => () => { engineRef.current?.dispose(); engineRef.current = null }, [])
  // debug: ?audiodebug exposes the engine so headless runs can read its level
  useEffect(() => { if (new URLSearchParams(window.location.search).has('audiodebug')) window.__sound = { engine: engineRef, start } }, [start])

  const stopQuiet = useCallback(() => { stopped.current = true; engineRef.current?.stop(); setOn(false) }, []) // sleep timer ended: not a user choice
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
