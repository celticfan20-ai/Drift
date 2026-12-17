import { onVisibility } from '../lib/perf/power.js'
import { setListener } from './synth.js'

// The one audio engine for View screens. A named soundscape (scapes.js) plays through:
//   scape -> fade gain (on/off) -> sleep gain (timer) -> limiter -> speakers.
// Nothing starts until play() is called from a tap (browsers require it). Every level change is a
// slow ramp (setTargetAtTime), so nothing pops.

export class SoundEngine {
  constructor(factories) {
    this.factories = factories
    this.ctx = null
    this.scape = null
    this.name = null
    this.playing = false
    this._stopTimer = null
  }

  static supported() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext) }

  _init() {
    if (this.ctx) return
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    this.ctx = ctx
    // limiter: a hard-knee compressor with a very high ratio and fast attack, then a little headroom
    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.value = -9
    this.limiter.knee.value = 0
    this.limiter.ratio.value = 20
    this.limiter.attack.value = 0.003
    this.limiter.release.value = 0.25
    this.trim = ctx.createGain()
    this.trim.gain.value = 0.9 * (this.userVol ?? 1)
    this.sleepGain = ctx.createGain()
    this.sleepGain.gain.value = 1
    this.fadeGain = ctx.createGain()
    this.fadeGain.gain.value = 0
    this.fadeGain.connect(this.sleepGain).connect(this.limiter).connect(this.trim).connect(ctx.destination)
    this.analyser = null
    // a locked screen or background tab must not keep the audio graph running
    if (!this._unVis) this._unVis = onVisibility((hidden) => { if (!this.ctx) return; if (hidden) this.ctx.suspend?.(); else if (this.playing) this.ctx.resume?.() })
  }

  /** Start (or switch to) a named soundscape. Must be called from a user gesture the first time. */
  async play(name, state = {}) {
    if (!SoundEngine.supported() || !this.factories[name]) return false
    this._init()
    clearTimeout(this._stopTimer)
    const ctx = this.ctx
    if (ctx.state === 'suspended') { try { await ctx.resume() } catch { return false } }
    if (this.name !== name) {
      const old = this.scape
      if (old) { this.fadeGain.gain.setTargetAtTime(0, ctx.currentTime, 0.6); setTimeout(() => old.dispose?.(), 2500) }
      this.scape = this.factories[name]()
      this.name = name
      this.scape.start(this, this.fadeGain)
    }
    this.scape.update?.(state)
    this.playing = true
    this.fadeGain.gain.setTargetAtTime(1, ctx.currentTime, 1.6) // a slow fade in
    return true
  }

  /** Fade out, then park the context so it stops using the CPU. */
  stop() {
    if (!this.ctx || !this.playing) return
    this.playing = false
    this.fadeGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.7)
    clearTimeout(this._stopTimer)
    this._stopTimer = setTimeout(() => { if (!this.playing) this.ctx?.suspend?.() }, 3500)
  }

  update(state) { this.scape?.update?.(state) }
  fire(event, args) { if (this.playing) this.scape?.fire?.(event, args) }
  setListener(fwd, up) { if (this.ctx && this.playing) setListener(this.ctx, fwd, up) }

  /** 1 = full, 0 = silent. Used by the sleep timer; a slow glide, no steps. */
  /** The user's Sound volume (0..1), a glide so nothing jumps. */
  setUserVolume(v) { this.userVol = Math.max(0, Math.min(1, v)); if (this.ctx) this.trim.gain.setTargetAtTime(0.9 * this.userVol, this.ctx.currentTime, 0.15) }
  setSleepGain(g) { if (this.ctx) this.sleepGain.gain.setTargetAtTime(Math.max(0, Math.min(1, g)), this.ctx.currentTime, 3) }

  /** Debug: RMS level of what leaves the limiter (headless checks). */
  level() {
    if (!this.ctx) return 0
    if (!this.analyser) { this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 2048; this.limiter.connect(this.analyser) }
    const a = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(a)
    let s = 0
    for (const v of a) s += v * v
    return Math.sqrt(s / a.length)
  }

  dispose() {
    this._unVis?.()
    clearTimeout(this._stopTimer)
    this.scape?.dispose?.()
    this.playing = false
    try { this.ctx?.close() } catch { /* ignore */ }
    this.ctx = null
  }
}
