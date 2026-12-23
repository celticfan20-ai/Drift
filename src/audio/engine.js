import { onVisibility } from '../lib/perf/power.js'
import { setListener } from './synth.js'

// The one audio engine for the scenes. A named soundscape (scapes.js) plays through:
//   scape -> fade gain (on/off) -> sleep gain (timer) -> user volume -> limiter -> speakers.
// Nothing starts until play() is called from a tap (browsers require it). Every level change is a slow ramp, so nothing pops.
//
// All engines share one AudioContext. The first tap unlocks it and it then stays unlocked, so the next scene can fade in
// without another tap; it is paused whenever no scene is playing, so nothing sounds after you leave.

let shared = null
const active = new Set() // engines that are sounding, or still fading out
const wake = (ctx) => Promise.race([ctx.resume().then(() => ctx.state === 'running', () => false), new Promise((r) => setTimeout(() => r(ctx.state === 'running'), 700))]) // iOS may never answer when it wants a tap
/** Quick test: scene sound engines still sounding (or fading). */
export const activeSounds = () => active.size
let muted = false
/** Quick test: from the Start tap, unlock audio and keep it silent (sound still "plays", so leaks are caught). */
export function testAudio(on) {
  muted = on
  try { if (on && SoundEngine.supported()) { shared ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); wake(shared) } } catch { /* no audio */ }
}
const settle = () => { if (shared && !active.size) shared.suspend?.().catch?.(() => {}) }

/** iPhone: web audio obeys the ring/silent switch unless the page says it is playing media (iOS 16.4 and later). The user asked for sound, so say so. */
export function claimPlayback(nav = globalThis.navigator) {
  try { if (nav?.audioSession && nav.audioSession.type !== 'playback') { nav.audioSession.type = 'playback'; return true } } catch { /* older iOS: the silent switch mutes it */ }
  return false
}

/** Can this browser be asked to play through the silent switch? */
export const claimableSilentSwitch = (nav = globalThis.navigator) => !!nav?.audioSession

export class SoundEngine {
  constructor(factories) { this.factories = factories; this.ctx = null; this.scape = null; this.name = null; this.playing = false; this._stopTimer = null; this.sleepVal = 1 }

  static supported() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext) }
  /** True once a tap has unlocked sound on this page. */
  static unlocked() { return !!shared }

  _init() {
    if (this.ctx) return
    claimPlayback()
    const ctx = (this.ctx = shared ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }))
    // limiter: a hard-knee compressor with a very high ratio and a fast attack, last in line, so nothing can clip
    this.limiter = ctx.createDynamicsCompressor()
    for (const [k, v] of [['threshold', -9], ['knee', 0], ['ratio', 20], ['attack', 0.003], ['release', 0.25]]) this.limiter[k].value = v
    this.trim = ctx.createGain(); this.trim.gain.value = 0.9 * (this.userVol ?? 1)
    this.sleepGain = ctx.createGain(); this.sleepGain.gain.value = this.sleepVal
    this.fadeGain = ctx.createGain(); this.fadeGain.gain.value = 0
    this.out = ctx.createGain(); this.out.gain.value = muted ? 0 : 0.8
    this.fadeGain.connect(this.sleepGain).connect(this.trim).connect(this.limiter).connect(this.out).connect(ctx.destination)
    // a locked screen or background tab must not keep sounding: fade, then pause
    this._unVis = onVisibility((hidden) => { if (!this.ctx || !this.playing) return; if (hidden) this.ctx.suspend?.(); else this.nudge() })
  }

  /** Start (or switch to) a named soundscape. Must be called from a user gesture the first time. */
  async play(name, state = {}) {
    if (!SoundEngine.supported() || !this.factories[name] || this.dead) return false
    this._init()
    clearTimeout(this._stopTimer)
    const ctx = this.ctx
    this.wanted = true
    active.add(this)
    if (ctx.state !== 'running' && !(await wake(ctx))) { if (!this.playing) active.delete(this); return false }
    if (this.dead || !this.wanted) { this._release(); return false } // left, or switched off, while it was waking
    if (this.name !== name) {
      this.scape?.dispose()
      this.scape = this.factories[name](); this.name = name
      this.scape.start(this, this.fadeGain)
    }
    this.scape.update?.(state)
    this.playing = true
    this._fade(1, 1.4)
    return true
  }

  _fade(to, tau) { const t = this.ctx.currentTime, g = this.fadeGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, tau) }
  _release() { active.delete(this); settle() }

  /** Fade out, take the soundscape apart, and pause. */
  stop(tau = 0.6) {
    this.wanted = false
    if (!this.ctx || !this.playing) return
    this.playing = false
    this._fade(0, tau)
    clearTimeout(this._stopTimer)
    this._stopTimer = setTimeout(() => { this.scape?.dispose(); this.scape = null; this.name = null; this._release() }, tau * 6000)
  }

  /** After a phone call or a locked screen iOS leaves the sound paused: start it again. */
  nudge() { if (this.playing && this.ctx.state !== 'running') this.ctx.resume?.().catch?.(() => {}) }

  update(state) { this.scape?.update?.(state) }
  fire(event, args) { if (this.playing) this.scape?.fire?.(event, args) }
  setListener(fwd, up) { if (this.ctx && this.playing) setListener(this.ctx, fwd, up) }

  /** The user's Sound volume (0..1), a glide so nothing jumps. */
  setUserVolume(v) { this.userVol = Math.max(0, Math.min(1, v)); if (this.ctx) this.trim.gain.setTargetAtTime(0.9 * this.userVol, this.ctx.currentTime, 0.15) }
  /** 1 = full, 0 = silent. Used by the sleep timer; a slow glide, no steps. */
  setSleepGain(g) { this.sleepVal = Math.max(0, Math.min(1, g)); if (this.ctx) this.sleepGain.gain.setTargetAtTime(this.sleepVal, this.ctx.currentTime, 3) }

  /** Debug: what reaches the speakers right now (headless checks). */
  samples() {
    if (!this.ctx) return new Float32Array(1)
    if (!this.analyser) { this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 8192; this.out.connect(this.analyser) }
    const a = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(a)
    return a
  }
  level() { const a = this.samples(); let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length) }

  /** Leaving the scene: a short fade, then everything is taken down. */
  dispose() {
    if (this.dead) return
    this.dead = true; this._unVis?.()
    const end = () => { this.scape?.dispose(); try { this.out?.disconnect() } catch { /* already gone */ } this._release() }
    if (this.playing) this.stop(0.18); else if (!this.scape) { end(); return }
    clearTimeout(this._stopTimer)
    setTimeout(end, 1000)
  }
}
