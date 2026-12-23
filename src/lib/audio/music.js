// Generative ambient music: pure Web Audio, no samples, no beat. Each world has its own key, instruments and pace
// (moods.js), and the time of day there changes how bright, full, quick and high it plays.
//
//   pads (one drawn waveform per world, slow attack/release) -> drifting low-pass -> chorus -> slow "breathing"
//   the world's instruments (notes.js), single notes in loose phrases -> low-pass for the time of day     } -> synthesized reverb
//   a deep sub-drone that follows the chord root, and a soft bed of filtered noise                         }    + a long feedback delay
//   master: compressor -> limiter -> time-of-day level -> fade -> sleep -> room for the world's sound -> volume -> trim -> out
//
// Everything is scheduled on the audio clock with setTargetAtTime (no clicks, nothing per-sample in JS).
// The same class runs live (AudioContext) and offline (OfflineAudioContext, for renders and measurements).
import { MOODS, DAY, TIME_IDS, TIME_SHAPES, mixTimes, mainTime } from './moods.js'
import { makeRng, midiToFreq, padVoicing, nextDegree, hasPerfectFifth, pickNote, pitchClasses, foldInto, gap, crossfadePlan, scalePitchClasses } from './theory.js'
import { playNote, makeNoise } from './notes.js'
import { TRACKS, TrackPlayer } from './tracks.js'

export { MOODS }

const LOOKAHEAD = 4 // seconds of events scheduled ahead of the audio clock
const TICK_MS = 750
const MAX_VOICES = 18
const GLIDE = 4 // seconds: how slowly the time of day slides from where it was to where it is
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
    this.moodId = opts.mood || 'earth'
    this.mood = MOODS[this.moodId]
    this.running = false
    this.built = false
    this.chords = []
    this.played = []
    this.lead = [] // per layer: { next, left, prev, dir }
    this.vcs = [] // { t0, t1 } of every sounding voice, for the voice cap
    this.degree = null
    this.want = { ...(opts.day || DAY) } // the time of day there, as weights
    this.day = { ...this.want } // where the sound has got to on its way there
    this.turned = mainTime(this.want)
    this.lastTurn = -99
    this.duck = 1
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
    const lfo = (hz) => { const o = ctx.createOscillator(); o.frequency.value = hz; o.start(); return o }
    const lp = (f, q) => { const n = ctx.createBiquadFilter(); n.type = 'lowpass'; n.Q.value = q; n.frequency.value = f; return n }
    const m = this.mood
    this.waves = {}
    this.noise = makeNoise(ctx, makeRng(this.seed ^ 0x33cc))

    // pads: low-pass that drifts slowly, a subtle chorus, then a slow swell
    this.padIn = g()
    this.padFilter = lp(m.cutoff, 0.4)
    this.padIn.connect(this.padFilter)
    this.lfoDepth = g(0)
    lfo(1 / 31).connect(this.lfoDepth).connect(this.padFilter.frequency)
    this.padOut = g()
    this.padFilter.connect(this.padOut)
    if (!saver) {
      const ch = ctx.createDelay(0.1)
      ch.delayTime.value = 0.022
      const chDepth = g(0.005)
      lfo(0.17).connect(chDepth).connect(ch.delayTime)
      const chMix = g(0.45)
      this.padFilter.connect(ch).connect(chMix).connect(this.padOut)
    }
    this.breath = lfo(1 / m.breathe[0]); this.breathDepth = g(0)
    this.breath.connect(this.breathDepth).connect(this.padOut.gain)

    // the instruments, softened for the hour; and the bed of noise
    this.noteBus = g(1)
    this.noteFilter = lp(6000, 0.3)
    this.noteBus.connect(this.noteFilter)
    this.airSrc = ctx.createBufferSource(); this.airSrc.buffer = this.noise; this.airSrc.loop = true
    this.airBand = ctx.createBiquadFilter(); this.airBand.type = 'bandpass'; this.airBand.frequency.value = m.air?.f ?? 400
    this.airGain = g(0); this.airLfo = lfo(1 / (m.air?.every ?? 15)); this.airDepth = g(0)
    this.airLfo.connect(this.airDepth).connect(this.airGain.gain)
    this.airSrc.connect(this.airBand).connect(this.airGain); this.airSrc.start()

    this.droneBus = g(m.drone)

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
    this.noteFilter.connect(this.dry); this.noteFilter.connect(this.revSend); this.noteFilter.connect(this.delaySend)
    this.droneBus.connect(this.dry)
    this.airGain.connect(this.dry); this.airGain.connect(this.revSend)

    // master: mix -> compressor -> limiter -> time of day -> fade -> sleep -> duck -> volume -> trim
    this.mix = g()
    this.timeGain = g(1)
    this.dry.connect(this.mix); this.revOut.connect(this.mix); this.delayOut.connect(this.mix); this.delayOut.connect(this.revSend)
    this.comp = ctx.createDynamicsCompressor()
    this.comp.threshold.value = -20; this.comp.knee.value = 14; this.comp.ratio.value = 3; this.comp.attack.value = 0.08; this.comp.release.value = 0.6
    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.value = -8; this.limiter.knee.value = 0; this.limiter.ratio.value = 20; this.limiter.attack.value = 0.004; this.limiter.release.value = 0.3
    this.fadeGain = g(0)
    this.sleepGain = g(1)
    this.duckGain = g(this.duck)
    this.volGain = g(this.vol * this.vol)
    this.trim = g(MASTER_TRIM)
    this.mix.connect(this.comp).connect(this.limiter).connect(this.timeGain).connect(this.fadeGain).connect(this.sleepGain).connect(this.duckGain).connect(this.volGain).connect(this.trim).connect(ctx.destination)

    if (TRACKS.enabled) {
      this.tracks = new TrackPlayer(ctx, this.fadeGain)
      this.tracks.setMood(this.moodId, 0.5)
    }
    this.built = true
    this._colour(0, 0.01)
  }

  // ---------------------------------------------------------------- voices
  _active(t) { return this.vcs.reduce((n, v) => n + (v.t0 <= t && t < v.t1 ? 1 : 0), 0) }

  /** One voice: oscillator(s) -> envelope -> dest. Attack/release are time constants / 3 and / 4: no clicks. */
  _voice(t0, hold, freq, { types = ['sine'], levels = [1], detunes = [0], level = 0.1, attack = 5, release = 8, dest, nodes }) {
    const ctx = this.ctx
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t0)
    env.gain.setTargetAtTime(level, t0, attack / 3)
    const tRel = t0 + Math.max(hold, attack)
    env.gain.setTargetAtTime(0, tRel, release / 4)
    const tEnd = tRel + release * 1.35
    for (let i = 0; i < types.length; i++) {
      const o = ctx.createOscillator()
      if (typeof types[i] === 'string') o.type = types[i]; else o.setPeriodicWave(types[i])
      o.frequency.value = freq
      o.detune.value = detunes[i] || 0
      const og = ctx.createGain()
      og.gain.value = levels[i] ?? 1
      o.connect(og).connect(env)
      o.start(t0)
      o.stop(tEnd)
      nodes.push(o)
    }
    env.connect(dest)
    nodes.push(env)
    this.vcs.push({ t0, t1: tEnd })
    return tEnd
  }

  _wave(id = this.moodId) {
    if (!this.waves[id]) { const h = MOODS[id].harm, im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v }); this.waves[id] = this.ctx.createPeriodicWave(new Float32Array(h.length + 1), im) }
    return this.waves[id]
  }

  _scheduleChord(t0, xfade = null) {
    const ctx = this.ctx
    const m = this.mood
    const saver = this.saver
    const rng = this.rng
    const T = mixTimes(this.want), w = this.want
    const degree = this.degree == null ? 0 : nextDegree(this.degree, m.moves, rng, (d) => hasPerfectFifth(m.root, m.mode, d))
    this.degree = degree
    // sunrise leans on open chords, sunset on warm ones
    const r = rng(), shapes = r < w.sunrise * 0.8 ? TIME_SHAPES.sunrise : r < (w.sunrise + w.sunset) * 0.8 ? TIME_SHAPES.sunset : m.shapes
    const shape = rng.pick(shapes)
    const n = Math.max(2, Math.min(saver ? 3 : 5, m.voices + Math.round(T.voices)))
    const notes = padVoicing(m.root, m.mode, degree, shape, n, m.padLo, m.padHi)
    const D = gap(m.chordEvery, rng, T.chord * (1 + this.sleep))
    const plan = crossfadePlan(t0, xfade ?? Math.min(rng.range(5, 9), D / 3))
    const A = plan.end - plan.start
    const R = rng.range(6, 10)
    const bus = ctx.createGain(); bus.connect(this.padIn)
    const dbus = ctx.createGain(); dbus.connect(this.droneBus)
    const nodes = [bus, dbus]
    const per = (m.padLevel * m.gain) / Math.sqrt(notes.length)
    notes.forEach((note, i) => {
      // the chord opens upward as the Sun rises and settles downward as it sets
      const order = T.contour < -0.3 ? notes.length - 1 - i : i
      const st = t0 + (Math.abs(T.contour) > 0.3 ? order * 0.9 : i ? rng.range(0, 1.4) : 0)
      let dest = bus
      if (m.width && !saver && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = i === 0 ? 0 : m.width * 0.8 * (i % 2 ? -1 : 1); p.connect(bus); nodes.push(p); dest = p }
      this._voice(st, D, midiToFreq(note), {
        types: [this._wave(), ...(saver ? [] : [this._wave()])], levels: saver ? [1] : [0.7, 0.5], detunes: [rng.range(-5, 0), rng.range(2, 7)],
        level: per * (i === 0 ? 1.15 : 1), attack: A, release: R, dest, nodes,
      })
    })
    // the sub-drone follows the chord root
    const dn = foldInto([notes[0]], 36, 47)[0]
    this._voice(t0, D, midiToFreq(dn), { types: ['sine', 'sine'], levels: [1, 0.3], detunes: [0, 0], level: m.gain, attack: A, release: R, dest: dbus, nodes })
    this.chords.push({ t0, tEnd: t0 + D, notes, bus, dbus, nodes, release: R, root: m.root, mode: m.mode })
    this.nextChordTime = t0 + D
  }

  /** The range one layer plays in at this time of day. */
  _range(l, T) { const s = Math.round(T.shift); return [l.lo + s, Math.min(96, l.hi + s)] }

  _scheduleNote(i, t) {
    const m = this.mood, l = m.layers[i], st = this.lead[i], rng = this.rng, T = mixTimes(this.want)
    const slow = 1 + 2.5 * this.sleep
    const rest = () => { st.left = 0; st.prev = null; st.next = t + gap(l.gap, rng, T.gap * slow) }
    if (this._active(t) >= MAX_VOICES) return rest()
    if (!st.left) { // a new phrase
      st.left = Math.max(1, Math.min(this.saver ? 2 : 9, Math.round(rng.range(l.phrase[0] - 0.49, l.phrase[1] + 0.49) + T.more)))
      st.dir = rng() < Math.abs(T.contour) * 1.15 ? Math.sign(T.contour) : st.left > 2 ? rng.pick([1, -1, 0]) : 0
      st.prev = null
    }
    const [lo, hi] = this._range(l, T), third = (hi - lo) / 2.6
    // the chords that sound while the note rings, and the notes it follows
    const chord = this.chords.filter((c) => c.t0 < t + 5 && c.tEnd + c.release * 0.6 > t).flatMap((c) => c.notes)
    const recent = this.played.filter((b) => b.t0 > t - 3).map((b) => b.note)
    const from = st.prev == null && st.dir > 0 ? [lo, lo + third] : st.prev == null && st.dir < 0 ? [hi - third, hi] : [lo, hi]
    const note = chord.length ? pickNote(m.root, m.mode, chord, from[0], from[1], rng, st.prev, st.prev == null ? 0 : st.dir, recent) ?? (st.prev == null ? pickNote(m.root, m.mode, chord, lo, hi, rng, null, 0, recent) : null) : null
    if (note == null) return rest()
    const pan = Math.max(-0.95, Math.min(0.95, m.width * (l.inst === 'harp' || l.inst === 'wave' ? Math.sin(t * 0.9) : rng.range(-1, 1))))
    const n = playNote(this.ctx, l.inst, { t, f: midiToFreq(note), level: l.level * m.gain * rng.range(0.75, 1) * (1 - 0.4 * this.sleep), pan, rng, noise: this.noise, dest: this.noteBus, long: T.step > 1.3 ? 1.25 : 1 })
    this.vcs.push({ t0: t, t1: n.end })
    this.played.push({ t0: t, note, end: n.end, nodes: n.nodes, out: n.out, inst: l.inst })
    st.prev = note
    if (--st.left > 0) st.next = t + gap(l.step, rng, T.step * slow); else { const p = st.next; rest(); st.next = Math.max(st.next, p + 1) }
  }

  /** Schedule everything that starts before `upto` (audio-clock seconds). Chords a little further ahead, so notes fit them. */
  scheduleUntil(upto) {
    if (!this.built) return
    while (this.nextChordTime < upto + 5) this._scheduleChord(this.nextChordTime)
    this.mood.layers.forEach((l, i) => { while (this.lead[i].next < upto) this._scheduleNote(i, this.lead[i].next) })
  }

  /** Each world says who it is within the first seconds: its main instrument comes in early. */
  _cue(t, first = 2.2) { this.lead = this.mood.layers.map((l, i) => ({ next: t + (i ? this.rng.range(l.gap[0], l.gap[1]) * 0.6 : first + this.rng.range(0, 1.2)), left: 0, prev: null, dir: 0 })) }

  _init(t) {
    this.chords = []; this.played = []; this.vcs = []; this.degree = null
    this.day = { ...this.want }; this.turned = mainTime(this.want); this.lastTurn = t
    this.nextChordTime = t
    this._cue(t)
  }

  /** Set every steady colour (filters, drone, noise bed, space, level) for this world at this time of day. */
  _colour(t, tau) {
    const m = this.mood, T = mixTimes(this.day), dark = 1 - 0.45 * this.sleep
    const set = (p, v) => p.setTargetAtTime(v, t, tau)
    const cut = m.cutoff * T.bright * dark
    set(this.padFilter.frequency, cut)
    set(this.lfoDepth.gain, cut * m.cutoffDepth)
    set(this.breath.frequency, 1 / m.breathe[0])
    set(this.breathDepth.gain, m.breathe[1] * 0.5)
    set(this.padOut.gain, 1 - m.breathe[1] * 0.5)
    set(this.noteFilter.frequency, 5200 * T.high * dark)
    set(this.noteBus.gain, T.lead)
    set(this.droneBus.gain, m.drone * T.drone)
    const air = (m.air?.level ?? 0) * T.air * m.gain, depth = m.air?.depth ?? 0
    if (m.air) { set(this.airBand.frequency, m.air.f * (0.6 + 0.4 * T.bright)); set(this.airBand.Q, m.air.q); set(this.airLfo.frequency, 1 / m.air.every) }
    set(this.airGain.gain, air * (1 - depth * 0.5)); set(this.airDepth.gain, air * depth * 0.5)
    set(this.revSend.gain, m.wet)
    set(this.delaySend.gain, this.saver ? 0 : m.delaySend)
    set(this.timeGain.gain, T.level)
  }

  _tick = () => {
    const ctx = this.ctx
    if (!ctx || !this.running || this._hidden) return
    const now = ctx.currentTime
    this._slide(now)
    this.scheduleUntil(now + LOOKAHEAD)
    // tidy up finished chords and bells so the graph never grows
    this.chords = this.chords.filter((c) => {
      if (now > c.tEnd + c.release * 1.5 + 2) { try { c.bus.disconnect(); c.dbus?.disconnect() } catch { /* already gone */ } return false }
      return true
    })
    this.played = this.played.filter((b) => { if (now < b.end + 1) return true; try { b.out.disconnect() } catch { /* ok */ } return false })
    this.vcs = this.vcs.filter((v) => v.t1 > now)
  }

  /** Move the sound a little toward the time of day it should be. A new part of the day also brings a new chord, softly. */
  _slide(now) {
    const dt = Math.min(5, Math.max(0, now - (this._slideT ?? now))); this._slideT = now
    const k = 1 - Math.exp(-dt / GLIDE)
    if (TIME_IDS.some((id) => Math.abs(this.want[id] - this.day[id]) > 0.002)) {
      for (const id of TIME_IDS) this.day[id] += (this.want[id] - this.day[id]) * k
      this._colour(now, 0.8)
    }
    const main = mainTime(this.want)
    if (main !== this.turned && now - this.lastTurn > 5) this._turn(now, 7)
  }

  /** Let go of what is sounding and begin a new chord, crossfading over `xfade` seconds. */
  _turn(t, xfade, first = 2.5) {
    const plan = crossfadePlan(t + 0.05, xfade)
    const drop = (x) => { for (const n of x.nodes) { try { n.stop?.() } catch { /* ok */ } try { n.disconnect() } catch { /* ok */ } } }
    // what has not started yet belongs to what was: drop it
    this.chords = this.chords.filter((c) => { if (c.t0 > plan.start) { drop(c); return false } return true })
    this.played = this.played.filter((b) => { if (b.t0 > plan.start) { drop(b); return false } return true })
    this.vcs = this.vcs.filter((v) => v.t0 <= plan.start)
    // what is sounding releases over the crossfade
    for (const c of this.chords) { c.bus.gain.setTargetAtTime(0, plan.start, plan.out.tau); c.dbus.gain.setTargetAtTime(0, plan.start, plan.out.tau); c.tEnd = Math.min(c.tEnd, plan.start); c.release = Math.min(c.release, xfade) }
    this.turned = mainTime(this.want); this.lastTurn = t
    this._scheduleChord(plan.start, xfade)
    this._cue(plan.start, first)
    return plan
  }

  // ---------------------------------------------------------------- control
  /** Offline: set up the graph and schedule `seconds` of music from t = 0. */
  renderSetup(seconds) {
    this._build()
    this.running = true
    this._init(0); this._colour(0, 0.01)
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
      this._colour(t, 0.5)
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
    for (const b of this.played) for (const n of b.nodes) { try { n.stop?.() } catch { /* ok */ } try { n.disconnect() } catch { /* ok */ } }
    this.chords = []; this.played = []; this.vcs = []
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
    this._colour(t, tau)
  }

  /** Room for the world's own sound: 1 = full, less = further under it. */
  setDuck(v) { this.duck = v; if (this.built) this.duckGain.gain.setTargetAtTime(v, this.ctx.currentTime, 1.2) }

  /**
   * Which world, and the time of day there as weights ({ sunrise, day, sunset, night }, adding up to 1). A new world
   * crossfades over `xfade` seconds; a new time of day slides in. Neither ever restarts the music.
   */
  setPlace(id, weights = this.want, xfade = 6.5) {
    if (!MOODS[id]) return
    this.want = { ...weights }
    if (id === this.moodId) return
    this.moodId = id
    this.mood = MOODS[id]
    this.day = { ...this.want }
    if (!this.built) return
    this.tracks?.setMood(id, xfade)
    if (!this.running) return
    const t = this.ctx.currentTime
    this.degree = null
    const plan = this._turn(t, xfade)
    this._colour(plan.start, plan.in.tau)
    this._tick()
  }

  stats() {
    const now = this.ctx ? this.ctx.currentTime : 0
    return { mood: this.moodId, time: mainTime(this.want), day: { ...this.day }, voices: this._active(now), chords: this.chords.length, running: this.running, state: this.ctx?.state }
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
