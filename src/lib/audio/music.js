// Generative ambient music: pure Web Audio, no samples, no beat.
//
//   pads (detuned sine + triangle, slow attack/release) -> drifting low-pass -> chorus
//   sparse glassy bell notes from the current scale        } -> synthesized reverb (ConvolverNode)
//   a deep sub-drone that follows the chord root           }    + a long feedback delay
//   (Jupiter) distant low brass-like swells
//   master: compressor -> limiter -> fade -> sleep -> volume -> trim -> out
//
// Everything is scheduled on the audio clock with setTargetAtTime (no clicks, nothing per-sample in JS).
// The same class runs live (AudioContext) and offline (OfflineAudioContext, for the renders in docs/audio).
import { MOODS, moodForPath } from './moods.js'
import { makeRng, midiToFreq, padVoicing, nextDegree, hasPerfectFifth, pickBell, pitchClasses, foldInto, gap, crossfadePlan, scalePitchClasses } from './theory.js'
import { TRACKS, TrackPlayer } from './tracks.js'

export { MOODS, moodForPath }

const LOOKAHEAD = 4 // seconds of events scheduled ahead of the audio clock
const TICK_MS = 750
const MAX_VOICES = 12
const MASTER_TRIM = 0.4 // after the limiter: keeps peaks well under -3 dBFS and AirPods-safe
export const FADE_IN_S = 6

/** Synthesized hall: decaying stereo noise that gets darker as it dies away. */
export function makeImpulse(ctx, seconds, rng) {
  const sr = ctx.sampleRate
  const n = Math.floor(seconds * sr)
  const buf = ctx.createBuffer(2, n, sr)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    let y = 0
    for (let i = 0; i < n; i++) {
      const t = i / sr
      const env = Math.exp((-t * 6.9) / seconds) * Math.min(1, t / 0.04) // -60 dB at the end, soft onset
      const k = 0.55 * Math.exp(-t * 0.9) + 0.07 // darker tail
      y += (rng() * 2 - 1 - y) * k
      d[i] = y * env
    }
  }
  return buf
}

export class MusicEngine {
  /**
   * opts.ctx: pass an OfflineAudioContext to render offline; omitted = a live AudioContext made on start().
   * opts.seed: same seed, same piece. opts.saver: () => boolean (battery saver). opts.mood: starting mood id.
   */
  constructor(opts = {}) {
    this.ctx = opts.ctx || null
    this.offline = !!opts.ctx
    this.seed = opts.seed ?? ((Date.now() ^ 0x5bd1e995) >>> 0)
    this.rng = makeRng(this.seed)
    this.saverFn = opts.saver || (() => false)
    this.moodId = opts.mood || 'home'
    this.mood = MOODS[this.moodId]
    this.running = false
    this.built = false
    this.chords = []
    this.bells = []
    this.vcs = [] // { t0, t1 } of every sounding voice, for the voice cap
    this.degree = null
    this.lastBell = null
    this.sleep = 0
    this.vol = 1
    this._timer = null
    this._hidden = false
  }

  static supported() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext) }

  get saver() { return !!this.saverFn() }
  get playing() { return this.running }

  // ---------------------------------------------------------------- graph
  _build() {
    if (this.built) return
    const ctx = this.ctx
    const saver = this.saver
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n }
    const m = this.mood

    // pads: low-pass that drifts slowly, plus a subtle chorus
    this.padIn = g()
    this.padFilter = ctx.createBiquadFilter()
    this.padFilter.type = 'lowpass'
    this.padFilter.Q.value = 0.4
    this.padFilter.frequency.value = m.cutoff
    this.padIn.connect(this.padFilter)
    this.lfo = ctx.createOscillator()
    this.lfo.frequency.value = 1 / 31
    this.lfoDepth = g(m.cutoff * m.cutoffDepth)
    this.lfo.connect(this.lfoDepth).connect(this.padFilter.frequency)
    this.lfo.start()
    this.padOut = g()
    this.padFilter.connect(this.padOut)
    if (!saver) {
      const ch = ctx.createDelay(0.1)
      ch.delayTime.value = 0.022
      const chLfo = ctx.createOscillator()
      chLfo.frequency.value = 0.17
      const chDepth = g(0.005)
      chLfo.connect(chDepth).connect(ch.delayTime)
      chLfo.start()
      const chMix = g(0.45)
      this.padFilter.connect(ch).connect(chMix).connect(this.padOut)
    }

    this.droneBus = g(m.drone)
    this.bellBus = g(1)
    this.swellBus = g(1)

    // space: reverb send, feedback delay
    this.dry = g()
    this.revSend = g(m.wet)
    this.reverb = ctx.createConvolver()
    this.reverb.buffer = makeImpulse(ctx, saver ? 3.5 : 6.2, makeRng(this.seed ^ 0xa5a5))
    this.revOut = g(1)
    this.revSend.connect(this.reverb).connect(this.revOut)
    this.delay = ctx.createDelay(1.5)
    this.delay.delayTime.value = 0.47
    this.delaySend = g(saver ? 0 : m.delaySend)
    this.fb = g(saver ? 0 : 0.4)
    const fbLP = ctx.createBiquadFilter()
    fbLP.type = 'lowpass'
    fbLP.frequency.value = 1900
    this.delaySend.connect(this.delay)
    this.delay.connect(fbLP).connect(this.fb).connect(this.delay)
    this.delayOut = g(0.7)
    this.delay.connect(this.delayOut)

    this.padOut.connect(this.dry); this.padOut.connect(this.revSend); this.padOut.connect(this.delaySend)
    this.bellBus.connect(this.dry); this.bellBus.connect(this.revSend); this.bellBus.connect(this.delaySend)
    this.droneBus.connect(this.dry)
    this.swellBus.connect(this.dry); this.swellBus.connect(this.revSend)

    // master: mix -> compressor -> limiter -> fade -> sleep -> volume -> trim
    this.mix = g()
    this.dry.connect(this.mix); this.revOut.connect(this.mix); this.delayOut.connect(this.mix); this.delayOut.connect(this.revSend)
    this.comp = ctx.createDynamicsCompressor()
    this.comp.threshold.value = -20; this.comp.knee.value = 14; this.comp.ratio.value = 3; this.comp.attack.value = 0.08; this.comp.release.value = 0.6
    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.value = -8; this.limiter.knee.value = 0; this.limiter.ratio.value = 20; this.limiter.attack.value = 0.004; this.limiter.release.value = 0.3
    this.fadeGain = g(0)
    this.sleepGain = g(1)
    this.volGain = g(this.vol * this.vol)
    this.trim = g(MASTER_TRIM)
    this.mix.connect(this.comp).connect(this.limiter).connect(this.fadeGain).connect(this.sleepGain).connect(this.volGain).connect(this.trim).connect(ctx.destination)

    if (TRACKS.enabled) {
      this.tracks = new TrackPlayer(ctx, this.fadeGain)
      this.tracks.setMood(this.moodId, 0.5)
    }
    this.built = true
  }

  // ---------------------------------------------------------------- voices
  _active(t) { return this.vcs.reduce((n, v) => n + (v.t0 <= t && t < v.t1 ? 1 : 0), 0) }

  /** One voice: oscillator(s) -> envelope -> dest. Attack/release are time constants / 3 and / 4: no clicks. */
  _voice(t0, hold, freq, { types = ['sine'], levels = [1], detunes = [0], level = 0.1, attack = 5, release = 8, dest, nodes, filter = null }) {
    const ctx = this.ctx
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t0)
    env.gain.setTargetAtTime(level, t0, attack / 3)
    const tRel = t0 + Math.max(hold, attack)
    env.gain.setTargetAtTime(0, tRel, release / 4)
    const tEnd = tRel + release * 1.35
    let head = env
    if (filter) { head = filter(env, t0, tRel, attack, release); }
    for (let i = 0; i < types.length; i++) {
      const o = ctx.createOscillator()
      o.type = types[i]
      o.frequency.value = freq
      o.detune.value = detunes[i] || 0
      const og = ctx.createGain()
      og.gain.value = levels[i] ?? 1
      o.connect(og).connect(filter ? head.in : env)
      o.start(t0)
      o.stop(tEnd)
      nodes.push(o)
    }
    if (filter) head.out.connect(dest); else env.connect(dest)
    nodes.push(env)
    this.vcs.push({ t0, t1: tEnd })
    return tEnd
  }

  _scheduleChord(t0, xfade = null) {
    const ctx = this.ctx
    const m = this.mood
    const saver = this.saver
    const rng = this.rng
    const degree = this.degree == null ? 0 : nextDegree(this.degree, m.moves, rng, (d) => hasPerfectFifth(m.root, m.mode, d))
    this.degree = degree
    const shape = rng.pick(m.shapes)
    const n = saver ? Math.min(3, m.voices) : m.voices
    const notes = padVoicing(m.root, m.mode, degree, shape, n, m.padLo, m.padHi)
    const D = gap(m.chordEvery, rng, 1 + this.sleep)
    const plan = crossfadePlan(t0, xfade ?? Math.min(rng.range(4, 8), D / 3))
    const A = plan.end - plan.start
    const R = rng.range(6, 10)
    const bus = ctx.createGain(); bus.connect(this.padIn)
    const dbus = ctx.createGain(); dbus.connect(this.droneBus)
    const nodes = [bus, dbus]
    const per = m.padLevel / Math.sqrt(n)
    notes.forEach((note, i) => {
      const st = t0 + (i ? rng.range(0, 1.4) : 0)
      this._voice(st, D, midiToFreq(note), {
        types: saver ? ['sine'] : ['sine', 'triangle'], levels: [1, 0.32], detunes: [rng.range(-5, 5), rng.range(-7, 7)],
        level: per * (i === 0 ? 1.15 : 1), attack: A, release: R, dest: bus, nodes,
      })
    })
    // the sub-drone follows the chord root
    const dn = foldInto([notes[0]], 36, 47)[0]
    this._voice(t0, D, midiToFreq(dn), { types: ['sine', 'sine'], levels: [1, 0.3], detunes: [0, 0], level: 1, attack: A, release: R, dest: dbus, nodes })
    this.chords.push({ t0, tEnd: t0 + D, notes, bus, dbus, nodes, release: R, root: m.root, mode: m.mode })
    this.nextChordTime = t0 + D
  }

  _scheduleBell(t) {
    const m = this.mood
    // the chords that sound while the bell rings (its first ~5 seconds)
    const sounding = this.chords.filter((c) => c.t0 < t + 5 && c.tEnd + c.release * 0.6 > t).flatMap((c) => c.notes)
    if (!sounding.length || this._active(t) >= MAX_VOICES) return
    const note = pickBell(m.root, m.mode, sounding, m.bellLo, m.bellHi, this.rng, this.lastBell)
    if (note == null) return
    this.lastBell = note
    const ctx = this.ctx
    const f = midiToFreq(note)
    const tau = this.rng.range(1.7, 3)
    const nodes = []
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.setTargetAtTime(m.bellLevel * (1 - 0.4 * this.sleep), t, 0.012)
    env.gain.setTargetAtTime(0, t + 0.06, tau)
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    if (pan) { pan.pan.value = this.rng.range(-0.55, 0.55); env.connect(pan).connect(this.bellBus); nodes.push(pan) } else env.connect(this.bellBus)
    const parts = [[1, 1], [2, 0.2], [3, 0.055]] // a soft sine and two glassy harmonics, nothing above ~4 kHz
    for (const [mult, lv] of parts) {
      if (f * mult > 4200) continue
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mult; o.detune.value = mult === 1 ? 0 : this.rng.range(-4, 4)
      const og = ctx.createGain(); og.gain.value = lv
      o.connect(og).connect(env); o.start(t); o.stop(t + tau * 7)
      nodes.push(o)
    }
    nodes.push(env)
    this.vcs.push({ t0: t, t1: t + tau * 7 })
    this.bells.push({ t0: t, nodes })
  }

  _scheduleSwell(t) {
    const m = this.mood
    const sw = m.swell
    if (!sw || this._active(t) >= MAX_VOICES - 2) return
    const chord = this.chords.find((c) => c.t0 <= t && t < c.tEnd) || this.chords[this.chords.length - 1]
    if (!chord) return
    const base = foldInto([this.rng.pick([chord.notes[0], chord.notes[0] + 7])], 38, 52)[0]
    const A = this.rng.range(7, 10), hold = A + this.rng.range(2, 4), R = this.rng.range(8, 11)
    const ctx = this.ctx
    const nodes = []
    const bus = ctx.createGain(); bus.connect(this.swellBus); nodes.push(bus)
    // a sawtooth pair through a low-pass that opens as it swells: a far-off horn
    const filter = (env, t0, tRel) => {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7
      lp.frequency.setValueAtTime(260, t0); lp.frequency.linearRampToValueAtTime(640, t0 + A); lp.frequency.setTargetAtTime(280, tRel, R / 4)
      env.connect(lp); nodes.push(lp)
      return { in: env, out: lp }
    }
    this._voice(t, hold, midiToFreq(base), { types: ['sawtooth', 'sawtooth'], detunes: [-6, 7], levels: [0.5, 0.5], level: sw.level, attack: A, release: R, dest: bus, nodes, filter })
    this.chords.push({ t0: t, tEnd: t + hold, notes: [], bus, dbus: null, nodes, release: R, swell: true })
  }

  /** Schedule everything that starts before `upto` (audio-clock seconds). */
  scheduleUntil(upto) {
    if (!this.built) return
    const m = this.mood
    while (this.nextChordTime < upto) this._scheduleChord(this.nextChordTime)
    while (this.nextBellTime < upto) {
      const t = this.nextBellTime
      this._scheduleBell(t)
      this.nextBellTime = t + gap(m.bellGap, this.rng, 1 + 2.5 * this.sleep)
    }
    if (m.swell) {
      while (this.nextSwellTime < upto) {
        const t = this.nextSwellTime
        this._scheduleSwell(t)
        this.nextSwellTime = t + gap(m.swell.gap, this.rng, 1 + this.sleep)
      }
    }
  }

  _init(t) {
    this.chords = []; this.bells = []; this.vcs = []; this.degree = null; this.lastBell = null
    this.nextChordTime = t
    this.nextBellTime = t + this.rng.range(FADE_IN_S + 2, FADE_IN_S + 10)
    this.nextSwellTime = t + this.rng.range(14, 30)
  }

  /** Bring the filter, drone and sends to the current mood (used when starting again after a stop). */
  _applyMood(t) {
    const m = this.mood
    this.padFilter.frequency.setTargetAtTime(m.cutoff * (1 - 0.45 * this.sleep), t, 0.5)
    this.lfoDepth.gain.setTargetAtTime(m.cutoff * m.cutoffDepth, t, 0.5)
    this.droneBus.gain.setTargetAtTime(m.drone, t, 0.5)
    this.revSend.gain.setTargetAtTime(m.wet, t, 0.5)
    this.delaySend.gain.setTargetAtTime(this.saver ? 0 : m.delaySend, t, 0.5)
  }

  _tick = () => {
    const ctx = this.ctx
    if (!ctx || !this.running || this._hidden) return
    const now = ctx.currentTime
    this.scheduleUntil(now + LOOKAHEAD)
    // tidy up finished chords and bells so the graph never grows
    this.chords = this.chords.filter((c) => {
      if (now > c.tEnd + c.release * 1.5 + 2) { try { c.bus.disconnect(); c.dbus?.disconnect() } catch { /* already gone */ } return false }
      return true
    })
    this.bells = this.bells.filter((b) => now < b.t0 + 25)
    this.vcs = this.vcs.filter((v) => v.t1 > now)
  }

  // ---------------------------------------------------------------- control
  /** Offline: set up the graph and schedule `seconds` of music from t = 0. */
  renderSetup(seconds) {
    this._build()
    this.running = true
    this._init(0)
    this.fadeGain.gain.setTargetAtTime(1, 0, FADE_IN_S / 3)
    this.scheduleUntil(seconds)
  }

  async start() {
    if (!MusicEngine.supported() && !this.ctx) return false
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' })
    this._build()
    try { await this.ctx.resume() } catch { return false }
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {})
    clearTimeout(this._stopT)
    const t = this.ctx.currentTime
    if (!this.running) {
      this.running = true
      if (this._dead) { this._dead = false }
      this._init(t + 0.1)
      this._applyMood(t)
    }
    this.fadeGain.gain.setTargetAtTime(1, t, FADE_IN_S / 3) // the slow 6 s fade-in
    clearInterval(this._timer)
    this._timer = setInterval(this._tick, TICK_MS)
    this._tick()
    return true
  }

  /** Fade out, then park the context completely (zero CPU). */
  stop(fade = 3) {
    if (!this.ctx || !this.running) return
    this.running = false
    const t = this.ctx.currentTime
    this.fadeGain.gain.setTargetAtTime(0, t, fade / 4)
    clearInterval(this._timer)
    this._stopT = setTimeout(() => {
      if (this.running) return
      this._killAll()
      this.ctx?.suspend().catch(() => {})
    }, fade * 1000 * 1.6)
  }

  _killAll() {
    for (const c of this.chords) { for (const n of c.nodes) { try { n.stop?.() } catch { /* not started or ended */ } try { n.disconnect() } catch { /* ok */ } } }
    for (const b of this.bells) for (const n of b.nodes) { try { n.stop?.() } catch { /* ok */ } try { n.disconnect() } catch { /* ok */ } }
    this.chords = []; this.bells = []; this.vcs = []
  }

  /** The page was hidden / the screen locked: fade fast and park the context. Visible again: resume with a fade. */
  setHidden(hidden) {
    if (!this.ctx || !this.running) { this._hidden = hidden; return }
    this._hidden = hidden
    clearTimeout(this._hideT)
    if (hidden) {
      clearInterval(this._timer)
      this.fadeGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1)
      this._hideT = setTimeout(() => { if (this._hidden) this.ctx.suspend().catch(() => {}) }, 450)
    } else {
      this.ctx.resume().then(() => {
        const t = this.ctx.currentTime
        this.fadeGain.gain.setTargetAtTime(1, t, 1.2)
        // the audio clock stood still, so anything scheduled is still ahead of us: carry on
        this._timer = setInterval(this._tick, TICK_MS)
        this._tick()
      }).catch(() => {})
    }
  }

  setVolume(v) {
    this.vol = Math.max(0, Math.min(1, v))
    if (this.built) this.volGain.gain.setTargetAtTime(this.vol * this.vol, this.ctx.currentTime, 0.15) // squared: a natural taper
  }

  /** Sleep timer: fade 0..1. Quieter, darker, slower and sparser as it rises. `tau` is the glide in seconds. */
  setSleep(fade, tau = 3) {
    this.sleep = Math.max(0, Math.min(1, fade))
    if (!this.built) return
    const t = this.ctx.currentTime
    this.sleepGain.gain.setTargetAtTime(1 - this.sleep, t, tau)
    this.padFilter.frequency.setTargetAtTime(this.mood.cutoff * (1 - 0.45 * this.sleep), t, tau)
  }

  /** Change world. Crossfades over `xfade` seconds and never restarts the music. */
  setMood(id, xfade = 6.5) {
    if (!MOODS[id] || id === this.moodId) return
    this.moodId = id
    this.mood = MOODS[id]
    if (!this.built) return
    const m = this.mood
    this.tracks?.setMood(id, xfade)
    if (!this.running) return
    const t = this.ctx.currentTime
    const plan = crossfadePlan(t + 0.05, xfade)
    // what has not started yet belongs to the old world: drop it
    this.chords = this.chords.filter((c) => {
      if (c.t0 > plan.start) { for (const n of c.nodes) { try { n.stop?.() } catch { /* ok */ } try { n.disconnect() } catch { /* ok */ } } return false }
      return true
    })
    this.bells = this.bells.filter((b) => {
      if (b.t0 > plan.start) { for (const n of b.nodes) { try { n.stop?.() } catch { /* ok */ } try { n.disconnect() } catch { /* ok */ } } return false }
      return true
    })
    // what is sounding releases over the crossfade
    for (const c of this.chords) { c.bus.gain.setTargetAtTime(0, plan.start, plan.out.tau); c.dbus?.gain.setTargetAtTime(0, plan.start, plan.out.tau); c.tEnd = Math.min(c.tEnd, plan.start) }
    // new colour: filter, drone level, sends
    this.padFilter.frequency.setTargetAtTime(m.cutoff * (1 - 0.45 * this.sleep), plan.start, plan.in.tau)
    this.lfoDepth.gain.setTargetAtTime(m.cutoff * m.cutoffDepth, plan.start, plan.in.tau)
    this.droneBus.gain.setTargetAtTime(m.drone, plan.start, plan.in.tau)
    this.revSend.gain.setTargetAtTime(m.wet, plan.start, plan.in.tau)
    this.delaySend.gain.setTargetAtTime(this.saver ? 0 : m.delaySend, plan.start, plan.in.tau)
    this.degree = null
    this.lastBell = null
    this._scheduleChord(plan.start, xfade)
    this.nextBellTime = plan.start + Math.max(xfade, this.rng.range(m.bellGap[0], m.bellGap[1]) * 0.6)
    this.nextSwellTime = plan.start + this.rng.range(12, 30)
    this._tick()
  }

  stats() {
    const now = this.ctx ? this.ctx.currentTime : 0
    return { mood: this.moodId, voices: this._active(now), chords: this.chords.length, running: this.running, state: this.ctx?.state }
  }

  dispose() {
    clearInterval(this._timer); clearTimeout(this._stopT); clearTimeout(this._hideT)
    this._killAll()
    try { this.ctx?.close() } catch { /* ok */ }
    this.ctx = null; this.built = false; this.running = false
  }
}

/** Is a note allowed to sound under the given chord in the mood's key? Used by tests and the offline check. */
export const noteFitsKey = (midi, mood) => scalePitchClasses(mood.root, mood.mode).includes(((midi % 12) + 12) % 12)
export { pitchClasses }
