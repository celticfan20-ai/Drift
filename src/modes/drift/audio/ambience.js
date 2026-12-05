import { onVisibility } from '../../../lib/perf/power.js'
// Generated ambience (no audio files yet): a low drone, wind, and distant
// thunder that follows the lightning. Phase 2 can layer real NASA
// sonifications on top (see BRIEF.md).

// `opts.ctx` + `opts.out` let a shared engine (src/audio) host it: it then plays into that
// engine's chain (its limiter) instead of making its own context. `opts.makePanner` enables
// directional thunder.
export class Ambience {
  constructor(opts = {}) {
    this.ctx = opts.ctx || null
    this.out = opts.out || null
    this.makePanner = opts.makePanner || null
    this.owned = !opts.ctx
    this.on = false
  }

  start() {
    if (this.ctx && this.master) return this.resume()
    const ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0
    if (this.out) this.master.connect(this.out)
    else {
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -18
      comp.ratio.value = 3
      this.master.connect(comp).connect(ctx.destination)
    }

    // overall "depth" filter: deeper = darker sound
    this.depthLP = ctx.createBiquadFilter()
    this.depthLP.type = 'lowpass'
    this.depthLP.frequency.value = 2400
    this.depthLP.connect(this.master)

    // drone: a low chord (root, fifth, octave, ninth) with each voice doubled and
    // detuned a hair, so it slowly beats and breathes instead of sitting still
    const droneGain = ctx.createGain()
    droneGain.gain.value = 0.055
    const droneLP = ctx.createBiquadFilter()
    droneLP.type = 'lowpass'
    droneLP.frequency.value = 340
    droneLP.Q.value = 0.8
    droneLP.connect(droneGain).connect(this.depthLP)
    const swell = ctx.createOscillator() // the whole drone opens and closes very slowly
    swell.frequency.value = 0.021
    const swellG = ctx.createGain()
    swellG.gain.value = 120
    swell.connect(swellG).connect(droneLP.frequency)
    swell.start()
    ;[
      [27.5, 'sine', 0.8],
      [55, 'sine', 1],
      [82.5, 'sine', 0.55],
      [110, 'triangle', 0.25],
      [165, 'sine', 0.14],
      [123.5, 'sine', 0.2], // ninth above the octave: the slightly eerie colour
    ].forEach(([f, type, g]) => {
      ;[-0.35, 0.35].forEach((det) => {
        const o = ctx.createOscillator()
        o.type = type
        o.frequency.value = f + det * (f / 55)
        const og = ctx.createGain()
        og.gain.value = g * 0.5
        const lfo = ctx.createOscillator()
        lfo.frequency.value = 0.025 + Math.random() * 0.06
        const lfoG = ctx.createGain()
        lfoG.gain.value = g * 0.2
        lfo.connect(lfoG).connect(og.gain)
        o.connect(og).connect(droneLP)
        o.start()
        lfo.start()
      })
    })

    // wind: brown noise through a wandering band-pass. Depth changes its pitch,
    // strength and how gusty it is (Galileo found winds get stronger with depth).
    this.noise = makeBrownNoise(ctx)
    const wind = ctx.createBufferSource()
    wind.buffer = this.noise
    wind.loop = true
    this.windBP = ctx.createBiquadFilter()
    this.windBP.type = 'bandpass'
    this.windBP.frequency.value = 420
    this.windBP.Q.value = 0.7
    this.windBase = ctx.createGain()
    this.windBase.gain.value = 0.4
    this.gustGain = ctx.createGain() // gusts ride on this
    this.gustGain.gain.value = 1
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.045
    const lfoG = ctx.createGain()
    lfoG.gain.value = 220
    lfo.connect(lfoG).connect(this.windBP.frequency)
    wind.connect(this.windBP).connect(this.windBase).connect(this.gustGain).connect(this.depthLP)
    wind.start()
    lfo.start()
    this.depthF = 0
    this._scheduleGust()

    // a small generated "room" so thunder sounds far off rather than close
    this.reverb = ctx.createConvolver()
    this.reverb.buffer = makeImpulse(ctx, 4.5)
    const revOut = ctx.createGain()
    revOut.gain.value = 0.9
    this.reverb.connect(revOut).connect(this.depthLP)

    this.on = true
    this.master.gain.setTargetAtTime(0.9, ctx.currentTime, 2.5)
    if (!this._unVis) this._unVis = onVisibility((hidden) => { if (!this.ctx) return; if (hidden) this.ctx.suspend(); else if (this.on) this.ctx.resume() })
  }

  resume() {
    if (!this.ctx) return
    this.ctx.resume()
    this.on = true
    this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 1.2)
  }

  mute() {
    if (!this.ctx) return
    this.on = false
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4)
  }

  // 0 = high up, 1 = deepest station
  setDepth(f) {
    if (!this.ctx) return
    this.depthF = f
    const t = this.ctx.currentTime
    const hz = 2400 * Math.pow(0.18, f)
    this.depthLP.frequency.setTargetAtTime(hz, t, 1.5)
    // deeper = lower, stronger, more turbulent wind
    this.windBP.frequency.setTargetAtTime(520 - 300 * f, t, 2)
    this.windBP.Q.setTargetAtTime(0.7 + 0.5 * f, t, 2)
    this.windBase.gain.setTargetAtTime(0.32 + 0.38 * f, t, 2)
  }

  // Random swells of wind. High up they are rare and soft; deep down they come
  // faster and harder.
  dispose() {
    clearTimeout(this.gustTimer)
    this.on = false
    this.ctx = this.owned ? this.ctx : null
  }

  _scheduleGust() {
    clearTimeout(this.gustTimer)
    const f = this.depthF
    const wait = (9 - 5.5 * f) * (0.6 + Math.random() * 0.8)
    this.gustTimer = setTimeout(() => {
      if (!this.ctx) return
      const t = this.ctx.currentTime
      const g = this.gustGain.gain
      const peak = 1.25 + (0.5 + 1.1 * f) * (0.6 + Math.random() * 0.6)
      const rise = 1.5 + Math.random() * 2.5 - f
      g.cancelScheduledValues(t)
      g.setValueAtTime(g.value, t)
      g.linearRampToValueAtTime(peak, t + rise)
      g.setTargetAtTime(1, t + rise, 1.6 + Math.random() * 1.8)
      this.windBP.frequency.setTargetAtTime(this.windBP.frequency.value * (1.2 + 0.3 * f), t, rise)
      this._scheduleGust()
    }, wait * 1000)
  }

  // Distant thunder: it arrives late, muffled, as a few slow rolls that
  // trail off through a big soft room. Never a crack.
  thunder({ strength = 1, dist = 150, pos = null } = {}) {
    if (!this.ctx || !this.on) return
    const ctx = this.ctx
    const delay = 2.2 + Math.min(dist, 300) / 55
    const t0 = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 70 + Math.random() * 50
    lp.Q.value = 0.5
    const g = ctx.createGain()
    const peak = Math.min(0.9, (strength * 70) / Math.max(dist, 60))
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(peak, t0 + 0.9)
    // two or three slow rolls
    const rolls = 2 + Math.floor(Math.random() * 2)
    for (let i = 1; i <= rolls; i++) {
      const at = t0 + 0.9 + i * (1.1 + Math.random() * 1.2)
      g.gain.linearRampToValueAtTime(peak * (0.85 - i * 0.18), at)
    }
    g.gain.setTargetAtTime(0, t0 + 3.5, 1.8)
    const dry = ctx.createGain()
    dry.gain.value = 0.55
    const wet = ctx.createGain()
    wet.gain.value = 0.9
    src.connect(lp).connect(g)
    // the direct part comes from where the flash was (HRTF); the reverb tail is diffuse
    const pan = pos && this.makePanner ? this.makePanner(pos) : null
    if (pan) g.connect(dry).connect(pan).connect(this.depthLP)
    else g.connect(dry).connect(this.depthLP)
    g.connect(wet).connect(this.reverb)
    src.start(t0, Math.random() * 5)
    src.stop(t0 + 12)
    src.onended = () => { try { pan?.disconnect() } catch { /* gone */ } }
  }
}

function makeImpulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
  }
  return buf
}

function makeBrownNoise(ctx) {
  const len = ctx.sampleRate * 8
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1
    last = (last + 0.02 * white) / 1.02
    d[i] = last * 3.5
  }
  // crossfade the loop seam
  const fade = 4000
  for (let i = 0; i < fade; i++) {
    const k = i / fade
    d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k
  }
  return buf
}
