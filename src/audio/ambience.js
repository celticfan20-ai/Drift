// Generated ambience (no audio files yet): a low drone, wind, and distant
// thunder that follows the lightning. Phase 2 can layer real NASA
// sonifications on top (see BRIEF.md).

export class Ambience {
  constructor() {
    this.ctx = null
    this.on = false
  }

  start() {
    if (this.ctx) return this.resume()
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(comp).connect(ctx.destination)

    // overall "depth" filter: deeper = darker sound
    this.depthLP = ctx.createBiquadFilter()
    this.depthLP.type = 'lowpass'
    this.depthLP.frequency.value = 2400
    this.depthLP.connect(this.master)

    // drone
    const droneGain = ctx.createGain()
    droneGain.gain.value = 0.05
    const droneLP = ctx.createBiquadFilter()
    droneLP.type = 'lowpass'
    droneLP.frequency.value = 320
    droneLP.connect(droneGain).connect(this.depthLP)
    ;[
      [55, 'sine', 1],
      [82.6, 'sine', 0.6],
      [110.4, 'triangle', 0.25],
      [164.6, 'sine', 0.12],
    ].forEach(([f, type, g]) => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      const og = ctx.createGain()
      og.gain.value = g
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.03 + Math.random() * 0.05
      const lfoG = ctx.createGain()
      lfoG.gain.value = g * 0.4
      lfo.connect(lfoG).connect(og.gain)
      o.connect(og).connect(droneLP)
      o.start()
      lfo.start()
    })

    // wind: brown noise through a slowly wandering band-pass
    this.noise = makeBrownNoise(ctx)
    const wind = ctx.createBufferSource()
    wind.buffer = this.noise
    wind.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 380
    bp.Q.value = 0.7
    const windGain = ctx.createGain()
    windGain.gain.value = 0.55
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.045
    const lfoG = ctx.createGain()
    lfoG.gain.value = 220
    lfo.connect(lfoG).connect(bp.frequency)
    const lfo2 = ctx.createOscillator()
    lfo2.frequency.value = 0.07
    const lfo2G = ctx.createGain()
    lfo2G.gain.value = 0.25
    lfo2.connect(lfo2G).connect(windGain.gain)
    wind.connect(bp).connect(windGain).connect(this.depthLP)
    wind.start()
    lfo.start()
    lfo2.start()

    this.on = true
    this.master.gain.setTargetAtTime(0.9, ctx.currentTime, 2.5)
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
    const hz = 2400 * Math.pow(0.18, f)
    this.depthLP.frequency.setTargetAtTime(hz, this.ctx.currentTime, 1.5)
  }

  thunder({ strength = 1, dist = 150 } = {}) {
    if (!this.ctx || !this.on) return
    const ctx = this.ctx
    const delay = 1.2 + Math.min(dist, 300) / 90
    const t0 = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 90 + Math.random() * 80
    const g = ctx.createGain()
    const peak = Math.min(1.6, (strength * 120) / Math.max(dist, 60))
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(peak, t0 + 0.35)
    g.gain.setTargetAtTime(0, t0 + 0.6, 1.1)
    src.connect(lp).connect(g).connect(this.depthLP)
    src.start(t0, Math.random() * 5)
    src.stop(t0 + 7)
  }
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
