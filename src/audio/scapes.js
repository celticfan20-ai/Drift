import { Ambience } from '../modes/drift/audio/ambience.js'
import { noiseBuffer, makePanner, gustBurst, smoothstep } from './synth.js'

// Named soundscapes. Each is { start(engine, out), update(state), fire(event, args), dispose() }.
// Everything is synthesised; no sample files.

// ---------------------------------------------------------------------------------------------
// Mars. Mars's air is ~1 % as dense as Earth's, so wind is felt more than heard: a low, soft
// rumble. By day the Sun heats the ground and the wind rises (more, and stronger, gusts);
// after dark it settles, and a faint tonal drone comes up under it.
// ---------------------------------------------------------------------------------------------

/** Pure mapping from the Sun's altitude to the soundscape's levels (tested). */
export function marsSoundState(sunAlt) {
  const day = smoothstep(-8, 24, sunAlt)
  const night = 1 - smoothstep(-14, 0, sunAlt)
  return {
    day, night,
    bed: 0.09 + 0.36 * day, // low rumble level
    lowpassHz: 150 + 520 * day, // brighter, more hissy by day
    hiss: 0.028 * day * day, // very quiet airy layer, day only
    drone: 0.05 * night * night, // faint tonal drone at night
    gustEverySec: 15 - 8 * day, // gusts come more often by day...
    gustLevel: 0.12 + 0.3 * day, // ...and harder
  }
}

class MarsScape {
  start(engine, out) {
    const ctx = (this.ctx = engine.ctx)
    this.engine = engine
    this.out = ctx.createGain()
    this.out.gain.value = 1
    this.out.connect(out)
    this.noise = noiseBuffer(ctx, 10, 'brown', 2)
    this.pink = noiseBuffer(ctx, 7, 'pink', 1)
    // low bed: stereo brown noise through a low-pass whose cutoff slowly wanders
    const bed = ctx.createBufferSource(); bed.buffer = this.noise; bed.loop = true
    this.bedLP = ctx.createBiquadFilter(); this.bedLP.type = 'lowpass'; this.bedLP.frequency.value = 220; this.bedLP.Q.value = 0.6
    this.bedGain = ctx.createGain(); this.bedGain.gain.value = 0
    const swirl = ctx.createOscillator(); swirl.frequency.value = 0.037
    const swirlG = ctx.createGain(); swirlG.gain.value = 70
    swirl.connect(swirlG).connect(this.bedLP.frequency)
    const swell = ctx.createOscillator(); swell.frequency.value = 0.023
    const swellG = ctx.createGain(); swellG.gain.value = 0.2
    const breath = ctx.createGain(); breath.gain.value = 1 // multiplier stage: 0.8..1.2, so the bed breathes and never goes negative
    swell.connect(swellG).connect(breath.gain)
    bed.connect(this.bedLP).connect(this.bedGain).connect(breath).connect(this.out)
    // airy hiss (daytime)
    const hs = ctx.createBufferSource(); hs.buffer = this.pink; hs.loop = true
    const hbp = ctx.createBiquadFilter(); hbp.type = 'bandpass'; hbp.frequency.value = 900; hbp.Q.value = 0.5
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0
    const hl = ctx.createOscillator(); hl.frequency.value = 0.051
    const hlg = ctx.createGain(); hlg.gain.value = 260
    hl.connect(hlg).connect(hbp.frequency)
    hs.connect(hbp).connect(this.hissGain).connect(this.out)
    // night drone: a quiet open chord with slow beating between detuned pairs
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 420; dlp.Q.value = 0.4
    const fil = ctx.createOscillator(); fil.frequency.value = 0.017
    const filG = ctx.createGain(); filG.gain.value = 110
    fil.connect(filG).connect(dlp.frequency)
    dlp.connect(this.droneGain).connect(this.out)
    const voices = []
    ;[[55, 1], [82.41, 0.6], [110, 0.5], [164.81, 0.28], [246.94, 0.1]].forEach(([f, g]) => {
      ;[-0.4, 0.4].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f + det * (f / 55)
        const og = ctx.createGain(); og.gain.value = g * 0.5
        const lfo = ctx.createOscillator(); lfo.frequency.value = 0.02 + Math.random() * 0.05
        const lg = ctx.createGain(); lg.gain.value = g * 0.18
        lfo.connect(lg).connect(og.gain)
        o.connect(og).connect(dlp)
        o.start(); lfo.start(); voices.push(o, lfo)
      })
    })
    ;[bed, hs, swirl, swell, hl, fil].forEach((n) => n.start())
    this.nodes = [bed, hs, swirl, swell, hl, fil, ...voices]
    this.state = marsSoundState(30)
    this.update({ sunAlt: 30 })
    this._gust()
  }

  update({ sunAlt } = {}) {
    if (!this.ctx || sunAlt == null) return
    const s = (this.state = marsSoundState(sunAlt))
    const t = this.ctx.currentTime
    // slow glides (several seconds): dusk plays out smoothly instead of switching
    this.bedGain.gain.setTargetAtTime(s.bed, t, 4)
    this.bedLP.frequency.setTargetAtTime(s.lowpassHz, t, 4)
    this.hissGain.gain.setTargetAtTime(s.hiss, t, 4)
    this.droneGain.gain.setTargetAtTime(s.drone, t, 6)
  }

  // a gust arrives from a world direction (so turning your head moves it), mostly from the west
  _gust() {
    clearTimeout(this.timer)
    const wait = this.state.gustEverySec * (0.6 + Math.random() * 0.8)
    this.timer = setTimeout(() => {
      if (!this.ctx) return
      const s = this.state
      const az = 270 + (Math.random() * 2 - 1) * 70
      gustBurst(this.ctx, this.out, this.noise, {
        az, alt: 3, level: s.gustLevel * (0.6 + Math.random() * 0.6), freq: 200 + 260 * s.day + Math.random() * 120,
        q: 0.7, attack: 2 + Math.random() * 2, release: 3.5 + Math.random() * 3, drift: 20 + Math.random() * 40,
      })
      this._gust()
    }, wait * 1000)
  }

  dispose() {
    clearTimeout(this.timer)
    for (const n of this.nodes || []) { try { n.stop() } catch { /* already stopped */ } }
    this.ctx = null
  }
}

// ---------------------------------------------------------------------------------------------
// Jupiter: the existing Drift ambience (deep drone, wind, distant thunder through a big room),
// hosted in the shared engine, with panned gusts added and thunder arriving from where the
// flash is.
// ---------------------------------------------------------------------------------------------
class JupiterScape {
  start(engine, out) {
    const ctx = (this.ctx = engine.ctx)
    this.amb = new Ambience({ ctx, out, makePanner: (pos) => makePanner(ctx, pos, { rolloff: 0.1 }) })
    this.amb.start()
    this.noise = noiseBuffer(ctx, 8, 'brown', 1)
    this.out = out
    this._gust()
  }

  update({ depth } = {}) { if (depth != null) this.amb?.setDepth(depth) }

  fire(event, args = {}) {
    if (event === 'thunder') this.amb?.thunder(args)
  }

  _gust() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      if (!this.ctx) return
      gustBurst(this.ctx, this.out, this.noise, { az: Math.random() * 360, alt: 0, level: 0.1 + Math.random() * 0.1, freq: 320 + Math.random() * 160, attack: 2.4, release: 4.5, drift: 50 })
      this._gust()
    }, (9 + Math.random() * 9) * 1000)
  }

  dispose() { clearTimeout(this.timer); try { this.amb?.dispose?.() } catch { /* never block leaving the scene */ } this.ctx = null }
}

export const SCAPES = { mars: () => new MarsScape(), jupiter: () => new JupiterScape() }
