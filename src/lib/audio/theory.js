// Music theory helpers for the generative score. Pure functions, no Web Audio, so they are easy to test.

export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
}

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12)
export const mod12 = (n) => ((n % 12) + 12) % 12

/** Small seeded PRNG (mulberry32): the same seed always plays the same piece. */
export function makeRng(seed = 1) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.range = (lo, hi) => lo + (hi - lo) * next()
  next.pick = (arr) => arr[Math.floor(next() * arr.length) % arr.length]
  next.weighted = (items, weights) => {
    const total = weights.reduce((s, w) => s + w, 0)
    let r = next() * total
    for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i] }
    return items[items.length - 1]
  }
  return next
}

/** Pitch classes (0-11) of a mode on a root note. */
export const scalePitchClasses = (rootMidi, mode) => MODES[mode].map((i) => mod12(rootMidi + i))

/** Every MIDI note of the mode between lo and hi (inclusive). */
export function scaleNotes(rootMidi, mode, lo, hi) {
  const pcs = new Set(scalePitchClasses(rootMidi, mode))
  const out = []
  for (let m = Math.ceil(lo); m <= hi; m++) if (pcs.has(mod12(m))) out.push(m)
  return out
}

export const inKey = (midi, rootMidi, mode) => scalePitchClasses(rootMidi, mode).includes(mod12(midi))

/** MIDI note of scale step `step` (can be negative or above 7: it wraps by octaves). */
export function scaleStep(rootMidi, mode, step) {
  const s = MODES[mode]
  const oct = Math.floor(step / 7)
  return rootMidi + s[((step % 7) + 7) % 7] + 12 * oct
}

/**
 * A chord built from the mode itself (stacked scale-thirds), so every note is in key.
 * `shape` picks which stacked steps sound: triad, 7th, add9, sus2, sus4 (gentle suspensions).
 */
export const CHORD_SHAPES = {
  triad: [0, 2, 4],
  fifth: [0, 4, 7], // bare root and fifth: stark
  seventh: [0, 2, 4, 6],
  add9: [0, 2, 4, 8],
  sus2: [0, 1, 4],
  sus4: [0, 3, 4],
  open: [0, 4, 8, 9], // root, 5th, 9th, 10th: wide and open
}
export function chordFromDegree(rootMidi, mode, degree, shape = 'seventh') {
  return CHORD_SHAPES[shape].map((o) => scaleStep(rootMidi, mode, degree + o))
}

/** Fold notes into [lo, hi] by octaves (keeps the pitch class, so it stays in key). */
export function foldInto(notes, lo, hi) {
  return notes.map((n) => {
    let m = n
    while (m < lo) m += 12
    while (m > hi) m -= 12
    return m
  })
}

/** A pad voicing: `count` voices spread over the register: bass root first, upper voices above. */
export function padVoicing(rootMidi, mode, degree, shape, count, lo, hi) {
  const raw = chordFromDegree(rootMidi, mode, degree, shape)
  const chordRoot = raw[0]
  const notes = raw // root first, then the stacked colour notes (all from the mode, so all in key)
  const uniq = [...new Set(notes.map(mod12))].map((pc) => notes.find((n) => mod12(n) === pc))
  // a low root, then the rest folded one octave higher so the chord sits open, not clustered
  const voiced = uniq.slice(0, count).map((n, i) => (i === 0 ? foldInto([n], lo, lo + 11)[0] : foldInto([n], lo + 12, hi)[0]))
  return voiced.sort((a, b) => a - b)
}

/** Pitch classes of a list of notes. */
export const pitchClasses = (notes) => [...new Set(notes.map(mod12))]

/**
 * Does `midi` fight with the sounding chords? A semitone (or a major 7th) against any chord tone,
 * or a tritone against the root, is a clash. Gentle seconds (2 semitones) are fine.
 */
export function clashes(midi, chordNotes) {
  const pc = mod12(midi)
  return chordNotes.some((c) => {
    const d = Math.abs(mod12(c) - pc)
    const iv = Math.min(d, 12 - d)
    return iv === 1
  })
}

/** Does the chord on this degree have a perfect fifth above its root? (Avoids the hollow, tense diminished chord.) */
export const hasPerfectFifth = (rootMidi, mode, degree) => scaleStep(rootMidi, mode, degree + 4) - scaleStep(rootMidi, mode, degree) === 7

/** Next chord degree (0-6) from the current one using the mood's move table; never repeats. */
export function nextDegree(prev, moves, rng, ok = () => true) {
  const options = moves[prev] || moves[0]
  let choices = options.filter((d) => d !== prev && ok(d))
  if (!choices.length) choices = [0]
  return rng.weighted(choices, choices.map((_, i) => 1 / (1 + i * 0.5)))
}

/**
 * Choose a note to play: from the scale, inside [lo, hi], never clashing with the sounding chords or the notes just played
 * (`recent`), leaning on chord tones and on small steps from `prev`. dir 1 / -1 = only above / below prev, 0 = any.
 * Returns a MIDI note, or null if nothing fits.
 */
export function pickNote(rootMidi, mode, chordNotes, lo, hi, rng, prev = null, dir = 0, recent = []) {
  const pcs = new Set(pitchClasses(chordNotes))
  const pool = scaleNotes(rootMidi, mode, lo, hi).filter((m) => !clashes(m, chordNotes) && !recent.some((r) => Math.abs(r - m) === 1) && m !== prev && (prev == null || !dir || Math.sign(m - prev) === dir))
  if (!pool.length) return null
  const w = pool.map((m) => (pcs.has(mod12(m)) ? 3 : 1) * (prev == null ? 1 : 1 / (1 + (Math.abs(m - prev) / 4) ** 2)))
  return rng.weighted(pool, w)
}

/** Equal-power crossfade gains for progress t in 0..1: [outGain, inGain]. Total power stays constant. */
export const equalPower = (t) => {
  const x = Math.min(1, Math.max(0, t))
  return [Math.cos(x * Math.PI / 2), Math.sin(x * Math.PI / 2)]
}

/**
 * When a mood or chord change starts at `now` and takes `dur` seconds: the outgoing material releases
 * over `dur`, the incoming material attacks over `dur`. All times are absolute audio-clock seconds.
 */
export function crossfadePlan(now, dur) {
  const d = Math.max(0.5, dur)
  return { start: now, end: now + d, out: { from: now, tau: d / 4, silentAt: now + d * 1.2 }, in: { from: now, tau: d / 3, fullAt: now + d } }
}

/** A random time gap in [lo, hi] seconds, stretched by `slow` (>= 1, from the sleep timer). */
export const gap = (range, rng, slow = 1) => rng.range(range[0], range[1]) * slow
