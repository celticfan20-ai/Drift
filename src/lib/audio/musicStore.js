// One shared music engine for the whole app, plus the user's choices (on/off, volumes, balance).
// Everything is remembered in localStorage (try/catch: private mode just forgets).
import { useSyncExternalStore } from 'react'
import { MusicEngine } from './music.js'
import { isSaver } from '../perf/power.js'
import { isAirless } from '../../audio/worlds.js'

const K = { on: 'drift.music', mv: 'drift.music.vol', sv: 'drift.sound.vol', bal: 'drift.mix.balance' }
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, String(v)) } catch { /* not remembered */ } }
const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d }

let state = { pref: read(K.on), playing: false, musicVol: num(read(K.mv), 0.7), soundVol: num(read(K.sv), 0.8), balance: num(read(K.bal), 0.5), place: { world: 'earth', name: 'Earth', time: 'day' } }
const subs = new Set()
const emit = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
export const useMusicState = () => useSyncExternalStore(subscribe, () => state, () => state)
export const getMusicState = () => state

let engine = null
export const getMusic = () => (engine ||= new MusicEngine({ saver: isSaver }))
export const musicSupported = () => MusicEngine.supported()

// "Music + sound" balance: 0 = sound only, 0.5 = both at their own volume, 1 = music only.
// The favoured side stays at its volume and the other glides down.
export const musicMul = (b) => Math.min(1, 2 * b)
export const soundMul = (b) => Math.min(1, 2 * (1 - b))
export const effectiveMusic = (s = state) => s.musicVol * musicMul(s.balance)
export const effectiveSound = (s = state) => s.soundVol * soundMul(s.balance)

const apply = () => {
  engine?.setVolume(effectiveMusic())
  soundSubs.forEach((f) => f(effectiveSound()))
}
const soundSubs = new Set()
/** Existing nature sounds listen here: cb(volume 0..1) is called now and on every change. */
export function onSoundVolume(cb) { soundSubs.add(cb); cb(effectiveSound()); return () => soundSubs.delete(cb) }

let wanted = false // a start that is still waking up when a stop comes must not play after all
export async function startMusic(remember = true) {
  if (!musicSupported()) return false
  const m = getMusic()
  m.setVolume(effectiveMusic())
  m.setDuck(duckFor(soundOn))
  wanted = true
  const ok = await m.start()
  if (!wanted) { m.stop(); return false }
  if (ok) { emit({ playing: true, pref: remember ? 'on' : state.pref }); if (remember) write(K.on, 'on') }
  return ok
}
export function stopMusic(remember = true) {
  wanted = false
  engine?.stop()
  emit({ playing: false, pref: remember ? 'off' : state.pref })
  if (remember) write(K.on, 'off')
}
export const toggleMusic = (remember = true) => (state.playing ? stopMusic(remember) : startMusic(remember))
/** The sleep timer ended: stop without changing the remembered choice. */
export const stopMusicQuiet = () => { if (state.playing) stopMusic(false); else wanted = false }
/** Leaving a place that had its own on/off choice: go back to the remembered one. */
export const restoreMusic = () => { if (state.pref !== 'on') stopMusicQuiet(); else if (!state.playing && engine?.ctx) startMusic(false) }

export function setMusicVolume(v) { write(K.mv, v); emit({ musicVol: v }); apply() }
export function setSoundVolume(v) { write(K.sv, v); emit({ soundVol: v }); apply() }
export function setBalance(b) { write(K.bal, b); emit({ balance: b }); apply() }
export const setMusicSleep = (fade, tau) => engine?.setSleep(fade, tau)

/** Which world and time of day to play: { world, name, time, weights } from place.js. Called about once a second. */
export function setMusicPlace(p) {
  getMusic().setPlace(p.world, p.weights)
  if (p.world !== state.place.world || p.time !== state.place.time) emit({ place: { world: p.world, name: p.name, time: p.time } })
}
/** "Music: Mars, sunset" */
export const musicLabel = (s = state) => `Music: ${s.place.name}, ${s.place.time}`

// What the open scene adds: another spot, its own clock (`now`), or the light in view. It counts only on the page that set it.
let view = null
export const setMusicView = (v) => { view = v && { ...v, path: window.location.pathname } }
export const getMusicView = () => (view?.path === window.location.pathname ? view : null)

// While a world's own sound plays, the music steps back so it stays under the wind and never covers it (levels measured with both at
// their first-run volumes: the winds sit near -33 dBA, a full day of music near -30 without this).
// Neptune's supersonic wind is loud, Titan's is faint; the suit hum of an airless world is a whisper.
const ROOM = { neptune: 0.7, titan: 0.24, jupiter: 0.5, saturn: 0.45, venus: 0.45, uranus: 0.34 }
export const duckFor = (world) => (!world ? 1 : ROOM[world] ?? (isAirless(world) ? 0.36 : 0.42))
let soundOn = null
/** A scene's sound went on (world id) or off (null). */
export function setSceneSound(world) { soundOn = world; engine?.setDuck(duckFor(world)) }
export const setMusicHidden = (h) => engine?.setHidden(h)
