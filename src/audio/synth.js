// Small Web Audio helpers: generated noise (no sample files), HRTF panners, direction maths.

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export { smoothstep }

/**
 * Web Audio's frame is right-handed: +x right, +y up, +z toward the listener (so "forward" is -z).
 * A compass direction (azimuth clockwise from north, altitude) is placed at
 *   x = east, y = up, z = -north,
 * and the listener faces azimuth psi with forward = (sin psi, 0, -cos psi); right is (cos psi, 0, sin psi).
 */
export function audioDirFromAzAlt(azDeg, altDeg, r = 1) {
  const a = (azDeg * Math.PI) / 180, e = (altDeg * Math.PI) / 180
  return [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r]
}
export function listenerFromLook(azDeg, altDeg) {
  const f = audioDirFromAzAlt(azDeg, altDeg, 1)
  const u = audioDirFromAzAlt(azDeg, altDeg + 90, 1)
  return { fwd: f, up: u }
}

/** Samples of a noise loop. color: 'brown' (deep rumble), 'pink'-ish, or 'white'. What would have come after the end is blended into the start, so the loop has no click. */
export function noiseLoop(len, color = 'brown', fade = Math.min(4000, len >> 2)) {
  const x = new Float32Array(len + fade)
  let last = 0, b0 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < x.length; i++) {
    const w = Math.random() * 2 - 1
    if (color === 'brown') { last = (last + 0.02 * w) / 1.02; x[i] = last * 3.5 }
    else if (color === 'pink') { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2 }
    else x[i] = w * 0.5
  }
  for (let i = 0; i < fade; i++) { const k = (i / fade) * Math.PI / 2; x[i] = x[len + i] * Math.cos(k) + x[i] * Math.sin(k) }
  return x.subarray(0, len)
}
export function noiseBuffer(ctx, seconds = 8, color = 'brown', channels = 1) {
  const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(channels, len, ctx.sampleRate)
  for (let c = 0; c < channels; c++) buf.getChannelData(c).set(noiseLoop(len, color))
  return buf
}

export function setNodePos(node, x, y, z, ctx, glide = 0) {
  const t = ctx.currentTime
  if (node.positionX) {
    for (const [p, v] of [[node.positionX, x], [node.positionY, y], [node.positionZ, z]]) {
      if (glide > 0) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + glide) } else p.setValueAtTime(v, t)
    }
  } else node.setPosition(x, y, z)
}

/** HRTF panner at a position in the audio frame. */
export function makePanner(ctx, [x, y, z], { refDistance = 1, rolloff = 0.15 } = {}) {
  const p = ctx.createPanner()
  p.panningModel = 'HRTF'
  p.distanceModel = 'inverse'
  p.refDistance = refDistance
  p.rolloffFactor = rolloff
  setNodePos(p, x, y, z, ctx)
  return p
}

export function setListener(ctx, fwd, up) {
  const l = ctx.listener
  const t = ctx.currentTime
  if (l.forwardX) {
    // glide a little so head turns never click
    for (const [p, v] of [[l.forwardX, fwd[0]], [l.forwardY, fwd[1]], [l.forwardZ, fwd[2]], [l.upX, up[0]], [l.upY, up[1]], [l.upZ, up[2]]]) p.setTargetAtTime(v, t, 0.04)
  } else if (l.setOrientation) l.setOrientation(fwd[0], fwd[1], fwd[2], up[0], up[1], up[2])
}

/**
 * One gust of wind from a world direction: noise through a sweeping band-pass, a slow
 * attack and a long release (never a pop), panned with HRTF and drifting a little as it passes.
 */
export function gustBurst(ctx, out, noise, { az = 0, alt = 4, level = 0.4, freq = 380, q = 0.8, attack = 2.2, release = 4, drift = 28, dist = 9 } = {}) {
  const t0 = ctx.currentTime + 0.05
  const src = ctx.createBufferSource()
  src.buffer = noise
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = q
  bp.frequency.setValueAtTime(freq * 0.75, t0)
  bp.frequency.linearRampToValueAtTime(freq * 1.25, t0 + attack + release * 0.4)
  bp.frequency.linearRampToValueAtTime(freq * 0.8, t0 + attack + release)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(level, t0 + attack)
  g.gain.setTargetAtTime(0, t0 + attack, release / 3)
  const pos0 = audioDirFromAzAlt(az - drift / 2, alt, dist)
  const pan = makePanner(ctx, pos0, { rolloff: 0.05 })
  const p1 = audioDirFromAzAlt(az + drift / 2, alt, dist)
  setNodePos(pan, p1[0], p1[1], p1[2], ctx, attack + release)
  src.connect(bp).connect(g).connect(pan).connect(out)
  const end = t0 + attack + release * 2.2
  src.start(t0, Math.random() * 4)
  src.stop(end)
  src.onended = () => { try { pan.disconnect(); g.disconnect() } catch { /* already gone */ } }
  return end
}
