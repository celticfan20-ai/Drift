// Space is silent. This is music: one very quiet, slow chord that never quite repeats. Off unless you turn it on.
import { SoundEngine } from '../../audio/engine.js'
const NOTES = [98, 146.83, 220, 293.66, 329.63] // G, D, A, D, E
export const PAD_LEVEL = 0.034
class Pad {
  start(engine, out) {
    const ctx = engine.ctx; this.ctx = ctx; this.nodes = []
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.2; lp.connect(out)
    NOTES.forEach((f, i) => {
      const g = ctx.createGain(); g.gain.value = PAD_LEVEL / (1 + i * 0.35)
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.013 + i * 0.0071; lg.gain.value = g.gain.value * 0.75; lfo.connect(lg).connect(g.gain); lfo.start()
      for (const d of [-3, 3]) { const o = ctx.createOscillator(); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = d + i * 0.7; o.connect(g); o.start(); this.nodes.push(o) }
      g.connect(lp); this.nodes.push(lfo, lg, g)
    })
    this.nodes.push(lp)
  }
  dispose() { this.nodes?.forEach((n) => { try { n.stop?.() } catch { /* never started */ } n.disconnect() }); this.nodes = [] }
}
export const makePad = () => new SoundEngine({ pad: () => new Pad() })
