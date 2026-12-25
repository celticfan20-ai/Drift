// Earthrise from 100 km over the Moon: real ground, real Sun, real Earth. The orbit itself is ours, close to Apollo's: near the equator, one turn in 118 minutes.
import * as THREE from 'three'
import * as A from 'astronomy-engine'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture, fetchBitmap, TileWindow } from '../engine/textures.js'
import { noiseTexture } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { MOON } from './moonShader.js'
import { moonSky, lonLat, MOON_R, MOON_GM } from '../../../lib/astro/moonframe.js'
import { tapFacts, sunCard, hitBall, apart } from './tapFacts.js'
import { norm, cross, dot, sub, mul, add, clamp, headingOf } from '../engine/look.js'

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), wrap = (x) => ((x + 180) % 360 + 360) % 360 - 180
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const ALT = 100, ORBIT = MOON_R + ALT, RATE = Math.sqrt(MOON_GM / ORBIT ** 3) / D // degrees a second
export const DIP = Math.acos(MOON_R / ORBIT) / D
const TILT = 3 // degrees between the orbit and the equator
/** Which way round to fly: 1 east, -1 west (as Apollo did), so that Earth comes up over the better lit edge of the Moon. */
export function pickWay(sky) { const [le] = lonLat(sky.earth), el = (s) => { const l = (le - s * (90 + DIP)) * D; return dot([Math.cos(l), Math.sin(l), 0], sky.sun) }; return el(-1) >= el(1) - 0.02 ? -1 : 1 }
/** Place over the Moon t seconds after Earth's centre crosses the horizon. */
export function orbitAt(t, way, lonEarth) {
  const u = RATE * t - 90 - DIP, a = u * D, i = TILT * D, x = Math.cos(a), y = Math.sin(a) // u: degrees past the point under Earth
  const c = Math.cos(lonEarth * D), s = Math.sin(lonEarth * D), p = [x, way * y * Math.cos(i), y * Math.sin(i)], v = [-y, way * x * Math.cos(i), x * Math.sin(i)], R = ([a1, b1, z1]) => [a1 * c - b1 * s, a1 * s + b1 * c, z1]
  return { up: R(p), fwd: R(v) }
}
const PLACES = [[20.4, 129.1, 6, 'Tsiolkovsky crater', -1], [1.7, 87, 8, 'Mare Smythii'], [17, 59, 9, 'Mare Crisium'], [8.9, 60.9, 4, 'Langrenus crater', -1], [7.8, 51.3, 13, 'Mare Fecunditatis', -1], [8.5, 31.4, 12, 'Mare Tranquillitatis'], [9.6, -20.1, 4, 'Copernicus crater'], [8.1, -38, 3, 'Kepler crater'], [3.3, -5, 8, 'Sinus Medii'], [10, -57, 18, 'Oceanus Procellarum'], [19.9, -94.7, 11, 'Mare Orientale', -1], [5, -68.6, 5, 'Grimaldi crater', -1], [5, -129, 9, 'Hertzsprung crater'], [4.5, -157, 10, 'Korolev crater', -1], [9.3, 147, 5, 'Mendeleev crater'], [16.4, 87.5, 0, ''], [13.3, 86, 7, 'Mare Marginis'], [11.9, 104.6, 6, 'Pasteur crater', -1]]
export function moonPlace(lon, lat) { let best = null; for (const [la, lo, r, name, sg = 1] of PLACES) { const d = Math.hypot(wrap(lon - lo) * Math.cos(lat * D), lat - la * sg); if (d < r + 3 && (!best || d / (r + 3) < best.d)) best = { d: d / (r + 3), name } } return best?.name || (Math.abs(lon) > 90 ? 'the far side highlands' : 'the near side') }

export default class MoonScene {
  constructor(host, { clock, params }) {
    this.clock = clock; this.ac = new AbortController(); this.t0 = null; this.lead = Number(params?.get('lead') ?? -70)
    this.stage = new Stage(host, { look: { pitch: -24, fov: 46, minPitch: -88, maxPitch: 60, sway: { yaw: 2.2, pitch: 0.6, yawT: 97, pitchT: 71 } } }); tapFacts(this, (d, pad) => this._what(d, pad))
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, signal = this.ac.signal, m = this.clock.now().getUTCMonth(), season = m >= 4 && m <= 9 ? 'jul' : 'dec'
    const [day, cloud, low] = await Promise.all([loadTexture(r, `/watch/earth/${season}-base.webp`, { signal }), loadTexture(r, '/watch/earth/clouds.webp', { signal, gray: true }), fetchBitmap('/watch/moon/low.webp', signal)])
    if (s.dead) { low.close(); return }
    const lowT = this._low(low); this.noise = s.own(noiseTexture(512)); this.noise.anisotropy = 8
    this.hi = s.own(new TileWindow(r, { url: '/watch/moon/high', gray: true, size: 720, minRow: 5, maxRow: 10, aniso: 1 })); this.col = s.own(new TileWindow(r, { url: '/watch/moon/color', size: 512, minRow: 5, maxRow: 10 })); s.own(day, cloud, lowT)
    const u = this.u = Object.fromEntries(Object.entries({ uP: V([0, 0, 0]), uR: V([0, 0, 0]), uU: V([0, 0, 0]), uF: V([0, 0, 0]), uSun: V([0, 0, 0]), uEarth: V([0, 0, 0]), uTan: new THREE.Vector2(), uJit: s.jitter, uSeed: 0, uPx: 0.001, uAng: 0.0166, uShine: 0, uSunR: 0.00465, uWin: new THREE.Vector4(), uToEarth: new THREE.Matrix3(), uHi: this.hi.tex, uCol: this.col.tex, uLow: lowT, uReadyH: this.hi.ready, uReadyC: this.col.ready, uDay: day, uCloud: cloud, uNoise: this.noise }).map(([k, value]) => [k, { value }]))
    this.mat = s.own(quadMaterial(MOON, u))
    this.stars = s.own(makeStars({ uniforms: { uP: u.uP, uEarth: u.uEarth, uAng: u.uAng }, decl: 'uniform vec3 uP,uEarth; uniform float uAng;', seen: 'if(length(d-uEarth)<uAng*1.02) return 0.; float b=dot(uP,d); return b<0.&&dot(uP,uP)-b*b<1744.*1744. ? 0. : 1.;' }))
    this.restart(); this._state(0); await this._ground(6000); if (s.dead) return
    s.tri.material = this.mat; await r.compileAsync(s.qScene, s.qCam).catch(() => {})
    if (s.dead) return
    onStep?.(); this.ready = true; s.start((dt, t) => this.frame(dt, t))
  }
  // broad heights in km, split in two so that half-precision numbers lose nothing
  _low(b) {
    const c = document.createElement('canvas'), W = c.width = b.width, H = c.height = b.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close(); const d = x.getImageData(0, 0, W, H).data, f = new Uint16Array(W * H * 2)
    for (let i = 0; i < W * H; i++) { const km = ((d[i * 4] * 256 + d[i * 4 + 1]) / 3 - 10000) / 1000, a = Math.round(km * 4) / 4; f[i * 2] = THREE.DataUtils.toHalfFloat(a); f[i * 2 + 1] = THREE.DataUtils.toHalfFloat(km - a) }
    c.width = c.height = 0; const t = new THREE.DataTexture(f, W, H, THREE.RGFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t
  }
  async _ground(ms) { const t0 = performance.now(); while (!this.stage.dead && !(this.hi.complete && this.col.complete) && performance.now() - t0 < ms) { this._tiles(0.2); await new Promise((f) => setTimeout(f, 30)) } }
  _tiles(dt) { const [lon, lat] = this.at; this.hi.update(lon, lat, dt); this.col.update(lon, lat, dt); const w = this.hi.window; this.u.uWin.value.set(((w.x0 % 32) + 32) % 32, w.y0, 0, 0) }
  /** Begin again just before Earth comes up. */
  restart() { this.t0 = this.clock.now().getTime() - this.lead * 1000; const sky = moonSky(new Date(this.t0)); this.way = pickWay(sky); this.fresh = true }
  async again() { this.restart(); this._state(0); this.stage.fresh = true; this.stage.look.recenter(); await this._ground(6000) }
  async jump() { return this.again() }
  _state(dt) {
    const s = this.stage, u = this.u, date = this.clock.now(), sky = this.sky = moonSky(date), [le] = lonLat(sky.earth), T = (date.getTime() - this.t0) / 1000, { up, fwd } = orbitAt(T, this.way, le)
    const P = mul(up, ORBIT), eVec = norm(sub(mul(sky.earth, sky.km), P)), ex = this.alt = Math.asin(clamp(dot(eVec, up), -1, 1)) / D + DIP // height over the horizon
    this.at = lonLat(up); this.T = T; const sunEl = this.sunEl = Math.asin(dot(up, sky.sun)) / D
    const L = s.look, near = smooth(-12, -2, ex) * (1 - smooth(7, 22, ex)), fov = 50 - 22 * near
    if (!L.held) { const k = dt ? 1 - Math.exp(-dt / 4) : 1; L.baseFov += (fov - L.baseFov) * k; const at = -DIP - Math.atan(0.24 * Math.tan(L.baseFov * D / 2)) / D + near * clamp(ex, 0, 10) * 0.45; L.basePitch += (at - L.basePitch) * k }
    const target = ex > -14 && ex < 40 ? clamp(headingOf(eVec, fwd, up), -30, 30) : 0
    L.update(dt, target, s.finger); if (!dt) L.auto = target
    const ax = L.axes(fwd, up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    u.uP.value.set(...P); u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.OH; u.uSun.value.set(...sky.sun); u.uSunR.value = sky.sunR; u.uEarth.value.set(...eVec); u.uAng.value = Math.asin(6371 / sky.km)
    u.uShine.value = 0.055 * sky.lit ** 1.3
    // Earth turned the way it is at this moment: Moon frame -> J2000 -> Earth-fixed
    const g = A.SiderealTime(date) * 15 * D, c = Math.cos(g), sn = Math.sin(g), Q = A.Rotation_EQJ_EQD(date).rot, M = sky.M // Q[i][j]: column form
    const J = (r) => [0, 1, 2].map((j) => M[j][0] * r[0] + M[j][1] * r[1] + M[j][2] * r[2]), eq = [0, 1, 2].map((k) => [Q[0][k], Q[1][k], Q[2][k]]), rows = [add(mul(eq[0], c), mul(eq[1], sn)), add(mul(eq[1], c), mul(eq[0], -sn)), eq[2]].map(J)
    u.uToEarth.value.set(...rows[0], ...rows[1], ...rows[2])
    // the ground ahead sets the exposure
    const ahead = norm(add(mul(up, Math.cos(9 * D)), mul(fwd, Math.sin(9 * D)))), m = dot(ahead, sky.sun), se = Math.asin(clamp(m, -1, 1)) / D, day = smooth(-3, 4, se)
    const ph = Math.acos(clamp(-dot(ax.f, sky.sun), -1, 1)), lum = Math.max(m, 0) / (Math.max(m, 0) + 0.3) * 1.55 * Math.exp(-ph * 0.62) + Math.max(m, 0) * 0.22 // as the shader lights level ground
    const e = clamp(0.29 / Math.max(lum, 0.04), 0.3, 2.7) * day + (1 - day) * (dot(eVec, sky.sun) > 0.97 ? 2.7 : 9)
    this.exp = this.exp === undefined || !dt ? e : this.exp + (e - this.exp) * (1 - Math.exp(-dt / 2.5)); s.exposure = this.exp; this.night = 1 - day
    this.view = { r: ax.r, u: ax.u, f: ax.f, p: P, tan }
  }
  _what(d, pad) {
    const u = this.u, P = u.uP.value.toArray(), t = hitBall(P, d, MOON_R)
    if (t === null) {
      if (apart(d, u.uEarth.value.toArray()) < u.uAng.value / D + pad * 0.5) return { name: 'Earth', fact: `About 3.7 times as wide as the Moon looks from home. Right now ${Math.round(this.sky.lit * 100)}% of the side facing you is in daylight. Seen from one spot on the Moon, it hardly moves in the sky.` }
      return apart(d, this.sky.sun) < pad ? sunCard('moon') : null
    }
    const h = norm(add(P, mul(d, t))), [lon, lat] = lonLat(h), name = moonPlace(lon, lat)
    if (dot(h, this.sky.sun) < -0.02) return { name: 'The night side', fact: `Two weeks of darkness, down to about -280 °F. ${Math.abs(lon) < 90 ? 'What you can see is lit by Earthshine: sunlight that bounced off our own clouds and seas.' : 'No Earthshine reaches the far side, so only the stars light it.'}` }
    if (/^Mare|^Ocean|^Sinus/.test(name)) return { name, fact: 'A plain of dark lava that filled a giant impact basin, most of it more than 3 billion years ago. Early astronomers took these for seas, and the name stayed.' }
    if (/crater/.test(name)) return { name, fact: 'Dug out in minutes by a rock from space. With no wind or rain to wear it down, a crater here can last billions of years.' }
    return { name: name[0].toUpperCase() + name.slice(1), fact: 'The bright highlands are the Moon’s first crust, about 4.4 billion years old, crowded with craters on top of craters.' }
  }
  frame(dt) {
    const s = this.stage, u = this.u; this._state(dt); this._tiles(dt); u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr)
    const m = this.stars.mat.uniforms, M = this.sky.M; m.uSky.value.set(...M[0], ...M[1], ...M[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 0.02 + 1.1 * this.night
    s.renderer.setRenderTarget(s.hdr); s.renderer.render(this.stars.scene, s.qCam)
    s.blend(this.view); s.glowK = 0.035; s.contrast = 1.24; s.sat = 1.05; s.vig = 0.3
  }
  readout() {
    if (!this.sky) return null
    const pct = this.sky.lit * 100, a = this.alt, light = a < -1 ? 'Earth is below the horizon' : a < 1.2 ? 'Earthrise' : a < 160 ? 'Earth is up' : 'Earthset', old = this.clock.epoch === 'apollo8'
    const p = pct < 1 ? 'less than 1%' : `${Math.round(pct)}%`
    return { title: `Over ${moonPlace(this.at[0], this.at[1])}`, light, sun: { el: this.sunEl }, date: this.clock.now(), line: `100 km up, 1.6 km/s. Earth is ${p} lit, ${Math.round(this.sky.km / 1000).toLocaleString('en-US')},000 km away`,
      realNote: old ? 'Real speed, on 24 December 1968, the day of the famous photograph.' : 'Real speed. Earth, Sun and Moon as they are right now.', fastNote: old ? 'Time is sped up 5 times, on 24 December 1968, the day of the famous photograph.' : 'Time is sped up 5 times, starting from how Earth, Sun and Moon stand now.' }
  }
  dispose() { this.ac.abort(); this.stage.dispose() }
}
