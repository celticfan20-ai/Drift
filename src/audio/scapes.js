import { noiseBuffer, gustBurst, makePanner, audioDirFromAzAlt } from './synth.js'
import { SOUND_WORLDS, windSound, thunderDelay, titanRainSeason } from './worlds.js'
import { now as clockNow } from '../lib/astro/clock.js'

// Turns a world's numbers (worlds.js) into sound. Everything is made here from noise; there are no sound files.
// The one scape: { start(engine, out), update(state), fire(event, args), dispose() }.
//   beds -> wander -> ceiling (what the air lets through) -> level -> engine
// Slow random drift moves every level and pitch, and the noise loops have different lengths, so nothing repeats audibly.

const rnd = (a, b) => a + Math.random() * (b - a)

export class WorldScape {
  constructor(world) { this.world = world; this.spec = SOUND_WORLDS[world]; this.timers = new Set(); this.nodes = [] }

  start(engine, out) {
    const ctx = (this.ctx = engine.ctx), S = this.spec
    this.out = ctx.createGain(); this.out.gain.value = S.level
    // the air: high pitches fade out. Two gentle filters in a row, no resonance
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5 // below this a phone speaker only rattles
    this.air = hp
    const lp = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = S.ceiling ?? 1200; f.Q.value = 0.5; return f })
    hp.connect(lp[0]).connect(lp[1]).connect(this.out).connect(out)
    this.noise = { brown: noiseBuffer(ctx, 11.3, 'brown', 2), pink: noiseBuffer(ctx, 7.9, 'pink', 2) }
    this.beds = S.beds.map(([color, type, hz, q, level, follow], i) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise[color]; src.loop = true; src.playbackRate.value = 1 - i * 0.061
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q
      const g = ctx.createGain(); g.gain.value = level * (follow ? 0.3 : 1)
      src.connect(f).connect(g).connect(hp); src.start(0, Math.random() * 6); this.nodes.push(src)
      return { f, g, hz, level, follow }
    })
    for (const [hz, level] of S.hum ?? []) {
      const o = ctx.createOscillator(); o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = level
      o.connect(g).connect(hp); o.start(); this.nodes.push(o)
    }
    if (S.thunder) { this.room = ctx.createConvolver(); this.room.buffer = roomTail(ctx, 4); const g = ctx.createGain(); g.gain.value = 0.8; this.room.connect(g).connect(hp) }
    this.w = windSound(S, S.windRef)
    this._wander(0.5)
    this._every(() => rnd(3, 6), () => this._wander(rnd(2.5, 5)))
    if (S.gust) this._every(() => this.w.every * rnd(0.6, 1.5), () => this._gust())
    if (S.grains) this._every(() => rnd(0.08, 1.5) / Math.max(0.15, this.w.grains), () => { if (Math.random() < this.w.grains) this._grain() })
    if (S.drips) { this._every(() => rnd(14, 55), () => this._drip()); this._every(() => rnd(500, 1500), () => { if (titanRainSeason(clockNow())) this._shower() }) }
  }

  /** Runs f again and again at random intervals. Nothing is queued while the sound is paused, or it would all play at once on return. */
  _every(wait, f) {
    let id
    const next = () => { id = setTimeout(() => { this.timers.delete(id); if (!this.ctx) return; if (this.ctx.state === 'running') f(); next() }, wait() * 1000); this.timers.add(id) }
    next()
  }

  _wander(tau) {
    const t = this.ctx.currentTime, k = this.spec.wander, W = this.w
    for (const b of this.beds) {
      b.g.gain.setTargetAtTime(b.level * (b.follow ? W.gain : 1) * (1 + rnd(-k, k)), t, tau)
      b.f.frequency.setTargetAtTime(b.hz * (b.follow ? W.pitch : 1) * (1 + rnd(-k, k) * 0.6), t, tau)
    }
  }

  update({ windMs } = {}) { if (this.ctx && Number.isFinite(windMs)) { this.w = windSound(this.spec, windMs); this._wander(3) } }

  _gust() {
    const G = this.spec.gust
    gustBurst(this.ctx, this.air, this.noise.brown, { az: 270 + rnd(-80, 80), alt: 3, level: G.level * this.w.gust * rnd(0.55, 1.1), freq: G.hz * this.w.pitch * rnd(0.85, 1.2), q: G.q, attack: G.attack * rnd(0.8, 1.4), release: G.release * rnd(0.8, 1.4), drift: rnd(20, 60) })
  }

  /** A short, soft sound from one direction. */
  _blip({ hz, hzTo = hz, q, level, len, attack = 0.004, az = rnd(0, 360), alt = -20, noise = true, at = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + 0.02 + at, g = ctx.createGain(), pan = makePanner(ctx, audioDirFromAzAlt(az, alt, 2), { rolloff: 0.05 })
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.setTargetAtTime(0, t + attack, len / 4)
    let src
    if (noise) { src = ctx.createBufferSource(); src.buffer = this.noise.pink; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; src.connect(f).connect(g); src.start(t, Math.random() * 6) }
    else { src = ctx.createOscillator(); src.frequency.setValueAtTime(hz, t); src.frequency.exponentialRampToValueAtTime(hzTo, t + len); src.connect(g); src.start(t) }
    src.stop(t + attack + len * 1.6)
    g.connect(pan).connect(this.air)
    src.onended = () => { pan.disconnect(); g.disconnect() }
  }
  _grain() { this._blip({ hz: rnd(700, 1500), q: 2.5, level: rnd(0.03, 0.16), len: rnd(0.012, 0.04) }) }
  _drip(k = 1, at = 0) { const hz = rnd(210, 420); this._blip({ noise: false, hz, hzTo: hz * rnd(1.25, 1.6), level: rnd(0.025, 0.06) * k, len: rnd(0.10, 0.2), attack: 0.012, at }); this._blip({ hz: 420, q: 0.8, level: 0.05 * k, len: 0.07, attack: 0.008, at }) }
  _shower() { const n = 70, len = 40; for (let i = 0; i < n; i++) this._drip(0.7 * Math.sin((Math.PI * (i + 1)) / (n + 1)), (i / n) * len + rnd(0, 0.9)) }

  /** Thunder from where the flash was, after the time sound takes to cross the distance in this world's air. */
  fire(event, { az = 0, el = 0, km = 8 } = {}) {
    if (event !== 'thunder' || !this.spec.thunder || !this.ctx || this.ctx.state !== 'running') return
    const ctx = this.ctx, t0 = ctx.currentTime + thunderDelay(this.world, km), near = Math.min(1, 6 / km), peak = 0.75 * this.spec.thunder * near
    const src = ctx.createBufferSource(); src.buffer = this.noise.brown; src.loop = true; src.playbackRate.value = rnd(0.8, 1)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4
    lp.frequency.setValueAtTime(160 + 330 * near, t0); lp.frequency.setTargetAtTime(105, t0 + 0.6, 1.8)
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0)
    let t = t0 + rnd(0.25, 0.5); g.gain.linearRampToValueAtTime(peak * rnd(0.6, 1), t) // it swells rather than cracks
    for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) { // then rolls, each softer than the last
      const fall = 0.82 ** (i + 1)
      t += rnd(0.35, 0.8); g.gain.linearRampToValueAtTime(peak * fall * rnd(0.25, 0.5), t)
      t += rnd(0.25, 0.7); g.gain.linearRampToValueAtTime(peak * fall * rnd(0.6, 1), t)
    }
    g.gain.setTargetAtTime(0, t, 1.3)
    const pan = makePanner(ctx, audioDirFromAzAlt(az, el, 3), { rolloff: 0.05 })
    src.connect(lp).connect(g); g.connect(pan).connect(this.air); g.connect(this.room)
    src.start(t0, Math.random() * 6); src.stop(t + 8)
    src.onended = () => { pan.disconnect(); g.disconnect() }
    this.lastThunder = t0
  }

  dispose() {
    for (const id of this.timers) clearTimeout(id)
    this.timers.clear()
    for (const n of this.nodes) { try { n.stop() } catch { /* already stopped */ } }
    this.nodes = []
    try { this.out?.disconnect() } catch { /* already gone */ }
    this.ctx = null
  }
}

/** The fading echo of a wide space. */
function roomTail(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let l = 0; for (let i = 0; i < len; i++) { l += 0.25 * (Math.random() * 2 - 1 - l); d[i] = l * (1 - i / len) ** 2.6 } }
  return buf
}

export const SCAPES = Object.fromEntries(Object.keys(SOUND_WORLDS).map((w) => [w, () => new WorldScape(w)]))
