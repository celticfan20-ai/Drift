// One shared music engine for the whole app, plus the user's choices (on/off, volumes, balance).
// Everything is remembered in localStorage (try/catch: private mode just forgets).
import { useSyncExternalStore } from 'react'
import { MusicEngine } from './music.js'
import { isSaver } from '../perf/power.js'

const K = { on: 'drift.music', mv: 'drift.music.vol', sv: 'drift.sound.vol', bal: 'drift.mix.balance' }
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, String(v)) } catch { /* not remembered */ } }
const num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d }

let state = { pref: read(K.on), playing: false, musicVol: num(read(K.mv), 0.7), soundVol: num(read(K.sv), 0.8), balance: num(read(K.bal), 0.5) }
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

export async function startMusic(remember = true) {
  if (!musicSupported()) return false
  const m = getMusic()
  m.setVolume(effectiveMusic())
  const ok = await m.start()
  if (ok) { emit({ playing: true, pref: remember ? 'on' : state.pref }); if (remember) write(K.on, 'on') }
  return ok
}
export function stopMusic(remember = true) {
  engine?.stop()
  emit({ playing: false, pref: remember ? 'off' : state.pref })
  if (remember) write(K.on, 'off')
}
export const toggleMusic = () => (state.playing ? stopMusic(true) : startMusic(true))
/** The sleep timer ended: stop without changing the remembered choice. */
export const stopMusicQuiet = () => { if (state.playing) stopMusic(false) }

export function setMusicVolume(v) { write(K.mv, v); emit({ musicVol: v }); apply() }
export function setSoundVolume(v) { write(K.sv, v); emit({ soundVol: v }); apply() }
export function setBalance(b) { write(K.bal, b); emit({ balance: b }); apply() }
export const setMusicSleep = (fade, tau) => engine?.setSleep(fade, tau)
export const setMusicMood = (id) => getMusic().setMood(id)
export const setMusicHidden = (h) => engine?.setHidden(h)
