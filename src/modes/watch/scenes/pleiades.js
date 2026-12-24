// The Pleiades: beside them, from an imagined world inside the cluster, from your own ground, and the flight between.
// One star field (real positions, brightness and colour) serves every view: the camera is simply put somewhere else in it.
// What stands still is drawn once and kept: the cloud is a photograph in three layers, the ground of the imagined world is a photograph of real lava. A frame redraws the sky only if the
// view moved; otherwise it lays the kept picture down and draws the stars on it.
import * as THREE from 'three'
import * as Astronomy from 'astronomy-engine'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { noiseTexture } from '../engine/noise.js'
import { BROAD, SKY, STAR_V, STAR_F, BOX } from './pleiadesShader.js'
import { STARS7, HOST_P, CENTRE, LY, AU_PC, dirOf, eastNorth, magAt, horizonAt, altAzOf, mySky, sunAltAt } from '../../../lib/astro/pleiades.js'
import { HOST } from '../../../lib/astro/pleiades.data.js'
import { getObserverLocation, lastLocation } from '../../../lib/astro/location.js'
import { compass } from '../../../lib/astro/sky.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { sceneFrame } from '../../globe/geo.js'
import { norm, dot, cross, add, sub, mul, len, clamp } from '../engine/look.js'
import { FACTS } from './pleiadesFacts.js'
import { startTilt, skyAxes, getTilt } from '../../../lib/tilt.js'
import { declination } from '../../../lib/astro/declination.js'

const D = Math.PI / 180, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
const SEVEN = ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta', 'Pleione']
const A = dirOf(CENTRE.ra, CENTRE.dec), [E, N] = eastNorth(CENTRE.ra, CENTRE.dec), MID = mul(SEVEN.map((n) => STARS7[n].p).reduce(add), 1 / 7)
const BY_NAME = Object.fromEntries(FACTS.map((f) => [f.name, f]))
const flat = (v, up) => norm(sub(v, mul(up, dot(v, up)))) // v laid level
const turn = (v, k, a) => add(add(mul(v, Math.cos(a)), mul(cross(k, v), Math.sin(a))), mul(k, dot(k, v) * (1 - Math.cos(a))))
export const FLIGHT = 110 // seconds
const STAY = add(add(MID, mul(A, -3.05)), add(mul(E, 0.12), mul(N, -0.1))), STAY_UP = add(mul(N, Math.cos(52 * D)), mul(E, Math.sin(52 * D)))
/** How far from the Stay spot (pc) the flight is after t seconds: gentle at both ends, and never faster than the eye can follow near the cluster. */
export function flightLeft(t) { const f = smooth(0, 1, clamp((t - 5) / (FLIGHT - 5), 0, 1)), whole = len(STAY), near = 1.6; return near * (Math.pow(1 + whole / near, 1 - f) - 1) }
const PLANETS = [['Venus', 0.8], ['Mars', 1.4], ['Jupiter', 0.8], ['Saturn', 1.0], ['Mercury', 0.9]]

export default class PleiadesScene {
  constructor(host, { params }) {
    this.host = host; this.ac = new AbortController(); this.t = 0; this.here = lastLocation(); this.which = ['stay', 'stand', 'sky'].includes(params?.get('view')) ? params.get('view') : 'stay'
    this.stage = new Stage(host, { layered: true, direct: true, look: { pitch: 0, fov: 62, minPitch: -89, maxPitch: 89, sway: { yaw: 0, pitch: 0 } } }); 
    this.stage.onTap = (e) => this._tap(e)
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, o = { signal: this.ac.signal }
    const file = (u) => fetch(u, o).then((x) => { if (!x.ok) throw new Error(`stars ${x.status}`); return x.arrayBuffer() })
    const band = loadTexture(r, '/watch/milkyway-fine.webp', { ...o, aniso: 1 }).catch(() => null) // the biggest file and the faintest light: it fades in when it comes
    const [neb, bin, far] = await Promise.all([loadTexture(r, '/watch/pleiades/m45.webp', { ...o, wrapX: false, aniso: 2 }), file('/watch/pleiades/stars.bin'), file('/watch/pleiades/faint.bin')])
    if (s.dead) return
    s.own(neb); const none = s.own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)), noise = s.own(noiseTexture(512)), v = () => ({ value: new THREE.Vector3() })
    const u = this.u = { ...Object.fromEntries(['uP', 'uR', 'uU', 'uF', 'uX', 'uY', 'uZ', 'uSun', 'uBand', 'uMoon', 'uMoonSun'].map((k) => [k, v()])), uE: { value: new THREE.Vector3(...E) }, uN: { value: new THREE.Vector3(...N) }, uA: { value: new THREE.Vector3(...A) }, uTan: { value: new THREE.Vector2() }, uTime: { value: 0 }, uPx: { value: 0.001 }, uNebK: { value: 1 }, uRelief: { value: 1 }, uMilkyK: { value: 1 }, uGrey: { value: 0 }, uLand: { value: 0 }, uDusk: { value: 0 }, uMoonK: { value: 0 }, uMode: { value: 0 }, uNeb: { value: neb }, uNoise: { value: noise }, uMilky: { value: none }, uMoonMap: { value: none }, uMoonM: { value: new THREE.Matrix3() }, uMid: { value: null }, uLow: { value: null }, uGround: { value: none }, uLava: { value: new THREE.Vector4() } }
    none.needsUpdate = true; this.milkyIn = 0; band.then((t) => { if (!t) return; if (s.dead) { t.dispose(); return } u.uMilky.value = s.own(t); this.milkyIn = 0.001 })
    this._layers(neb); this.mat = s.own(quadMaterial(SKY, u))
    // stars from the file, then five planets, that world's faint companion, and its own sun
    const f = new Float32Array(bin), faint = new Float32Array(far), n0 = f.length / 5, n = n0 + faint.length / 4, slots = PLANETS.length + 2, pos = new Float32Array((n + slots) * 3), att = new Float32Array((n + slots) * 2).fill(99)
    for (let i = 0; i < n0; i++) { pos.set(f.subarray(i * 5, i * 5 + 3), i * 3); att.set(f.subarray(i * 5 + 3, i * 5 + 5), i * 2) }
    // the photo's own faint stars, taken out of it and put back as points. Where they stand on the sky is real; how far is not known, so they are spread through the back of the cluster
    for (let i = n0; i < n; i++) { const [x, y, m, ci] = faint.subarray((i - n0) * 4, (i - n0) * 4 + 4), pc = 134.9 + 2.6 * ((i * 0.61803399) % 1); pos.set(mul(norm(add(A, add(mul(E, x * D), mul(N, y * D)))), pc), i * 3); const e = clamp(Math.min(x - BOX[0], y - BOX[1], BOX[2] - x, BOX[3] - y) / 0.2, 0, 1); att.set([m + 4 * (1 - e) * ((i * 0.7548777) % 1) - 5 * Math.log10(pc / 10), ci], i * 2) } // thinning out toward the edge of the photo, so it leaves no outline
    const [e2, n2] = eastNorth(HOST.ra, HOST.dec), pa = 227.5 * D; this.mate = add(HOST_P, mul(add(mul(e2, Math.sin(pa)), mul(n2, Math.cos(pa))), 360 / AU_PC))
    pos.set(this.mate, (n + 5) * 3); att.set([17.5, 1.9], (n + 5) * 2); pos.set(HOST_P, (n + 6) * 3); this.n = n
    const g = this.geo = s.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(att, 2))
    const range = r.getContext().getParameter(r.getContext().ALIASED_POINT_SIZE_RANGE)
    this.su = { uP: u.uP, uR: u.uR, uU: u.uU, uF: u.uF, uZ: u.uZ, uTan: u.uTan, uTime: u.uTime, uSoft: { value: null }, uPt: { value: 1 }, uM0: { value: 1 }, uG: { value: 0.6 }, uGain: { value: 1 }, uAir: { value: 0 }, uTwk: { value: 0 }, uSpike: { value: 1 }, uCut: { value: 11 }, uGlare: { value: new THREE.Vector4() }, uMaxPt: { value: Math.min(480, range?.[1] || 64) } }
    this.starMat = s.own(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: STAR_V, fragmentShader: STAR_F, uniforms: this.su, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    const pts = new THREE.Points(g, this.starMat); pts.frustumCulled = false; this.stars = new THREE.Scene(); this.stars.add(pts)
    this._labels(); this.view(this.which); this._state(0); s.tri.material = this.mat
    await Promise.all([r.compileAsync(s.qScene, s.qCam), r.compileAsync(this.stars, s.qCam)]).catch(() => {}); if (s.dead) return
    onStep?.(); s.start((dt) => this.frame(dt))
  }
  /** The photo's broad and middling light, softened once: the layers behind the fine wisps. */
  _layers(neb) {
    const s = this.stage, at = Object.values(STARS7).map((x) => { const e = dot(x.p, E), n = dot(x.p, N), a = dot(x.p, A); return new THREE.Vector3(e / a / D, n / a / D, clamp(a - 134.7, -1.3, 1.3)) }), wide = BOX[2] - BOX[0]
    const m = quadMaterial(BROAD, { uNeb: { value: neb }, uS: { value: 0 }, uLod: { value: 0 }, uAt: { value: at } })
    for (const [k, w, h, reach, lod] of [['uMid', 512, 364, 0.05, 3], ['uLow', 160, 114, 0.17, 5]]) {
      const t = s.own(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter })); m.uniforms.uS.value = reach / wide; m.uniforms.uLod.value = lod; s.pass(m, t); this.u[k].value = t.texture
    }
    s.renderer.setRenderTarget(null); m.dispose()
  }
  /** The ground of the imagined world: a real photograph of lava, fetched when you first step down and faded in. */
  async _ground() {
    this.pan = true; const s = this.stage, u = this.u
    try {
      const t = await loadTexture(s.renderer, '/watch/pleiades/ground.webp', { signal: this.ac.signal, srgb: false, aniso: 2 }); if (s.dead) { t.dispose(); return }
      s.own(t); u.uGround.value = t; const w = 3072, h = 1673, a = 2 * Math.PI / 7; u.uLava.value.set(D, D - h / w * a, 0, a / w); this.landIn = 0.001
    } catch { if (!this.ac.signal.aborted) this.pan = false }
  }

  // ---- the views
  view(id) {
    this.fly = null; if (id !== 'sky') this.pointing = false; this.which = id; this.card = null; const L = this.stage.look; L.maxZoom = id === 'sky' ? 36 : id === 'stand' ? 3 : 5; L.minPitch = -89; if (id === 'stand' && !this.pan && this.u) this._ground()
    if (id === 'sky') { this._sky(); this._locate() } else if (id === 'stand') {
      // no such world is known, so which way its ground faces is ours to choose: the cluster stands over the plain, its sun low beside it
      const c = norm(sub(MID, HOST_P)), t = turn(flat(N, c), c, -118 * D), el = 31 * D; this.up = add(mul(c, Math.sin(el)), mul(t, Math.cos(el))); this.fwd = flat(c, this.up)
      const right = cross(this.fwd, this.up), az = 8.5 * D, h = 5.6 * D; this.sun = add(mul(add(mul(this.fwd, Math.cos(az)), mul(right, Math.sin(az))), Math.cos(h)), mul(this.up, Math.sin(h)))
      const side = cross(this.sun, this.up); this.band = norm(add(mul(norm(side), Math.cos(-24 * D)), mul(norm(cross(side, this.sun)), Math.sin(-24 * D)))); this.pos = HOST_P; L.reset({ pitch: 14, fov: 64 })
    } else { this.which = 'stay'; this.pos = STAY; this.fwd = norm(sub(MID, STAY)); this.up = flat(STAY_UP, this.fwd); L.reset({ pitch: 0, fov: 62 }) }
    this._bodies(); this.stage.fresh = true; if (this.u) this._state(0); this.changed?.()
  }
  /** Which moment the sky shows: tonight's darkness, or while you point the phone, exactly now. */
  _moment() { return this.pointing ? { ...mySky(appNow(), this.here), date: appNow(), live: true, dark: true } : mySky(appNow(), this.here) }
  /** The phone becomes a window on the real sky. From a tap. */
  async point() {
    if (this.pointing) { this.pointing = false; this.lost = false; this.view('sky'); return false }
    if (!(await startTilt(false))) { this.lost = 'motion'; this.changed?.(); return false }
    this.pointing = true; this.lost = false; this._sky(); this._bodies(); this.nudge0 = this.stage.look.dyaw; this.pointedAt = performance.now(); this.stage.fresh = true; this._locate(); this.changed?.(); return true
  }
  _axes() {
    const L = this.stage.look
    if (this.pointing && this.which === 'sky' && !this.fly) {
      const A = skyAxes(this.decl ??= declination(this.here.lat, this.here.lon, appNow()), L.dyaw - this.nudge0), h = this.h, to = (v) => add(add(mul(h.west, -v[0]), mul(h.north, v[1])), mul(h.up, v[2]))
      if (A) { this.lost = false; return { r: to(A.r), u: to(A.u), f: to(A.f) } }
      if (performance.now() - this.pointedAt > 2500) this.lost = getTilt().needle ? 'level' : 'compass'
    }
    return L.axes(this.fwd, this.up)
  }
  _sky(keepLook = false) {
    const k = this.k = this._moment(), h = this.h = horizonAt(k.date, this.here), L = this.stage.look; this.at = Date.now(); this.pos = [0, 0, 0]; this.up = h.up
    // face the cluster, a little toward Orion; if they are down, face where they come up
    let az = k.az, alt = k.alt
    if (!k.up) { const r = k.rise && altAzOf(A, horizonAt(k.rise, this.here)); az = r ? r.az : 180; alt = 14 }
    const o = altAzOf(dirOf(83.8, -1.2), h), da = ((o.az - az + 540) % 360) - 180; if (k.up && o.alt > 0) az += clamp(da * 0.45, -15, 15)
    this.fwd = norm(add(mul(h.north, Math.cos(az * D)), mul(h.west, -Math.sin(az * D))))
    const fov = clamp(alt + 14, 62, 84); if (!keepLook) L.reset({ pitch: clamp(alt - fov * 0.33, fov * 0.30, 60), fov }); else { L.basePitch = clamp(alt - fov * 0.33, fov * 0.30, 60); L.baseFov = fov }
  }
  _locate() { if (this.asked) return; this.asked = true; getObserverLocation().then((l) => { if (this.stage.dead || (l.lat === this.here.lat && l.lon === this.here.lon)) return; if (l.isDefault && !this.here.isDefault) return; this.here = l; this.decl = null; if (this.which === 'sky' && !this.fly) { const stay = this.stage.look.held || this.pointing; this._sky(stay); this._bodies(); if (!stay) this._face?.(); this.stage.fresh = true; this.changed?.() } }) }
  /** The Moon and planets for your sky, and the points only one view needs. */
  _bodies() {
    if (!this.geo) return
    const p = this.geo.attributes.position, a = this.geo.attributes.aStar, n = this.n, sky = this.which === 'sky' || !!this.fly; this.planets = []
    PLANETS.forEach(([name, ci], i) => {
      a.setXY(n + i, 99, 1); if (!sky) return
      const b = Astronomy.Body[name], o = new Astronomy.Observer(this.here.lat, this.here.lon, 0), q = Astronomy.Equator(b, this.k.date, o, false, true), d = dirOf(q.ra * 15, q.dec), m = Astronomy.Illumination(b, this.k.date).mag
      p.setXYZ(n + i, ...mul(d, 1e4)); a.setXY(n + i, m - 15, ci); if (dot(d, this.h.up) > 0) this.planets.push({ name, dir: d, m })
    })
    a.setXY(n + 6, this.which === 'stand' ? 99 : magAt(HOST.mag, 100 / HOST.pc), HOST.bv); p.needsUpdate = a.needsUpdate = true
    if (sky) { const o = new Astronomy.Observer(this.here.lat, this.here.lon, 0), J = (b) => { const q = Astronomy.Equator(b, this.k.date, o, false, true); return dirOf(q.ra * 15, q.dec) }; this.moon = J(Astronomy.Body.Moon); this.moonSun = J(Astronomy.Body.Sun); this.moonLit = Astronomy.Illumination(Astronomy.Body.Moon, this.k.date).phase_fraction * smooth(-0.03, 0.12, dot(this.moon, this.h.up)); this.dusk = smooth(-17, -11, sunAltAt(this.k.date, this.here)); this._moonMap() }
  }
  /** The Moon's real map, turned as it is seen now. */
  _moonMap() {
    const s = this.stage, F = sceneFrame('moon', this.k.date), c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => { const b = F(v); return [b[0], -b[2], b[1]] }); this.u.uMoonM.value.set(...[0, 1, 2].flatMap((r) => c.map((x) => x[r])))
    if (this.moonAsked || this.moonLit <= 0) return
    this.moonAsked = true; loadTexture(s.renderer, '/watch/moon/disc.webp', { wrapX: true }).then((t) => { if (s.dead) { t.dispose(); return } this.u.uMoonMap.value = s.own(t); s.fresh = true }).catch(() => { this.moonAsked = false })
  }
  recenter() { this.stage.look.recenter() }
  /** The flight from your sky. Only ever started by its button; pressed again it goes back down. */
  trip() {
    if (this.fly) { this.view('sky'); return false }
    this.view('sky'); this.fly = { t: 0, fwd: this.fwd, up: this.up, pitch: this.stage.look.basePitch, fov: this.stage.look.baseFov }; this.changed?.(); return true
  }
  _flight(dt) {
    const f = this.fly, L = this.stage.look; f.t += dt; const dir = norm(STAY), left = flightLeft(f.t); this.pos = mul(dir, len(STAY) - left); f.left = left
    const turnIn = smooth(0, 14, f.t), aim = norm(sub(MID, this.pos)), look = add(mul(f.fwd, Math.cos(f.pitch * D)), mul(f.up, Math.sin(f.pitch * D)))
    this.fwd = norm(add(mul(look, 1 - turnIn), mul(aim, turnIn))); const u0 = flat(f.up, this.fwd), u1 = flat(STAY_UP, this.fwd), ang = Math.atan2(dot(cross(u0, u1), this.fwd), dot(u0, u1)); this.up = turn(u0, this.fwd, ang * smooth(10, FLIGHT - 10, f.t))
    L.basePitch = 0; L.baseFov = mix(f.fov, 62, turnIn)
    if (f.t >= FLIGHT) { this.fly = null; this.which = 'stay'; this.pos = STAY; this.fwd = norm(sub(MID, STAY)); this.up = flat(STAY_UP, this.fwd); this._bodies(); this.changed?.() }
  }

  _state(dt) {
    const s = this.stage, u = this.u, L = s.look, S = this.su; this.t += dt
    if (this.fly) this._flight(dt)
    else if (this.which === 'sky' && Date.now() - this.at > (this.pointing ? 4000 : 20000)) { this._sky(true); this._bodies() } // the sky turns with the hour
    if (this.which === 'stand') L.minPitch = L.fov / 2 - 25.5 // the photograph of the ground ends at your feet
    L.update(dt, 0, s.finger)
    const sky = this.which === 'sky', land = this.fly ? 1 - smooth(1, 8, this.fly.t) : 1, stand = this.which === 'stand', ax = this._axes(), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    // beside the cluster your head moves a little as it turns, and drifts by itself: that is what slides the layers and the stars past each other
    let eye = this.pos; if (this.which === 'stay' && !this.fly) { const g = smooth(0, 6, this.t - (this.t0 ?? (this.t0 = this.t))); eye = add(eye, add(mul(cross(this.fwd, this.up), 0.42 * Math.sin(L.yaw) + 0.05 * g * Math.sin(this.t * 0.075)), mul(this.up, 0.42 * Math.sin(L.pitch) + 0.035 * g * Math.sin(this.t * 0.053)))) } this.eye = eye
    const put = (k, a) => u[k].value.set(...a); put('uP', eye); put('uR', ax.r); put('uU', ax.u); put('uF', ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.OH; u.uTime.value = this.t
    put('uZ', sky ? this.h.up : this.up); if (sky) { put('uY', this.h.north); put('uX', mul(this.h.west, -1)); put('uMoon', this.moon); put('uMoonSun', this.moonSun); u.uMoonK.value = this.moonLit; u.uDusk.value = this.dusk } else { put('uY', this.fwd); put('uX', cross(this.fwd, this.up)) }
    if (stand) { S.uGlare.value.set(...this.sun, 1); put('uSun', this.sun); put('uBand', this.band) }
    const near = this.fly ? smooth(60, 4, this.fly.left) : 0, z = clamp(L.zoom, 1, 36), glass = sky ? smooth(1.6, 7, z) : 0 // glass: how much of a telescope the zoom has become
    u.uMode.value = stand ? 1 : sky && land > 0 ? 2 : 0; u.uLand.value = sky ? land : 0
    u.uRelief.value = stand ? 0.3 : 1; u.uNebK.value = stand ? 0.6 : sky ? mix(0.8 * glass, 0.75, near) : 0.75; u.uMilkyK.value = stand ? 0.12 : sky ? mix(mix(0.36, 0.7, 1 - land) * (1 - 0.92 * glass), 0.14, near) : 0.14; if (this.milkyIn > 0) this.milkyIn = Math.min(1, this.milkyIn + Math.max(dt, 0.02) / 1.2); u.uMilkyK.value *= this.milkyIn; u.uGrey.value = sky ? 0.75 * land : 0
    S.uAir.value = sky ? land : 0; S.uTwk.value = sky ? 0.28 * land * (1 - 0.6 * glass) : 0.05; S.uSpike.value = sky ? Math.max(glass, near) : 1; S.uPt.value = Math.max(1, s.out)
    S.uM0.value = sky ? mix(2.35 + 4.4 * Math.log10(z), 2.2, near) : stand ? 1.7 : 2.2; S.uG.value = sky ? mix(0.70 - 0.12 * glass, 0.56, near) : 0.56; S.uCut.value = sky ? mix(6.4 + 6.5 * Math.log10(z), 11, near) : 11; S.uGain.value = sky ? 1 : Math.pow(clamp(L.zoom, 1, 12), 0.55)
    this.cam = { r: ax.r, u: ax.u, f: ax.f, p: eye, tan }
  }
  frame(dt) {
    const s = this.stage, r = s.renderer; this._state(dt)
    const c = this.cam, u = this.u, key = [...c.f, ...c.u, ...c.p, ...c.tan, u.uLand.value, u.uNebK.value, u.uMilkyK.value, this.which === 'sky' ? this.at : 0].map((x) => x.toFixed(7)).join(), moved = key !== this.key; this.key = key
    const ground = this.which === 'stand' && this.landIn > 0 && this.landIn < 1; if (ground) { this.landIn = Math.min(1, this.landIn + Math.max(dt, 0.02) / 1.2); u.uLava.value.z = this.landIn }
    // the idle drift is far slower than a pixel a frame, so there the sky follows every third frame
    const idle = this.which === 'stay' && !this.fly && !s.look.held && !s.look.back, now = moved && (!idle || (this.beat = (this.beat || 0) + 1) % 3 === 0)
    if (now || ground || s.fresh || s.result !== s.hist[0]) { s.prev?.dispose(); s.prev = null; s.pass(this.mat, s.hist[0]); s.result = s.hist[0]; s.fresh = false; this.redrawn = (this.redrawn || 0) + 1 }
    s.lay()
    this.su.uSoft.value = s.result.texture; r.setRenderTarget(s.full); r.render(this.stars, s.qCam)
    s.exposure = 1.6; s.glowK = 0.05; s.contrast = 1.06; s.sat = 1.05; s.vig = this.which === 'stand' ? 0.25 : 0.3; this._place()
  }

  // ---- names
  _labels() {
    const box = this.box = document.createElement('div'); box.className = 'w-names'; box.setAttribute('aria-hidden', 'true'); this.host.appendChild(box)
    this.tags = {}; for (const [k, t] of [['cluster', 'Pleiades'], ['Aldebaran', 'Aldebaran'], ['orion', 'Orion'], ['pick', '']]) { const e = document.createElement('span'); e.className = k === 'pick' ? 'w-name pick' : 'w-name'; e.textContent = t; box.appendChild(e); this.tags[k] = e }
  }
  /** Where a direction lands on the picture, in CSS pixels, or null. */
  _on(d) { const c = this.cam, z = dot(d, c.f); if (z < 0.05) return null; const x = dot(d, c.r) / z / c.tan[0], y = dot(d, c.u) / z / c.tan[1]; return Math.abs(x) > 1 || Math.abs(y) > 1 ? null : [(x + 1) / 2 * this.stage.w, (1 - y) / 2 * this.stage.h] }
  /** Everything with a name that can be tapped now: { name, dir, m }. */
  _named() {
    const out = [], from = (p) => norm(sub(p, this.eye || this.pos)), sky = this.which === 'sky' && !this.fly
    for (const n of Object.keys(STARS7)) out.push({ name: n, dir: from(STARS7[n].p), m: magAt(STARS7[n].M, len(sub(STARS7[n].p, this.pos))) })
    if (this.which === 'stand') out.push({ name: 'HD 23514', dir: this.sun, m: -9 }, { name: 'HD 23514 B', dir: from(this.mate), m: -1 }); else out.push({ name: 'HD 23514', dir: from(HOST_P), m: 3 })
    if (sky) { for (const f of FACTS) if (f.ra != null) out.push({ name: f.name, dir: dirOf(f.ra, f.dec), m: f.m }); out.push(...this.planets); if (this.moonLit > 0) out.push({ name: 'The Moon', dir: this.moon, m: -9 }) }
    return this.which === 'stay' || this.fly ? out : out.filter((x) => dot(x.dir, sky ? this.h.up : this.up) > 0.01)
  }
  _tap(e) {
    if (!this.cam) return
    const b = this.host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, score = 34
    for (const s of this._named()) { const p = this._on(s.dir); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y); if (d < 34 && d + s.m * 1.5 < score) { score = d + s.m * 1.5; best = s } }
    this.card = best && { name: best.name, fact: BY_NAME[best.name]?.fact || 'A planet of our own solar system, in its real place tonight.' }; this.changed?.()
  }
  _place() {
    const T = this.tags, sky = this.which === 'sky' && !this.fly, set = (e, p, dy = 0) => { e.style.opacity = p ? '' : '0'; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px, ${(p[1] + dy).toFixed(1)}px)` }
    const show = (d) => (sky && dot(d, this.h.up) > 0.02 ? this._on(d) : null), zoomed = this.stage.look.zoom > 2.2
    set(T.cluster, zoomed ? null : show(A), 14); set(T.Aldebaran, this.card?.name === 'Aldebaran' ? null : show(dirOf(68.98, 16.51)), 12); set(T.orion, show(dirOf(83.8, -1.2)), 30)
    const c = this.card && this._named().find((x) => x.name === this.card.name), p = c && this._on(c.dir); if (this.card && T.pick.textContent !== this.card.name) T.pick.textContent = this.card.name; set(T.pick, p, 0)
  }

  readout() {
    if (!this.cam) return null
    const base = { card: this.card, flying: !!this.fly, view: this.fly ? null : this.which }
    if (this.fly) { const go = Math.round(this.fly.left * LY); return { ...base, title: 'Journey to the Pleiades', light: 'Impossible speed', line: go < 1 ? 'Arriving' : `${go} light year${go === 1 ? '' : 's'} to go`, still: 'About 440 light years in under two minutes. Nothing real can do this: light itself needs 440 years. The stars slide past as they truly would.' } }
    if (this.which === 'stand') return { ...base, title: 'A young world at HD 23514', light: 'Imagined world', line: `About ${Math.round(HOST.pc * LY / 10) * 10} light years from home`, still: 'The star, its dust and the sky are real. No planet has been found here: this ground is imagined, made from a photo of real lava on Earth.' }
    if (this.which === 'stay') return { ...base, title: 'The Pleiades', light: 'Beside the cluster', line: `Alcyone is ${(len(sub(STARS7.Alcyone.p, this.pos)) * LY).toFixed(0)} light years away from here`, still: 'Real stars in their real places. The dust is a real photograph, brightened; its depth is artistic. Tap a star for its name.' }
    if (this.pointing) return { ...base, title: 'Your sky, right now', light: this.lost === 'level' ? 'Finding north' : this.lost === 'compass' ? 'No compass on this device' : 'Pointing with your phone', line: `Looking ${compass(altAzOf(this.cam.f, this.h).az)}, ${Math.round(altAzOf(this.cam.f, this.h).alt)}° ${altAzOf(this.cam.f, this.h).alt < 0 ? '(below the horizon)' : 'up'}`, still: `${this.lost === 'level' ? 'Hold the phone upright and level with the horizon for a moment, then point it anywhere.' : this.lost === 'compass' ? 'Drag sideways until a star you know lines up.' : 'Phone compasses can be off by several degrees. Drag sideways to line up a star you know, and keep away from magnets.'}${sunAltAt(this.k.date, this.here) > -6 ? ' It is too light to see the stars outside, but this is where they are.' : ''}`, pointing: true }
    if (this.lost === 'motion') base.note = 'Motion access is off. Close Drift fully, open it again, tap Point at the sky and choose Allow.'
    const k = this.k, tm = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = (d) => { const n = appNow(); return d.toDateString() === n.toDateString() ? 'today' : d - n < 36 * 3600e3 ? 'tomorrow' : `on ${d.toLocaleDateString([], { month: 'long', day: 'numeric' })}` }
    const where = this.here.isDefault ? 'Long Island, NY (your location is not shared)' : 'where you are', next = k.visible && `You can next see them in a dark sky ${day(k.visible)} from about ${tm(k.visible)}.`
    return { ...base, title: k.up ? 'The Pleiades tonight' : 'Below the horizon', light: k.live ? 'Your sky, now' : k.dark ? `Your sky at ${tm(k.date)}, once it is dark` : 'Your sky, now (it does not get fully dark)',
      line: k.up ? `${Math.round(k.alt)}° up in the ${compass(k.az)}` : k.rise ? `They rise at ${tm(k.rise)}, ${day(k.rise)}` : 'They never rise here', still: `The real sky for ${where}. ${!k.up || k.visible ? next || '' : 'Pinch to zoom in on them.'}`.trim() }
  }
  dispose() { this.ac.abort(); this.box?.remove(); this.stage.dispose() }
}
