// The instruments. Each plays one note into `dest` and tidies itself up. All soft: no attack faster than a few ms, no overtone above 4.2 kHz.
//   struck   parts = [overtone, strength], a = attack time constant, tau = [shortest, longest] ring
//   held     a = rise, hold = [lo, hi] seconds, r = release; plus what makes it itself (vibrato, breath, an opening low-pass)
const TOP = 4200
const INST = {
  bell: { parts: [[1, 1], [2, 0.2], [3, 0.055]], a: 0.012, tau: [2.6, 4] },
  glass: { parts: [[1, 1], [2.76, 0.3], [5.4, 0.09]], a: 0.005, tau: [1.5, 2.6] },
  harp: { parts: [[1, 1], [2, 0.36], [3, 0.16], [4, 0.07]], a: 0.007, tau: [0.9, 1.6] },
  keys: { parts: [[1, 1], [2, 0.3], [3, 0.12], [4, 0.04]], a: 0.016, tau: [1.1, 1.8] },
  felt: { parts: [[1, 1], [2, 0.07]], a: 0.06, tau: [1.4, 2.3] },
  star: { parts: [[1, 1], [2, 0.22], [4.02, 0.05]], a: 0.03, tau: [2.2, 3.8] },
  spark: { parts: [[1, 1], [2.02, 0.12]], a: 0.004, tau: [0.35, 0.8] },
  gong: { parts: [[1, 1], [2.01, 0.5], [2.98, 0.3], [4.1, 0.12]], a: 0.22, tau: [3, 4.6] },
  wave: { parts: [[1, 1], [2, 0.16]], a: 0.28, tau: [1.2, 1.9] },
  edge: { parts: [[1, 1], [2, 0.12], [3, 0.3], [5, 0.12]], rise: 1.3, hold: [1.6, 3], r: 3.4 },
  reed: { parts: [[1, 1], [2, 0.42], [3, 0.3], [4, 0.1]], rise: 0.55, hold: [1.5, 3], r: 1.7, vibrato: [4.6, 9], slide: -55, breath: [0.12, 3] },
  horn: { parts: [[1, 1], [2, 0.8], [3, 0.55], [4, 0.36], [5, 0.22]], rise: 5.5, hold: [6.5, 9], r: 8, sweep: [220, 780] },
  ember: { parts: [[1, 1], [2, 0.8], [3, 0.6], [4, 0.4], [6, 0.2]], rise: 0.9, hold: [1, 1.8], r: 2.2, sweep: [110, 520] },
  breath: { parts: [[1, 0.3]], rise: 1.8, hold: [2.2, 4], r: 4, breath: [1.6, 22] },
}
export const INSTRUMENTS = Object.keys(INST)

/** Two seconds-and-a-bit of soft noise that loops without a click. */
export function makeNoise(ctx, rng, seconds = 4.3) {
  const n = Math.floor(ctx.sampleRate * seconds), x = Math.floor(ctx.sampleRate * 0.4), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), raw = new Float32Array(n + x)
  for (let i = 0; i < n + x; i++) raw[i] = rng() * 2 - 1
  for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; d[i] = i < x ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i] }
  return b
}

/** Play one note at time t. Returns { end, nodes, out }: when it has died away, and what to stop to cut it short. */
export function playNote(ctx, inst, { t, f, level, pan = 0, rng, noise, dest, long = 1 }) {
  const I = INST[inst], nodes = [], env = ctx.createGain(), e = env.gain
  let end
  e.setValueAtTime(0, t)
  if (I.tau) {
    const tau = rng.range(I.tau[0], I.tau[1]) * long
    e.setTargetAtTime(level, t, I.a); e.setTargetAtTime(0, t + Math.max(0.05, I.a * 3), tau); end = t + tau * 6.5
  } else {
    const off = t + Math.max(I.rise, rng.range(I.hold[0], I.hold[1]) * long)
    e.setTargetAtTime(level, t, I.rise / 3); e.setTargetAtTime(0, off, I.r / 4); end = off + I.r * 1.6
  }
  let into = env
  if (I.sweep) { // opens as it swells, closes as it goes
    const lp = ctx.createBiquadFilter(), off = end - I.r * 1.6; lp.type = 'lowpass'; lp.Q.value = 0.7
    lp.frequency.setValueAtTime(I.sweep[0], t); lp.frequency.linearRampToValueAtTime(I.sweep[1], Math.min(off, t + I.rise * 1.2)); lp.frequency.setTargetAtTime(I.sweep[0], off, I.r / 4)
    lp.connect(env); into = lp; nodes.push(lp)
  }
  let bend = null
  if (I.vibrato) {
    const o = ctx.createOscillator(); bend = ctx.createGain(); o.frequency.value = I.vibrato[0] * rng.range(0.9, 1.1)
    bend.gain.setValueAtTime(0, t); bend.gain.setTargetAtTime(I.vibrato[1], t + 0.8, 0.5) // it comes in once the note is settled
    o.connect(bend); o.start(t); o.stop(end); nodes.push(o, bend)
  }
  for (const [mult, lv] of I.parts) {
    if (f * mult > TOP && mult > 1) continue
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = f * mult; g.gain.value = lv
    if (I.slide) { o.detune.setValueAtTime(I.slide, t); o.detune.setTargetAtTime(0, t, 0.14) } else if (mult > 1) o.detune.value = rng.range(-4, 4)
    if (bend) bend.connect(o.detune)
    o.connect(g).connect(into); o.start(t); o.stop(end); nodes.push(o, g)
  }
  if (I.breath) {
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain()
    n.buffer = noise; n.loop = true; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = I.breath[1]; g.gain.value = I.breath[0]
    n.connect(bp).connect(g).connect(into); n.start(t, rng() * 3); n.stop(end); nodes.push(n, bp, g)
  }
  let out = env
  if (ctx.createStereoPanner) { out = ctx.createStereoPanner(); out.pan.value = pan; env.connect(out); nodes.push(out) }
  out.connect(dest); nodes.push(env)
  return { end, nodes, out }
}
