// A close orbit of Jupiter, 14,000 km over the clouds. The orbit is ours; the Sun, the spin, the Great Red Spot's place, the moons and their shadows are real.
import * as THREE from 'three'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture, TileWindow } from '../engine/textures.js'
import { noiseTexture, rng } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { JUPITER } from './jupiterShader.js'
import { bodyMatrix, toBody, fromBody, sunFrom } from '../../../lib/astro/bodyframe.js'
import { MOONS, moonPositionsEqj, grsLonE, grsShift0, JUP_R_KM } from '../../../lib/astro/jovian.js'
import { shadowsNow, nextShadow, eclipsedNow } from '../../../lib/astro/moonshadows.js'
import { norm, cross, dot, sub, mul, add, clamp, headingOf } from '../engine/look.js'

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), ll = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)]
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const RE = 71492, ALT = 14000, RHO = 1 + ALT / RE, RATE = Math.sqrt(126686534 / (RE + ALT) ** 3) / D, DIP = Math.acos(1 / RHO) / D
const OVAL_N = ll(77, 172), OVAL_S = ll(-86, -40) // centres of the auroral ovals (east longitude), after Hubble and Juno maps
const lonOf = (v) => Math.atan2(v[1], v[0]) / D
/** Unit vector `deg` along the great circle that leaves p on compass bearing az. */
export function along(p, az, deg) { const e = norm(cross([0, 0, 1], p)), n = cross(p, e), h = add(mul(n, Math.cos(az * D)), mul(e, Math.sin(az * D))); return { p: add(mul(p, Math.cos(deg * D)), mul(h, Math.sin(deg * D))), h: add(mul(h, Math.cos(deg * D)), mul(p, -Math.sin(deg * D))) } }

export default class JupiterScene {
  constructor(host, { clock, params }) {
    this.clock = clock; this.ac = new AbortController(); this.which = params?.get('view') || 'day'; this.lead0 = params?.get('lead'); this.rand = rng(Date.now() & 0xffff); this.t = 0
    this.bolts = Array.from({ length: 5 }, () => ({ t: 9, len: 0 })); this.nextBolt = 1
    this.stage = new Stage(host, { look: { pitch: -36, fov: 60, minPitch: -88, maxPitch: 50, sway: { yaw: 6, pitch: 1.4, yawT: 113, pitchT: 71 } } })
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, signal = this.ac.signal
    const base = await loadTexture(r, '/watch/jupiter/base.webp', { signal }); if (s.dead) return
    this.noise = s.own(noiseTexture(512)); this.noise.anisotropy = 8; this.col = s.own(new TileWindow(r, { url: '/watch/jupiter', size: 384, minRow: 0, maxRow: 15 })); s.own(base)
    const u = this.u = Object.fromEntries(Object.entries({ uP: V([0, 0, 0]), uR: V([0, 0, 0]), uU: V([0, 0, 0]), uF: V([0, 0, 0]), uSun: V([0, 0, 0]), uMagN: V(OVAL_N), uMagS: V(OVAL_S), uTan: new THREE.Vector2(), uJit: s.jitter, uSeed: 0, uPx: 0.001, uShift: 0, uTime: 0, uAur: 0, uSunR: 0.0009, uWin: new THREE.Vector4(), uMoon: MOONS.map(() => new THREE.Vector4()), uBolt: this.bolts.map(() => new THREE.Vector4()), uMoonC: MOONS.map((m) => V(m.color.map((v) => v ** 1.6))), uCol: this.col.tex, uBase: base, uReady: this.col.ready, uNoise: this.noise }).map(([k, value]) => [k, { value }]))
    this.mat = s.own(quadMaterial(JUPITER, u))
    this.stars = s.own(makeStars({ uniforms: { uP: u.uP }, decl: 'uniform vec3 uP;', seen: 'vec3 k=vec3(1.,1.,1.0694)/1.004, a=uP*k, b=d*k; float A=dot(b,b), B=dot(a,b), C=dot(a,a)-1.; return B<0.&&B*B-A*C>0. ? 0. : 1.;' }))
    this.view(this.which, false); this._state(0); await this._ground(6000); if (s.dead) return
    s.tri.material = this.mat; await r.compileAsync(s.qScene, s.qCam).catch(() => {})
    if (s.dead) return
    onStep?.(); this.ready = true; s.start((dt, t) => this.frame(dt, t))
  }
  async _ground(ms) { const t0 = performance.now(); while (!this.stage.dead && !this.col.complete && performance.now() - t0 < ms) { this._tiles(0.2); await new Promise((f) => setTimeout(f, 30)) } }
  _tiles(dt) { const lon = lonOf(this.pos) - this.shift / D, lat = Math.asin(clamp(this.pos[2] / RHO, -1, 1)) / D; this.col.update(((lon + 540) % 360) - 180, lat, dt); const w = this.col.window; this.u.uWin.value.set(((w.x0 % 32) + 32) % 32, w.y0, 0, 0) }
  /** Where to fly: the sunlit clouds, the night side, or a moon's shadow (now, or the next one if there is none). */
  view(id, wait = true) {
    this.which = id
    if (id === 'shadow') { const s = nextShadow(this.clock.src?.() || this.clock.now()); if (s && !s.active) this.clock.setEpoch('shadow', new Date((s.start.getTime() + s.end.getTime()) / 2 - 240000).toISOString()); else this.clock.setEpoch('now'); this.shadow = s } else this.clock.setEpoch('now')
    const date = this.clock.now(), M = bodyMatrix('Jupiter', date), sun = toBody(M, sunFrom('Jupiter', date).dir), sl = lonOf(sun); let T, az, lead
    if (id === 'shadow' && this.shadow) { const p = shadowsNow(date).find((x) => x.moon === this.shadow.moon)?.point; T = p ? norm(toBody(M, p)) : ll(0, sl); az = 100; lead = -17 }
    else if (id === 'night') { const d = clamp(((lonOf(OVAL_N) - (sl + 180) + 540) % 360) - 180, -55, 55); T = ll(62, sl + 180 + d); az = 12; lead = -6 }
    else { const g = ll(-20.5, grsLonE(date.getTime())), h = Math.asin(dot(g, sun)) / D; T = h > 14 && h < 80 ? ll(-15, lonOf(g) - 3) : ll(-14, sl - 28); az = 138; lead = -14 }
    if (this.lead0 != null) lead = Number(this.lead0)
    const o = along(T, az, lead); this.A = fromBody(M, o.p); this.B = fromBody(M, o.h); this.t0 = date.getTime(); this.exp = undefined; this.stage.fresh = true; this.stage.look.recenter(); this.snap = true
    if (wait) { this._state(0); return this._ground(6000) }
  }
  again() { return this.view(this.which) }
  jump() { return this.view(this.which) }
  _state(dt) {
    const s = this.stage, u = this.u, date = this.clock.now(), M = this.M = bodyMatrix('Jupiter', date), S = sunFrom('Jupiter', date), sun = this.sun = toBody(M, S.dir), a = RATE * (date.getTime() - this.t0) / 1000 * D
    const up = toBody(M, add(mul(this.A, Math.cos(a)), mul(this.B, Math.sin(a)))), fw = toBody(M, add(mul(this.B, Math.cos(a)), mul(this.A, -Math.sin(a)))), P = this.pos = mul(up, RHO); this.t += dt * (this.clock.rate > 1 ? 1.6 : 1)
    this.shift = grsShift0(date.getTime()) * D
    const el = this.sunEl = Math.asin(clamp(dot(up, sun), -1, 1)) / D, lat = this.lat = Math.asin(clamp(up[2], -1, 1)) / D
    const oval = lat > 0 ? OVAL_N : OVAL_S, day = this.day = smooth(-14, 8, Math.asin(clamp(dot(along(up, 0, 0).p, sun), -1, 1)) / D + 6)
    let target = 0; const sh = this.which === 'shadow' ? shadowsNow(date).find((x) => x.moon === this.shadow?.moon)?.point : null
    if (sh) target = clamp(headingOf(norm(sub(toBody(M, sh), P)), fw, up), -60, 60); else if (Math.abs(lat) > 28 && day < 0.9) target = clamp(headingOf(norm(sub(oval, P)), fw, up), -100, 100) * smooth(28, 42, Math.abs(lat)) * (1 - day)
    const L = s.look; if (!L.held) L.basePitch = -DIP - Math.atan(0.36 * Math.tan(L.baseFov * D / 2)) / D - (sh ? 3 : 0)
    L.update(dt, target, s.finger); if (!dt || this.snap) { L.auto = target; this.snap = false }
    const ax = L.axes(fw, up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    u.uP.value.set(...P); u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.H; u.uSun.value.set(...sun); u.uSunR.value = 695700 / (S.au * 149597870.7); u.uShift.value = this.shift; u.uTime.value = this.t
    this.moons = moonPositionsEqj(date).map((m, i) => { const v = mul(toBody(M, m), JUP_R_KM / RE); u.uMoon.value[i].set(...v, MOONS[i].radiusKm / RE); return v })
    const dark = eclipsedNow(date); MOONS.forEach((m, i) => { const k = dark.some((e) => e.moon === m.id) ? 0.02 : 1; u.uMoonC.value[i].set(...m.color.map((v) => v ** 1.6 * k)) }) // a moon in Jupiter's shadow goes dark
    // exposure follows the ground ahead
    const seen = norm(add(mul(up, Math.cos(12 * D)), mul(norm(sub(ax.f, mul(up, dot(ax.f, up)))), Math.sin(12 * D)))), se = Math.asin(clamp(dot(seen, sun), -1, 1)) / D, dl = smooth(-5, 5, se)
    const e = dl * clamp(0.62 / Math.max(0.16, Math.sin(Math.max(se, 0) * D) ** 0.8), 0.72, 2.4) + (1 - dl) * (2.4 + 5 * smooth(-4, -16, se)); this.exp = this.exp === undefined ? e : this.exp + (e - this.exp) * (1 - Math.exp(-dt / 2.5)); s.exposure = this.exp; this.night = 1 - dl
    u.uAur.value = 9
    this.view0 = { r: ax.r, u: ax.u, f: ax.f, p: P, tan }; this.up = up; this.fw = fw
  }
  _lightning(dt) {
    this.nextBolt -= dt
    if (this.nextBolt < 0) {
      this.nextBolt = 0.4 + this.rand() * 2.4
      for (let i = 0; i < 14; i++) { // Juno found most lightning towards the poles; it must be night there
        const h = norm(sub(this.view0.f, mul(this.up, dot(this.view0.f, this.up)))), rt = cross(h, this.up), a = (this.rand() - 0.5) * 60 * D, q = (4 + this.rand() * 17) * D, dir = add(mul(h, Math.cos(a)), mul(rt, Math.sin(a))), p = norm(add(mul(this.up, Math.cos(q)), mul(dir, Math.sin(q)))), la = Math.abs(Math.asin(p[2])) / D
        if (dot(p, this.sun) > -0.06 || this.rand() > 0.12 + 0.88 * smooth(18, 45, la)) continue
        const b = this.bolts.reduce((x, y) => (x.t - x.len > y.t - y.len ? x : y)); if (b.t < b.len) break
        Object.assign(b, { p, t: 0, len: 0.4 + this.rand() * 0.6, peak: 0.10 + 0.32 * this.rand() ** 2, beats: Array.from({ length: 1 + Math.floor(this.rand() * 4) }, () => [this.rand() * 0.5, 0.4 + this.rand() * 0.6]) }); break
      }
    }
    this.bolts.forEach((b, i) => { b.t += dt; let k = 0; if (b.p && b.t < b.len) for (const [t, a] of b.beats) if (b.t > t) k += a * Math.exp(-(b.t - t) * 12); const v = this.u.uBolt.value[i]; if (b.p) v.set(...b.p, k * b.peak); else v.w = 0 })
  }
  frame(dt) {
    const s = this.stage, u = this.u; this._state(dt); this._tiles(dt); this._lightning(dt); u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr)
    const m = this.stars.mat.uniforms, M = this.M; m.uSky.value.set(...M[0], ...M[1], ...M[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 0.03 + 0.35 * this.night
    s.renderer.setRenderTarget(s.hdr); s.renderer.render(this.stars.scene, s.qCam)
    s.blend(this.view0); s.glowK = 0.05; s.contrast = 1.18; s.sat = 1.06; s.vig = 0.35
  }
  readout() {
    if (!this.pos) return null
    const g = ll(-20.5, grsLonE(this.clock.now().getTime())), near = Math.acos(clamp(dot(g, this.up), -1, 1)) / D < 22, la = Math.round(Math.abs(this.lat)), ns = this.lat >= 0 ? 'north' : 'south', sh = this.which === 'shadow' && this.shadow
    const a = Math.abs(this.lat), belt = a < 7 ? 'the bright equatorial zone' : a < 19 ? `the ${ns} equatorial belt` : a < 28 ? `the ${ns} tropical zone` : a < 50 ? `the ${ns} temperate belts` : `the ${ns} polar storms`
    return { title: sh ? `${sh.name}’s shadow` : near ? 'Near the Great Red Spot' : `Over ${belt}`, light: this.sunEl > 4 ? 'Daylight' : this.sunEl > -8 ? 'Sunset and sunrise line' : 'Night side', date: this.clock.now(), line: `14,000 km up, 38 km/s, ${la}° ${ns}`,
      realNote: sh && !sh.active ? 'Real speed, at the next real shadow.' : 'Real speed. The Sun, spin and moons as they are right now.', fastNote: sh && !sh.active ? 'Time is sped up 10 times, at the next real shadow.' : 'Time is sped up 10 times, starting from now.' }
  }
  dispose() { this.ac.abort(); this.stage.dispose() }
}
