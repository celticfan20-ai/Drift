// A close orbit of Jupiter, 14,000 km over the clouds. The orbit is ours; the Sun, the spin, the Great Red Spot's place, the moons and their shadows are real.
import * as THREE from 'three'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture, TileWindow } from '../engine/textures.js'
import { noiseTexture, rng } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { JUPITER } from './jupiterShader.js'
import { bodyMatrix, toBody, fromBody, sunFrom } from '../../../lib/astro/bodyframe.js'
import { MOONS, moonPositionsEqj, grsLonE, grsShift0, JUP_R_KM } from '../../../lib/astro/jovian.js'
import { shadowsNow, eclipsedNow, nextMoonEvent, fullShadow, LEAD } from '../../../lib/astro/moonshadows.js'
import { tapFacts, sunCard, hitBall, apart } from './tapFacts.js'
import { norm, cross, dot, sub, mul, add, clamp, headingOf } from '../engine/look.js'

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), ll = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)]
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const RE = 71492, PO = 0.93513, ALT = 14000, RHO = 1 + ALT / RE, RATE = Math.sqrt(126686534 / (RE + ALT) ** 3) / D, DIP = Math.acos(1 / RHO) / D, HIGH = 1.34
const MAPS = { io: '/globe/io-color-2k.webp', europa: '/globe/europa-color-2k.webp', ganymede: '/watch/jupiter/moon-ganymede.webp', callisto: '/watch/jupiter/moon-callisto.webp' }
const EXPO = { ganymede: 2.6, callisto: 2.8 }, FILL = { io: 0.32, europa: 0.28, ganymede: 0.36, callisto: 0.28 } // how far each moon is brightened in the shadow, so all four end up about as easy to see
export const DARK = 30, SKIP = 6, BEFORE = 12 // seconds you watch the dark moon, the ease forward takes, and are left before the light comes back
export const GAP = [10, 20] // seconds between lightning strikes
const OVAL_N = ll(77, 172), OVAL_S = ll(-86, -40) // centres of the auroral ovals (east longitude), after Hubble and Juno maps
const lonOf = (v) => Math.atan2(v[1], v[0]) / D
/** Unit vector `deg` along the great circle that leaves p on compass bearing az. */
export function along(p, az, deg) { const e = norm(cross([0, 0, 1], p)), n = cross(p, e), h = add(mul(n, Math.cos(az * D)), mul(e, Math.sin(az * D))); return { p: add(mul(p, Math.cos(deg * D)), mul(h, Math.sin(deg * D))), h: add(mul(h, Math.cos(deg * D)), mul(p, -Math.sin(deg * D))) } }

/** A point on the clouds that is in the picture and in the dark, clear of the captions: { p, dist } or null. view: { r, u, f, p, tan }, all in Jupiter's frame. */
export function pickStrike(view, sun, rnd = Math.random) {
  let best = null
  for (let i = 0; i < 60; i++) {
    const x = (rnd() * 2 - 1) * 0.72 * view.tan[0], y = (-0.42 + rnd() * 1.25) * view.tan[1], d = norm(add(view.f, add(mul(view.r, x), mul(view.u, y)))), q = (v) => [v[0], v[1], v[2] / PO], a = q(view.p), b = q(d), A = dot(b, b), B = dot(a, b), C = B * B - A * (dot(a, a) - 1)
    if (C <= 0 || B >= 0) continue
    const t = (-B - Math.sqrt(C)) / A, h = add(view.p, mul(d, t)), p = norm(q(h)), mu = -dot(norm([h[0], h[1], h[2] / PO / PO]), d)
    if (dot(p, sun) > -0.09 || mu < 0.16) continue
    const score = Math.abs(p[2]) * 0.4 + rnd(); if (!best || score > best.score) best = { p, dist: t, score }
    if (i > 24) break
  }
  return best
}

const MOON_FACTS = { io: 'The most volcanic world we know. Jupiter’s pull kneads it like dough, which keeps its inside molten.', europa: 'A shell of ice over a salty ocean that may hold twice as much water as all of Earth’s seas.', ganymede: 'The largest moon there is, wider than the planet Mercury, and the only moon known to make a magnetic field of its own.', callisto: 'One of the most cratered faces in the solar system: little has changed there for 4 billion years.' }
export default class JupiterScene {
  constructor(host, { clock, params }) {
    this.clock = clock; this.ac = new AbortController(); this.which = params?.get('view') || 'day'; this.lead0 = params?.get('lead'); this.rand = rng(Date.now() & 0xffff); this.t = 0
    this.bolts = Array.from({ length: 5 }, () => ({ t: 9, len: 0 })); this.nextBolt = 4; this.link = params?.get('t') ? { t: params.get('t'), moon: params.get('moon') } : null; this.calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    this.sway = { yaw: 6, pitch: 1.4, yawT: 113, pitchT: 71 }; this.stage = new Stage(host, { look: { pitch: -36, fov: 60, minPitch: -88, maxPitch: 50, sway: this.sway } }); tapFacts(this, (d, pad) => this._what(d, pad))
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, signal = this.ac.signal
    const base = await loadTexture(r, '/watch/jupiter/base.webp', { signal }); if (s.dead) return
    this.noise = s.own(noiseTexture(512)); this.noise.anisotropy = 8; this.col = s.own(new TileWindow(r, { url: '/watch/jupiter', size: 384, minRow: 0, maxRow: 15 })); s.own(base)
    const u = this.u = Object.fromEntries(Object.entries({ uP: V([0, 0, 0]), uR: V([0, 0, 0]), uU: V([0, 0, 0]), uF: V([0, 0, 0]), uSun: V([0, 0, 0]), uMagN: V(OVAL_N), uMagS: V(OVAL_S), uTan: new THREE.Vector2(), uJit: s.jitter, uSeed: 0, uPx: 0.001, uShift: 0, uTime: 0, uAur: 0, uSunR: 0.0009, uWin: new THREE.Vector4(), uMoon: MOONS.map(() => new THREE.Vector4()), uBolt: this.bolts.map(() => new THREE.Vector4(0, 0, 0, 0)), uBoltR: this.bolts.map(() => 0.02), uBig: -1, uMoonT: base, uBigX: V([1, 0, 0]), uDim: 0, uStarN: 100, uStarK: 0, uSky: new THREE.Matrix3(), uMoonC: MOONS.map((m) => V(m.color.map((v) => v ** 1.6))), uCol: this.col.tex, uBase: base, uReady: this.col.ready, uNoise: this.noise }).map(([k, value]) => [k, { value }]))
    this.mat = s.own(quadMaterial(JUPITER, u))
    this.stars = s.own(makeStars({ uniforms: { uP: u.uP }, decl: 'uniform vec3 uP;', seen: 'vec3 k=vec3(1.,1.,1.0694)/1.004, a=uP*k, b=d*k; float A=dot(b,b), B=dot(a,b), C=dot(a,a)-1.; return B<0.&&B*B-A*C>0. ? 0. : 1.;' }))
    const map = this.view(this.which, false); this._state(0); await Promise.all([map, this._ground(6000)]); if (s.dead) return
    s.tri.material = this.mat; await r.compileAsync(s.qScene, s.qCam).catch(() => {})
    if (s.dead) return
    onStep?.(); this.ready = true; s.start((dt, t) => this.frame(dt, t))
  }
  async _ground(ms) { const t0 = performance.now(); while (!this.stage.dead && !this.col.complete && performance.now() - t0 < ms) { this._tiles(0.2); await new Promise((f) => setTimeout(f, 30)) } }
  _tiles(dt) { const lon = lonOf(this.pos) - this.shift / D, lat = Math.asin(clamp(this.pos[2] / RHO, -1, 1)) / D; this.col.update(((lon + 540) % 360) - 180, lat, dt); const w = this.col.window; this.u.uWin.value.set(((w.x0 % 32) + 32) % 32, w.y0, 0, 0) }
  /** Where to fly: the sunlit clouds, the night side, or a moon's shadow (now, or the next one if there is none). */
  view(id, wait = true) {
    this.which = id
    const L = this.stage.look, link = this.link; this.link = null; this.ev = null; this.skip = null; this.skipped = false; this.dark = 0; this.told = 0; this.dim = 0; this.u.uDim.value = 0; this.u.uStarK.value = 0; this.u.uBig.value = -1; L.baseFov = 60; L.sway = { ...this.sway }; let map = null
    if (id === 'shadow' || id === 'eclipse') { // open just before it starts, also when it is already under way
      const real = this.clock.src?.() || this.clock.now(), t = link && Date.parse(link.t), e = (t && nextMoonEvent(id, new Date(t), { hours: 1, moon: link.moon })) || nextMoonEvent(id, real, { hours: 24 * 9 })
      if (e) { this.ev = e; this.clock.setEpoch(id, new Date(e.start.getTime() - LEAD).toISOString()); if (id === 'eclipse') { e.full = fullShadow(e); map = this._map(e.moon) } } else this.clock.setEpoch('now')
    } else this.clock.setEpoch('now')
    const date = this.clock.now(), M = bodyMatrix('Jupiter', date), sun = toBody(M, sunFrom('Jupiter', date).dir), sl = lonOf(sun); let T, az, lead
    if (id === 'night') { const d = clamp(((lonOf(OVAL_N) - (sl + 180) + 540) % 360) - 180, -55, 55); T = ll(62, sl + 180 + d); az = 12; lead = -6 }
    else { const g = ll(-20.5, grsLonE(date.getTime())), h = Math.asin(dot(g, sun)) / D; T = h > 14 && h < 80 ? ll(-15, lonOf(g) - 3) : ll(-14, sl - 28); az = 138; lead = -14 }
    if (this.lead0 != null) lead = Number(this.lead0)
    const o = along(T, az, lead); this.A = fromBody(M, o.p); this.B = fromBody(M, o.h); this.t0 = date.getTime(); this.exp = undefined; this.stage.fresh = true; this.stage.look.recenter(); this.snap = true
    if (this.ev) this._entry(id)
    if (wait) { this._state(0); return Promise.all([map, this._ground(6000)]) }
    return map
  }
  /** Where in the picture of Jupiter the event begins, fixed to the Sun rather than to the turning planet. */
  _entry() { if (this.ev.kind !== 'shadow') return; const d = new Date(this.ev.start.getTime() + 4000), p = shadowsNow(d).find((x) => x.moon === this.ev.moon)?.point; this.first = p ? this._sunFrame(toBody(bodyMatrix('Jupiter', d), p), d) : [0, -80] }
  _sunFrame(v, date) { const s = toBody(bodyMatrix('Jupiter', date), sunFrom('Jupiter', date).dir), n = norm(v); return [Math.asin(n[2]) / D, ((lonOf(n) - lonOf(s) + 540) % 360) - 180] }
  async _map(id) { try { const t = await loadTexture(this.stage.renderer, MAPS[id], { signal: this.ac.signal }); if (this.stage.dead || this.ev?.moon !== id) { t.dispose(); return } this.moonMap?.dispose(); this.moonMap = t; this.u.uMoonT.value = t; this.u.uBig.value = MOONS.findIndex((m) => m.id === id) } catch (e) { if (!this.stage.dead) console.warn('moon map', e) } }
  /** The camera for an event. A shadow: high over the day side ahead of it, looking back as it comes. An eclipse: out beside Jupiter, zoomed in on the moon, the Sun behind us. */
  _eventCam(date, M, sun) {
    const e = this.ev, i = MOONS.findIndex((m) => m.id === e.moon), L = this.stage.look
    if (e.kind === 'eclipse') {
      const m = mul(toBody(M, moonPositionsEqj(date)[i]), JUP_R_KM / RE), s0 = e.side ||= (() => { const d = new Date(e.start.getTime()), B = bodyMatrix('Jupiter', d), q = toBody(B, moonPositionsEqj(d)[i]), s = toBody(B, sunFrom('Jupiter', d).dir), o = sub(q, mul(s, dot(q, s))); return fromBody(B, norm(o)) })()
      const P = add(mul(toBody(M, s0), 2.4), mul(sun, 0.5)), v = sub(m, P), r = Math.hypot(...v), fw = mul(v, 1 / r), up = norm(sub([0, 0, 1], mul(fw, fw[2]))), fov = 2 * Math.asin(MOONS[i].radiusKm / RE / r) / D / 0.27
      L.baseFov = fov; L.sway = { ...L.sway, yaw: fov * 0.035, pitch: fov * 0.02 }; if (!L.held) L.basePitch = -fov * 0.09
      this.u.uStarN.value = e.starN ||= 9 / (fov * D)
      this.u.uBigX.value.set(...norm([-m[0], -m[1], 0])); return { P, up, fw }
    }
    const now = shadowsNow(date).find((x) => x.moon === e.moon)?.point, a = now ? this._sunFrame(toBody(M, now), date) : date > e.start ? this.last || this.first : this.first; this.last = a
    const sl = lonOf(sun), aim = ll(a[0], a[1] + sl), w = Math.max(a[1], -90), c = Math.min(62, w + 37 - 15 * smooth(-86, -52, w)), up = ll(a[0] * 0.8, c + sl), P = mul(up, HIGH), v = norm(sub([aim[0], aim[1], aim[2] * 0.935], P)), fw = norm(sub(v, mul(up, dot(v, up))))
    if (!L.held) L.basePitch = Math.asin(dot(v, up)) / D - 7
    return { P, up, fw, aim }
  }
  again() { return this.view(this.which) }
  /** When the skip lands: a few seconds of watching before the first light returns, at the chosen speed. */
  _landing() { return this.ev.full.to.getTime() - BEFORE * 1000 * this.clock.rate }
  jump() {
    if (this.skip) return Promise.resolve() // it carries on to the same place
    if (this.skipped) { this.clock.setEpoch('eclipse', new Date(this._landing()).toISOString()); this.stage.fresh = true; return Promise.resolve() }
    if (this.ev) this.link = { t: new Date(this.ev.start.getTime() - LEAD).toISOString(), moon: this.ev.moon }; return this.view(this.which)
  }
  _state(dt) {
    const s = this.stage, u = this.u, date = this.clock.now(), M = this.M = bodyMatrix('Jupiter', date), S = sunFrom('Jupiter', date), sun = this.sun = toBody(M, S.dir), cam = this.ev && this._eventCam(date, M, sun), a = RATE * (date.getTime() - this.t0) / 1000 * D
    const up = cam?.up || toBody(M, add(mul(this.A, Math.cos(a)), mul(this.B, Math.sin(a)))), fw = cam?.fw || toBody(M, add(mul(this.B, Math.cos(a)), mul(this.A, -Math.sin(a)))), P = this.pos = cam?.P || mul(up, RHO); this.t += dt * (this.clock.rate > 1 ? 1.6 : 1)
    this.shift = grsShift0(date.getTime()) * D
    const el = this.sunEl = Math.asin(clamp(dot(up, sun), -1, 1)) / D, lat = this.lat = Math.asin(clamp(norm(P)[2], -1, 1)) / D
    const oval = lat > 0 ? OVAL_N : OVAL_S, day = this.day = smooth(-14, 8, Math.asin(clamp(dot(along(up, 0, 0).p, sun), -1, 1)) / D + 6)
    let target = 0
    if (!cam && Math.abs(lat) > 28 && day < 0.9) target = clamp(headingOf(norm(sub(oval, P)), fw, up), -100, 100) * smooth(28, 42, Math.abs(lat)) * (1 - day)
    const L = s.look; if (!L.held && !cam) L.basePitch = -DIP - Math.atan(0.36 * Math.tan(L.baseFov * D / 2)) / D
    L.update(dt, target, s.finger); if (!dt || this.snap) { L.auto = target; this.snap = false }
    const ax = L.axes(fw, up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    u.uP.value.set(...P); u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.OH; u.uSun.value.set(...sun); u.uSunR.value = 695700 / (S.au * 149597870.7); u.uShift.value = this.shift; u.uTime.value = this.t
    this.moons = moonPositionsEqj(date).map((m, i) => { const v = mul(toBody(M, m), JUP_R_KM / RE); u.uMoon.value[i].set(...v, MOONS[i].radiusKm / RE); return v })
    // exposure follows the ground ahead
    const seen = cam?.aim ? norm(add(cam.aim, up)) : norm(add(mul(up, Math.cos(12 * D)), mul(norm(sub(ax.f, mul(up, dot(ax.f, up)))), Math.sin(12 * D)))), se = Math.asin(clamp(dot(seen, sun), -1, 1)) / D, dl = smooth(-5, 5, se)
    const e = dl * clamp(0.62 / Math.max(0.16, Math.sin(Math.max(se, 0) * D) ** 0.8), 0.72, 2.4) + (1 - dl) * (2.4 + 5 * smooth(-4, -16, se)), want = this.ev?.kind === 'eclipse' ? EXPO[this.ev.moon] || 1.3 : e; this.exp = this.exp === undefined ? want : this.exp + (want - this.exp) * (1 - Math.exp(-dt / 2.5)); s.exposure = this.exp; this.night = 1 - dl
    u.uAur.value = 9
    this.view0 = { r: ax.r, u: ax.u, f: ax.f, p: P, tan }; this.up = up; this.fw = fw
  }
  _what(d, pad) {
    const P = this.pos, t = hitBall(P, d, 1, 1 / PO)
    if (t === null) {
      for (const [i, m] of this.moons.entries()) { const v = sub(m, P), far = Math.hypot(...v), w = Math.asin(Math.min(1, MOONS[i].radiusKm / RE / far)) / D; if (apart(d, mul(v, 1 / far)) < w + pad * 0.6) return { name: MOONS[i].name, fact: MOON_FACTS[MOONS[i].id] } }
      return apart(d, this.sun) < pad ? sunCard('jupiter') : null
    }
    const h = norm(add(P, mul(d, t))), lat = Math.asin(h[2]) / D, a = Math.abs(lat), side = lat >= 0 ? 'north' : 'south', N = side[0].toUpperCase() + side.slice(1)
    if (dot(h, this.sun) < -0.03) return { name: 'The night side', fact: `Lightning flickers here, as Juno has seen. The strikes are real in kind, but where and when they flash in this view is made up.${a > 60 ? ' The glow near the pole is the aurora, far stronger than any on Earth.' : ''}` }
    if (apart(h, ll(-20.5, grsLonE(this.clock.now().getTime()))) < 8) return { name: 'The Great Red Spot', fact: 'A storm wider than Earth, watched without a break since 1831. It has been shrinking for more than a century.' }
    if (a < 7) return { name: 'The equatorial zone', fact: 'Bright clouds of ammonia ice, carried around the planet by winds of over 200 miles an hour.' }
    if (a < 19) return { name: `${N} equatorial belt`, fact: 'A dark band where the high white clouds are thin, so you see deeper, warmer and browner ones. The south belt sometimes fades away for months.' }
    if (a < 55) return { name: `${N} temperate belts`, fact: 'Jet streams run east and west in turn, and storms roll between them like ball bearings. Juno found that these winds reach about 2,000 miles down.' }
    return { name: `The ${side} pole`, fact: 'No stripes here, only storms. Juno found giant cyclones packed in a ring around each pole, each about as wide as the United States.' }
  }
  /** An eclipse lasts hours. After a while in full shadow, ease on to just before the moon comes back out. Whichever speed is chosen, it lands at the same place. */
  _eclipse(dt) {
    const e = this.ev, c = this.clock, u = this.u; if (e?.kind !== 'eclipse') return
    let t = c.now().getTime()
    if (e.full && !this.skipped && !this.skip && t > e.full.from) {
      const to = this._landing(); this.dark += dt
      if (this.dark > DARK && to - t > 60000) this.skip = { from: t, to, s: 0 }
    }
    const k = this.skip; let fast = 0
    if (k) {
      k.s += dt; k.to = this._landing(); const x = Math.min(1, k.s / SKIP), f = x * x * x * (x * (6 * x - 15) + 10); fast = Math.sin(Math.PI * x)
      t = k.from + (k.to - k.from) * f; c.ahead += t - c.now().getTime()
      if (x >= 1) { c.setEpoch('eclipse', new Date(t).toISOString()); this.skipped = true; this.skip = null; this.told = 4 }
    } else if (this.told > 0) this.told -= dt
    const st = eclipsedNow(new Date(t)).find((x) => x.moon === e.moon), part = st ? clamp(st.part, 0, 1) : 0, fill = FILL[e.moon], want = fill * smooth(0, 0.25, part) * (0.45 + 0.55 * smooth(0.7, 1, part))
    this.dim += (want - this.dim) * (1 - Math.exp(-dt / 1.5)); u.uDim.value = this.dim
    u.uStarK.value = (0.35 + 0.65 * this.dim / fill) * (1 - Math.min(1, fast * 3)) * 1.6 / (EXPO[e.moon] || 1.3) // the stars would only streak while time runs
  }
  /** A strike every 10 to 20 seconds, at a place on the night side that is in the picture right now. None if no night is in view. */
  _lightning(dt) {
    this.nextBolt -= dt
    if (this.nextBolt < 0) {
      const p = this.ev?.kind === 'eclipse' ? null : pickStrike(this.view0, this.sun, this.rand)
      this.nextBolt = p ? GAP[0] + this.rand() * (GAP[1] - GAP[0]) : 1
      if (p) this._strike(p)
    }
    this.bolts.forEach((b, i) => {
      if (!b.p) return; b.t += dt; let k = 0; for (const [t, a] of b.beats) if (b.t > t) k = Math.max(k, a * Math.min(1, (b.t - t) / 0.05) * Math.exp(-Math.max(0, b.t - t - 0.07) * 5.5))
      this.u.uBolt.value[i].set(...b.p, k < 0.004 ? 0 : k * b.peak); this.u.uBoltR.value[i] = b.r
    })
  }
  _strike({ p, dist }) { // one storm: a main flash that flickers, and one or two weaker ones beside it
    const n = this.calm ? 1 : 2 + Math.floor(this.rand() * 2); this.lastStrike = { p, at: performance.now() }
    for (let i = 0; i < n; i++) {
      const b = this.bolts[this.slot = ((this.slot ?? -1) + 1) % this.bolts.length], r = 0.024 * clamp(dist / 0.45, 0.6, 2.6), o = i ? [0, 0, 0].map(() => (this.rand() - 0.5) * r * 5) : [0, 0, 0]
      Object.assign(b, { p: norm(add(p, o)), t: i ? -0.15 - this.rand() * 0.5 : 0, r: r * (i ? 0.45 + 0.3 * this.rand() : 1), peak: i ? 0.35 + 0.25 * this.rand() : 0.85 + 0.25 * this.rand(), beats: this.calm ? [[0, 1]] : [[0, 1], [0.38 + this.rand() * 0.15, 0.5 + this.rand() * 0.4], ...(this.rand() < 0.5 ? [[0.95 + this.rand() * 0.2, 0.6]] : [])] })
    }
  }
  frame(dt) {
    const s = this.stage, u = this.u; this._eclipse(dt); this._state(dt); this._tiles(dt); u.uSky.value.set(...this.M[0], ...this.M[1], ...this.M[2]); this._lightning(dt); u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr)
    const m = this.stars.mat.uniforms, M = this.M; m.uSky.value.set(...M[0], ...M[1], ...M[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 0.03 + 0.35 * this.night
    s.renderer.setRenderTarget(s.hdr); s.renderer.render(this.stars.scene, s.qCam)
    s.blend(this.ev?.kind === 'eclipse' ? this._still() : this.view0); s.glowK = 0.05; s.contrast = 1.18; s.sat = 1.06; s.vig = 0.35
  }
  /** The view for mixing frames in an eclipse: held against the stars and the moon, not the fast-turning planet, so neither smears. */
  _still() { const v = this.view0, M = this.M, m = this.moons[MOONS.findIndex((x) => x.id === this.ev.moon)]; return { r: fromBody(M, v.r), u: fromBody(M, v.u), f: fromBody(M, v.f), p: fromBody(M, sub(v.p, m)), tan: v.tan, follow: true } }
  readout() {
    if (!this.pos) return null
    if (this.ev) return this._eventText()
    const g = ll(-20.5, grsLonE(this.clock.now().getTime())), near = Math.acos(clamp(dot(g, this.up), -1, 1)) / D < 22, la = Math.round(Math.abs(this.lat)), ns = this.lat >= 0 ? 'north' : 'south'
    const a = Math.abs(this.lat), belt = a < 7 ? 'the bright equatorial zone' : a < 19 ? `the ${ns} equatorial belt` : a < 28 ? `the ${ns} tropical zone` : a < 50 ? `the ${ns} temperate belts` : `the ${ns} polar storms`
    return { title: near ? 'Near the Great Red Spot' : `Over ${belt}`, light: this.sunEl > 4 ? 'Daylight' : this.sunEl > -8 ? 'Sunset and sunrise line' : 'Night side', sun: { el: this.sunEl }, date: this.clock.now(), line: `14,000 km up, 38 km/s, ${la}° ${ns}`,
      realNote: 'Real speed. The Sun, spin and moons as they are right now.', fastNote: 'Time is sped up 10 times, starting from now.' }
  }
  _eventText() {
    const e = this.ev, d = this.clock.now(), sec = Math.ceil((e.start - d) / 1000), ecl = e.kind === 'eclipse', st = ecl && eclipsedNow(d).find((x) => x.moon === e.moon), out = d > (+e.start + +e.end) / 2, left = Math.ceil((e.end - d) / 60000)
    const light = sec > 0 ? `Starts in ${sec > 90 ? `${Math.ceil(sec / 60)} min` : `${sec} s`}` : this.skip ? 'Skipping ahead' : left <= 0 ? (ecl ? 'Back in full sunlight' : 'It is over') : ecl ? (st?.full ? 'Fully in Jupiter’s shadow' : out ? 'Coming back into sunlight' : 'Jupiter’s shadow is crossing it') : 'Crossing the clouds'
    const line = ecl ? `Zoomed in ${Math.round(60 / this.stage.look.baseFov)} times. Jupiter is out of the picture` : `${Math.round((HIGH - 1) * RE / 1000)},000 km up, looking back at the sunrise line`, k = e.active ? 'from the start of the one going on now' : 'at the next real one'
    const sun = ecl ? (st?.full ? { el: -20 } : st ? { el: 0, rising: out } : { el: 30 }) : { el: 2, rising: true } // the moon's own light going out; or the sunrise line in view
    const to = this.skip?.to ?? (this.told > 0 ? d.getTime() : 0), cut = this.skipped ? ' The long dark middle was skipped.' : ''
    return { sun, skipTo: to ? new Date(to) : null, note: st?.full ? 'Brightened so you can see it. By eye it would be almost black.' : null, title: ecl ? `${e.name} in eclipse` : `${e.name}’s shadow`, light, date: d, line, realNote: `Real speed, ${k}.${cut}`, fastNote: `Time is sped up 10 times, ${k}.${cut}` }
  }
  dispose() { this.ac.abort(); this.moonMap?.dispose(); this.stage.dispose() }
}
