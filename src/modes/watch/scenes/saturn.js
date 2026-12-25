// The Saturn ring ride: a slow fall from high over the sunlit rings, down between the blocks of ice, and out on the dark side.
import * as THREE from 'three'
import * as A from 'astronomy-engine'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { noiseTexture } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { SATURN } from './saturnShader.js'
import { tapFacts, sunCard, hitBall, apart } from './tapFacts.js'
import { norm, cross, dot, sub, mul, clamp } from '../engine/look.js'

const D = Math.PI / 180, TAU = Math.PI * 2, V = (a) => new THREE.Vector3(...a)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const GM = 37931207.7 // km3/s2, Saturn
const RA = 125300, RC = 89400, HMAX = 15000, H0 = 0.0036, PERIOD = 520
/** Saturn's rings as the Sun sees them: basis with z on the sunlit side, x toward the Sun along the rings. Pure. */
export function ringFrame(date) {
  const n = A.RotationAxis('Saturn', date).north, h = A.HelioVector('Saturn', date), sun = norm([-h.x, -h.y, -h.z]); let z = norm([n.x, n.y, n.z]); const north = dot(sun, z), flip = north < 0 ? -1 : 1
  z = mul(z, flip); const x = norm(sub(sun, mul(z, dot(sun, z))))
  return { x, y: cross(z, x), z, flip, sunLat: Math.asin(north) / D, sunAu: Math.hypot(h.x, h.y, h.z) }
}
/** The path (0..1 is once round): distance from Saturn and height over the rings in km. It crosses the A ring at 0 and the C ring at 0.5. */
export function ride(p) {
  const x = Math.sin(p * TAU), u = Math.asinh(HMAX / H0) * Math.sign(x) * Math.abs(x) ** 1.5, h = H0 * Math.sinh(u), k = Math.abs(h) / HMAX, half = (RA - RC) / 2
  return { h, r: Math.cos(p * TAU) >= 0 ? RA - half * k : RC + half * k }
}
export const ringSpeed = (r) => Math.sqrt(GM / r)
const PARTS = [[74500, 'Inside the rings'], [91975, 'the C ring'], [117570, 'the B ring'], [122170, 'the Cassini Division'], [133423, 'the A ring'], [133745, 'the Encke Gap'], [136780, 'the A ring'], [1e9, 'the outer edge']]
export const partOf = (r) => PARTS.find(([e]) => r < e)[1]

const RING_FACTS = { 'the C ring': 'Thin and dim. You can see straight through it.', 'the B ring': 'The brightest and heaviest of the rings, packed so close in places that hardly any sunlight gets through.', 'the Cassini Division': 'It looks empty from Earth, but it is a 3,000-mile-wide band of thinner ice. The pull of the moon Mimas helps keep its inner edge sharp.', 'the A ring': 'The outermost bright ring. Tiny moons inside it leave wakes shaped like propellers.', 'the Encke Gap': 'About 200 miles wide, swept clear by a small moon called Pan that circles inside it.' }
export default class SaturnScene {
  constructor(host, { clock, params }) {
    this.clock = clock; this.ac = new AbortController()
    this.stage = new Stage(host, { look: { pitch: -14, fov: 62, minPitch: -88, maxPitch: 88, sway: { yaw: 5, pitch: 1.2, yawT: 127, pitchT: 83 } } })
    tapFacts(this, (d, pad) => this._what(d, pad)); this.p = Number(params?.get('ride') ?? 0.23); this.az = Number(params?.get('az') ?? 64); this.t = 0
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, signal = this.ac.signal, o = { signal, wrapX: false, aniso: 1 }
    const [ring, tau, band] = await Promise.all([loadTexture(r, '/watch/saturn/rings.webp', o), loadTexture(r, '/watch/saturn/tau.webp', { ...o, gray: true }), loadTexture(r, '/watch/saturn/bands.webp', o)])
    if (s.dead) return
    this.noise = s.own(noiseTexture(512)); this.noise.anisotropy = 8; s.own(ring, tau, band)
    const u = this.u = Object.fromEntries(Object.entries({ uR: V([0, 0, 0]), uU: V([0, 0, 0]), uF: V([0, 0, 0]), uSun: V([0, 0, 0]), uTan: new THREE.Vector2(), uJit: s.jitter, uRc: 1, uH: 1, uSeed: 0, uTime: 0, uFlip: 1, uIce: 800, uRing: ring, uTau: tau, uBand: band, uNoise: this.noise, uOff: Array.from({ length: 8 }, () => new THREE.Vector4()), uCellF: V([0, 0, 0]), uCellI: new THREE.Vector2() }).map(([k, value]) => [k, { value }]))
    this.mat = s.own(quadMaterial(SATURN, u))
    this.stars = s.own(makeStars({ uniforms: { uRc: u.uRc, uH: u.uH, uTau: u.uTau }, decl: 'uniform float uRc,uH; uniform sampler2D uTau;', seen: `vec3 p=vec3(uRc,0.,uH)/60268.*vec3(1.,1.,1.1086), e=normalize(d*vec3(1.,1.,1.1086)); float b=dot(p,e); if(b<0.&&dot(p,p)-b*b<1.) return 0.;
      float t=-uH/d.z; if(t>0.){ float r=length(vec2(uRc,0.)+d.xy*t), x=textureLod(uTau,vec2((r-74000.)/67000.,.5),3.).r; if(r>74500.&&r<137000.) return exp(2.*log(max(.004,1.-x))/abs(d.z)); } return 1.;` }))
    this._state(0); s.tri.material = this.mat; await r.compileAsync(s.qScene, s.qCam).catch(() => {})
    if (s.dead) return
    onStep?.(); this.ready = true; s.start((dt, t) => this.frame(dt, t))
  }
  _state(dt) {
    const relaxed = this.clock.rate > 1, L = this.stage.look, u = this.u, s = this.stage
    if (relaxed && !this.pause) this.p = (this.p + dt / PERIOD) % 1
    this.t += dt * (relaxed ? 1 : 0.4)
    const F = this.F = ringFrame(this.clock.now()), { h, r } = ride(this.p); this.h = h; this.r = r
    // where along the ring: chosen so that Saturn's shadow lies ahead over the lit side, swinging slowly
    const az = this.azNow = (this.az - 40 * Math.sin(this.p * TAU)) * D, ca = Math.cos(az), sa = Math.sin(az)
    const X = F.x.map((v, i) => v * ca + F.y[i] * sa), Y = F.y.map((v, i) => v * ca - F.x[i] * sa), Z = F.z
    const sl = Math.abs(F.sunLat) * D, sun = [Math.cos(sl) * ca, -Math.cos(sl) * sa, Math.sin(sl)]
    // lit side: look along the ring with Saturn at one side. Between the blocks and below: turn to where the Sun shines through.
    const q = Math.asinh(h / H0), under = smooth(5, -5, q), among = 1 - smooth(1.6, 4, Math.abs(q))
    let sunYaw = Math.atan2(ca, -sa) / D; if (sunYaw > 0) sunYaw -= 360 // heading 0 = along the orbit, negative = towards Saturn
    const target = (1 - among) * (under * -122 + (1 - under) * -58) + among * (sunYaw + 9)
    const low = 1 - smooth(0, 6, Math.abs(Math.asinh(h / H0)) - 5), hp = Math.atan2(h, 26000) / D
    if (!L.held) L.basePitch = -Math.sign(h) * 13 * (1 - low * 0.6) - hp * 0.35
    L.update(dt, target, s.finger); if (!dt) L.auto = target
    const ax = L.axes([0, 1, 0], [0, 0, 1]), ty = Math.tan(L.fov * D / 2)
    u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f); u.uTan.value.set(ty * s.w / s.h, ty); u.uSun.value.set(...sun)
    u.uRc.value = r; u.uH.value = h; u.uFlip.value = F.flip; u.uTime.value = this.t; u.uIce.value = s.OH
    for (let i = 0, T = 65.536; i < 8; i++, T /= 4) { const [c, n, sx, sy] = i < 3 ? [1, 0, 1, 40] : [i === 4 ? 0.951 : 0.927, i === 4 ? 0.309 : 0.375, 1, i < 5 ? 5 : 1.7], f = (v) => v - Math.floor(v); u.uOff.value[i].set(f(r * c / T / sx + i * 0.37), f(r * -n / T / sy + i * 0.61), 0, 0) }
    const m = r * 1000 / 3.6, c = Math.floor(m), drift = this.t * 0.05 / 3.6, dc = Math.floor(drift); u.uCellI.value.set(c % 2048, dc % 2048); u.uCellF.value.set((m - c) * 3.6, (drift - dc) * 3.6, 0)
    this.view = { r: ax.r, u: ax.u, f: ax.f, p: [r, this.t * 0.00005, h], tan: [ty * s.w / s.h, ty] }
    const mid = 1 - smooth(1.5, 7, Math.abs(Math.asinh(h / H0))), lift = h > 0 ? 0 : smooth(0, 8, Math.asinh(-h / H0)), e = 1.12 + 0.35 * mid + 2.3 * lift; this.exp = this.exp === undefined ? e : this.exp + (e - this.exp) * (1 - Math.exp(-dt / 3)); s.exposure = this.exp
    this.sky = [X, Y, Z]; this.lift = lift
  }
  _what(d, pad) {
    const u = this.u, r = this.r, h = this.h, P = [r, 0, h], ball = hitBall(P, d, 60268, 1.1086), t = d[2] ? -h / d[2] : -1, q = [r + d[0] * t, d[1] * t], R = Math.hypot(...q), sun = u.uSun.value.toArray(), ring = t > 0 && (ball === null || t < ball) && R > 74500 && R < 137000
    if (ring && t < 0.4) return { name: 'Blocks of ice', fact: 'Nearly pure water ice, from grains like snow to pieces the size of a house. They bump together gently, at less than walking pace, and all of them circle Saturn as you do.' }
    if (ring) { const dark = h > 0 && q[0] * sun[0] + q[1] * sun[1] < 0 && Math.hypot(...[...q, 0].map((v, i, a) => v - sun[i] * (a[0] * sun[0] + a[1] * sun[1]))) < 58000; if (dark) return { name: 'Saturn’s shadow', fact: 'The planet blocks the Sun here. Ice crossing this shadow cools by tens of degrees in a few hours, then warms again.' }; const part = partOf(R), name = part[0].toUpperCase() + part.slice(1); return { name, fact: `${RING_FACTS[part] || ''} In most places the rings are only about 30 feet thick.`.trim() } }
    if (ball !== null) return { name: 'Saturn', fact: 'More than nine Earths wide, yet lighter than water for its size. Its clouds are ammonia ice in a yellow haze, and winds near the equator pass 1,000 miles an hour.' }
    return apart(d, sun) < pad ? sunCard('saturn') : null
  }
  frame(dt) {
    const s = this.stage, u = this.u; this._state(dt); u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr)
    const m = this.stars.mat.uniforms; m.uSky.value.set(...this.sky[0], ...this.sky[1], ...this.sky[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 0.05 + 0.16 * this.lift
    s.renderer.setRenderTarget(s.hdr); s.renderer.render(this.stars.scene, s.qCam)
    s.blend(this.view); s.glowK = 0.05; s.contrast = 1.14; s.sat = 1.05; s.vig = 0.3
  }
  readout() {
    if (!this.F) return null
    const a = Math.abs(this.h), hs = a >= 100 ? `${Math.round(a / 100) * 100} km` : a >= 1 ? `${Math.round(a)} km` : `${Math.max(1, Math.round(a * 1000))} m`, side = this.h > 0 ? 'sunlit' : 'dark', part = partOf(this.r)
    const title = a < 0.009 ? `Inside ${part}` : this.h > 0 ? `Over ${part}` : `Behind ${part}`
    return { title, light: a < 0.009 ? 'Among the ice' : this.h > 0 ? 'The sunlit side' : 'The side the Sun shines through', line: `${hs.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} from the rings, ${side} side, moving with them at ${ringSpeed(this.r).toFixed(1)} km/s`,
      realNote: 'Real speed: you keep pace with the ice, so it only drifts and turns.', fastNote: 'Sped up: the path and its pace are made up. No spacecraft could fly this.', sunLat: this.F.sunLat, sun: { el: this.h > 0 ? 22 * Math.tanh(this.h / 300) : 14 * Math.tanh(this.h / 300) } }
  }
  dispose() { this.ac.abort(); this.stage.dispose() }
}
