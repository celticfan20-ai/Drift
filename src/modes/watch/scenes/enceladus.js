// The jets of Enceladus, lit from behind. How it is turned, the Sun, Saturn's size, light and rings are worked out for the moment; the jets stand on the real cracks but their shapes are ours.
import * as THREE from 'three'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { noiseTexture, rng } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { ENCELADUS, RELIEF, JET_V, JET_F } from './enceladusShader.js'
import { sky, nextBacklit, R_KM } from '../../../lib/astro/enceladus.js'
import { tapFacts, sunCard, hitBall, apart, rayGap } from './tapFacts.js'
import { norm, dot, add, mul, clamp } from '../engine/look.js'

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
// The four big cracks, traced on Cassini's map: x and y on a polar picture (tan of half the angle from the south pole; x toward Saturn's side, y to 90 east)
const PX = [[[300, 520], [420, 505], [520, 475], [600, 430], [660, 380], [700, 335], [760, 325]], [[400, 760], [450, 700], [520, 640], [600, 580], [660, 525], [720, 450], [770, 395], [830, 375]], [[400, 820], [480, 790], [570, 755], [630, 700], [700, 665], [760, 620], [820, 580], [880, 590]], [[570, 960], [640, 900], [700, 820], [740, 760], [790, 710], [860, 680]]]
export const CRACKS = PX.map((l) => l.map(([x, y]) => [-(x - 600) / 600 * 0.5 * 0.649408, -(y - 600) / 600 * 0.5 * 0.649408]))
const onBall = ([x, y]) => { const r = x * x + y * y; return [2 * x / (1 + r), 2 * y / (1 + r), -(1 - r) / (1 + r)] }
/** The jets: where each stands and which way it blows. The same every time. */
export function jets(count = 74) {
  const rnd = rng(1105), out = []
  for (let i = 0; i < count; i++) {
    const c = CRACKS[i % 4], broad = i % 9 === 4, f = (0.06 + 0.88 * rnd()) * (c.length - 1), k = Math.floor(f), g = f - k, p = [0, 1].map((n) => c[k][n] + (c[k + 1][n] - c[k][n]) * g), base = onBall(p)
    const lean = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], dir = norm(add(base, mul(lean, broad ? 0.12 : 0.42))), big = rnd() ** 2.2
    out.push({ base: mul(base, 0.9992), dir, j: broad ? [0.17 + 0.1 * rnd(), 0.022, 0.30, rnd()] : [0.05 + 0.19 * big, 0.0015 + 0.0014 * rnd(), 0.040 + 0.06 * rnd(), rnd()] })
  }
  return out
}

export default class EnceladusScene {
  constructor(host, { clock, params }) {
    this.clock = clock; this.ac = new AbortController(); this.which = params?.get('view') || 'saturn'; this.t = 0; this.flow = 40 // the spray runs on its own clock, the same in Real and Relaxed
    this.stage = new Stage(host, { look: { pitch: -28, fov: 62, minPitch: -88, maxPitch: 60, sway: { yaw: 3.5, pitch: 1.1, yawT: 127, pitchT: 83 } } }); tapFacts(this, (d, pad) => this._what(d, pad))
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, o = { signal: this.ac.signal }
    const [south, tint, band, tau, ring] = await Promise.all([loadTexture(r, '/watch/enceladus/south.webp', { ...o, gray: true }), loadTexture(r, '/watch/enceladus/tint.webp', o), loadTexture(r, '/watch/saturn/bands.webp', o), loadTexture(r, '/watch/saturn/tau.webp', { ...o, gray: true }), loadTexture(r, '/watch/saturn/rings.webp', o)])
    if (s.dead) return
    this.noise = s.own(noiseTexture(512)); s.own(south, tint, band, tau, ring)
    const cam = Object.fromEntries(['uP', 'uR', 'uU', 'uF', 'uSun'].map((k) => [k, { value: V([0, 0, 0]) }])), u = this.u = { ...cam, uTan: { value: new THREE.Vector2() }, uJit: { value: s.jitter }, uSeed: { value: 0 }, uPx: { value: 0.001 }, uLit: { value: 1 }, uSunR: { value: 0.0005 }, uGlow: { value: 1 }, uFlow: { value: 0 }, uCount: { value: 0 }, uRes: { value: new THREE.Vector2() }, uSouth: { value: south }, uTint: { value: tint }, uNoise: { value: this.noise }, uBand: { value: band }, uTau: { value: tau }, uRing: { value: ring }, uHgt: { value: this._relief(r, south, tint) } }
    this.mat = s.own(quadMaterial(ENCELADUS, u))
    const J = this.jetList = jets(), g = s.own(new THREE.InstancedBufferGeometry()), n = 9, pos = [], idx = []
    for (let i = 0; i <= n; i++) { const y = (i / n) ** 1.6; pos.push(-1, y, 0, 1, y, 0); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = J.length
    for (const [k, f, z] of [['aBase', 'base', 3], ['aDir', 'dir', 3], ['aJ', 'j', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(J.flatMap((x) => x[f])), z))
    this.jetMat = s.own(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: JET_V, fragmentShader: JET_F, uniforms: u, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    const m = new THREE.Mesh(g, this.jetMat); m.frustumCulled = false; this.jetScene = new THREE.Scene(); this.jetScene.add(m)
    this.stars = s.own(makeStars({ uniforms: { uP: u.uP }, decl: 'uniform vec3 uP;', seen: 'float b=dot(uP,d), c=dot(uP,uP)-1.004; vec3 q=vec3(-3.9497,0.,0.), e=normalize(d*vec3(1.,1.,1.1086)); float k=dot(q,e); return (b<0.&&b*b>c)||(k<0.&&dot(q,q)-k*k<1.)?0.:1.;' }))
    this.view(this.which); this._state(0); s.tri.material = this.mat; await Promise.all([r.compileAsync(s.qScene, s.qCam), r.compileAsync(this.jetScene, s.qCam)]).catch(() => {}); if (s.dead) return
    onStep?.(); this.ready = true; s.start((dt, t) => this.frame(dt, t))
  }
  /** The height of the ground, drawn once: later each step along a ray needs one look instead of three. */
  _relief(r, south, tint) {
    const N = Math.min(3072, r.capabilities.maxTextureSize), t = this.stage.own(new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }))
    const m = quadMaterial(RELIEF, { uSouth: { value: south }, uTint: { value: tint }, uNoise: { value: this.noise } }); this.stage.pass(m, t); r.setRenderTarget(null); m.dispose()
    return t.texture
  }
  view(id) {
    this.which = id; this.clock.setEpoch('now'); this.next = null
    if (id === 'saturn') { this.next = nextBacklit(this.clock.now()); if (!this.next.active) this.clock.setEpoch('backlit', this.next.at.toISOString()) }
    this.stage.fresh = true; this.stage.look.recenter(); this.snap = true; if (this.u) this._state(0)
  }
  jump() { this.view(this.which) }
  _state(dt) {
    const s = this.stage, u = this.u, date = this.clock.now(), K = this.K = sky(date), L = s.look, rate = this.clock.rate; this.t += dt * rate; this.flow += dt
    // The camera hangs on the night side and looks across the pole at the Sun, or between the Sun and Saturn while they are close together
    const l = K.lon, A = (l * (0.42 + 0.58 * smooth(38, 75, Math.abs(l))) + 13 * Math.sin(this.t / 2300)) * D, co = (26 + 3.5 * Math.sin(this.t / 3100 + 0.6)) * D, alt = this.alt = 74 + 16 * Math.sin(this.t / 2700)
    const g = [Math.cos(A), Math.sin(A), 0], down = [0, 0, -1], up = add(mul(down, Math.cos(co)), mul(g, -Math.sin(co))), fw = add(mul(g, Math.cos(co)), mul(down, Math.sin(co))), rho = 1 + alt / R_KM, P = mul(up, rho)
    if (!L.held) L.basePitch = -Math.acos(1 / rho) / D + Math.atan(0.40 * Math.tan(L.baseFov * D / 2)) / D
    L.update(dt, 0, s.finger); if (this.snap) { L.auto = 0; this.snap = false }
    const ax = L.axes(fw, up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    u.uP.value.set(...P); u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.OH; u.uSun.value.set(...K.sun); u.uSunR.value = K.sunR; u.uLit.value = K.lit; u.uFlow.value = this.flow; u.uRes.value.set(s.W, s.H)
    s.exposure = 2; u.uGlow.value = 1; this.view0 = { r: ax.r, u: ax.u, f: ax.f, p: P, tan }; this.sep = Math.acos(clamp(K.sun[0], -1, 1)) / D
  }
  _what(d, pad) {
    const P = this.view0.p, t = hitBall(P, d, 1), h = t !== null && norm(add(P, mul(d, t)))
    const jet = () => { const k = this.jetList.reduce((m, j) => Math.min(m, rayGap(P, d, j.base, j.dir, 0.16)), 9); return k < 0.012 }
    if (h) {
      let near = 9; for (const c of CRACKS) for (let i = 1; i < c.length; i++) for (const g of [0, 0.25, 0.5, 0.75, 1]) near = Math.min(near, Math.hypot(...onBall([0, 1].map((n) => c[i - 1][n] + (c[i][n] - c[i - 1][n]) * g)).map((v, n) => v - h[n])))
      return near < 0.05 ? { name: 'A tiger stripe', fact: 'One of four long cracks at the south pole, each about 80 miles long and over a mile wide. They are far warmer than the ice around them, and the jets rise from along them.' } : { name: 'Fresh ice', fact: 'Spray from the jets falls back as fine snow, which keeps Enceladus the whitest, most reflective world we know. All of it is only about 310 miles wide.' }
    }
    if (jet()) return { name: 'The jets', fact: 'Water from a salty ocean under the ice, frozen into grains as it bursts into space. Cassini flew through it in 2015 and found hydrogen, a possible food for microbes. Escaped grains make Saturn’s E ring.' }
    if (apart(d, this.K.sun) < pad * 0.7 && this.K.lit > 0.02) return sunCard('saturn')
    if (hitBall([-3.9497, 0, 0], d, 1, 1.1086) !== null) return { name: 'Saturn', fact: 'About 55 times wider than our Moon looks from Earth, and fixed in this sky: Enceladus always keeps the same face toward it.' }
    return Math.abs(d[2]) < 0.012 && d[0] > 0.8 ? { name: 'The rings', fact: 'Edge on, a hairline. Enceladus circles in the same flat sheet as the rings, and they are only about 30 feet thick.' } : null
  }
  frame(dt) {
    const s = this.stage, u = this.u, r = s.renderer; this._state(dt); u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr); r.setRenderTarget(s.hdr); r.render(this.jetScene, s.qCam)
    const m = this.stars.mat.uniforms, M = this.K.M; m.uSky.value.set(...M[0], ...M[1], ...M[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 0.22
    r.render(this.stars.scene, s.qCam); s.blend(this.view0); s.glowK = 0.07; s.contrast = 1.12; s.sat = 1.05; s.vig = 0.4
  }
  readout() {
    if (!this.K) return null
    const later = this.next && !this.next.active, e = -this.K.lat
    return { title: this.K.lit < 0.02 ? 'In Saturn’s shadow' : this.sep < 48 ? 'The jets, with Saturn behind' : 'The jets of Enceladus', sun: this.K.lit < 0.02 ? { el: -20 } : { el: e, rising: (this.climbs ??= sky(new Date(this.clock.now().getTime() + 30 * 864e5)).lat < this.K.lat) }, light: this.K.lit < 0.02 ? 'The Sun is behind Saturn' : `Sun ${Math.abs(Math.round(e))}° ${e > 0 ? 'up' : 'below'} at the south pole`, date: this.clock.now(), line: `${Math.round(this.alt)} km over the ice, near the south pole`,
      realNote: later ? 'Real speed, at the next time the Sun stands beside Saturn.' : 'Real speed. The Sun and Saturn as they are right now.', fastNote: later ? 'Time is sped up 10 times, at the next time the Sun stands beside Saturn.' : 'Time is sped up 10 times, starting from now.' }
  }
  dispose() { this.ac.abort(); this.stage.dispose() }
}
