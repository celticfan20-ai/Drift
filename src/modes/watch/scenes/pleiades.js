// The Pleiades: beside them, from an imagined world inside the cluster, from your own ground, and the flight between.
// One star field (real positions, brightness and colour) serves every view: the camera is simply put somewhere else in it.
import * as THREE from 'three'
import * as Astronomy from 'astronomy-engine'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture } from '../engine/textures.js'
import { noiseTexture } from '../engine/noise.js'
import { GROUND, SOFT, STAR_V, STAR_F } from './pleiadesShader.js'
import { STARS7, HOST_P, CENTRE, LY, AU_PC, dirOf, placeOf, eastNorth, magAt, horizonAt, altAzOf, mySky, sunAltAt } from '../../../lib/astro/pleiades.js'
import { HOST } from '../../../lib/astro/pleiades.data.js'
import { getObserverLocation, lastLocation } from '../../../lib/astro/location.js'
import { compass } from '../../../lib/astro/sky.js'
import { now as appNow } from '../../../lib/astro/clock.js'
import { norm, dot, cross, add, sub, mul, len, clamp } from '../engine/look.js'
import { FACTS } from './pleiadesFacts.js'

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
    this.stage = new Stage(host, { layered: true, look: { pitch: 0, fov: 62, minPitch: -89, maxPitch: 89, sway: { yaw: 0, pitch: 0 } } }); this.stage.look.maxZoom = 12
    this.stage.onTap = (e) => this._tap(e)
  }
  async load(onStep) {
    const s = this.stage, r = s.renderer, o = { signal: this.ac.signal }
    const [neb, milky, bin] = await Promise.all([loadTexture(r, '/watch/pleiades/nebula.webp', { ...o, wrapX: false }), loadTexture(r, '/watch/milkyway.webp', { ...o, aniso: 1 }), fetch('/watch/pleiades/stars.bin', o).then((x) => { if (!x.ok) throw new Error(`stars ${x.status}`); return x.arrayBuffer() })])
    if (s.dead) return
    s.own(neb, milky); const noise = s.own(noiseTexture(512)), v = () => ({ value: new THREE.Vector3() })
    const u = this.u = { ...Object.fromEntries(['uP', 'uR', 'uU', 'uF', 'uX', 'uY', 'uZ', 'uSun', 'uBand', 'uMoon', 'uMoonSun'].map((k) => [k, v()])), uE: { value: new THREE.Vector3(...E) }, uN: { value: new THREE.Vector3(...N) }, uA: { value: new THREE.Vector3(...A) }, uTan: { value: new THREE.Vector2() }, uJit: { value: s.jitter }, uSeed: { value: 0 }, uTime: { value: 0 }, uPx: { value: 0.001 }, uNebK: { value: 1 }, uMilkyK: { value: 1 }, uLand: { value: 0 }, uDusk: { value: 0 }, uMoonK: { value: 0 }, uMode: { value: 0 }, uLamp: { value: Object.values(STARS7).map((x) => new THREE.Vector4(dot(x.p, E), dot(x.p, N), dot(x.p, A) - 134.7, 10 ** (-0.4 * (x.M + 2.8)))) }, uNeb: { value: neb }, uNoise: { value: noise }, uMilky: { value: milky }, uGround: { value: this._ground(r) } }
    this.mat = s.own(quadMaterial(SOFT, u))
    // stars from the file, then five planets, that world's faint companion, and its own sun
    const f = new Float32Array(bin), n = f.length / 5, slots = PLANETS.length + 2, pos = new Float32Array((n + slots) * 3), att = new Float32Array((n + slots) * 2).fill(99)
    for (let i = 0; i < n; i++) { pos.set(f.subarray(i * 5, i * 5 + 3), i * 3); att.set(f.subarray(i * 5 + 3, i * 5 + 5), i * 2) }
    const [e2, n2] = eastNorth(HOST.ra, HOST.dec), pa = 227.5 * D; this.mate = add(HOST_P, mul(add(mul(e2, Math.sin(pa)), mul(n2, Math.cos(pa))), 360 / AU_PC))
    pos.set(this.mate, (n + 5) * 3); att.set([17.5, 1.9], (n + 5) * 2); pos.set(HOST_P, (n + 6) * 3); this.n = n
    const g = this.geo = s.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aStar', new THREE.BufferAttribute(att, 2))
    const range = r.getContext().getParameter(r.getContext().ALIASED_POINT_SIZE_RANGE)
    this.su = { uP: u.uP, uR: u.uR, uU: u.uU, uF: u.uF, uZ: u.uZ, uTan: u.uTan, uTime: u.uTime, uSoft: { value: null }, uPt: { value: 1 }, uM0: { value: 1 }, uG: { value: 0.6 }, uGain: { value: 1 }, uAir: { value: 0 }, uMaxPt: { value: Math.min(480, range?.[1] || 64) } }
    this.starMat = s.own(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: STAR_V, fragmentShader: STAR_F, uniforms: this.su, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
    const pts = new THREE.Points(g, this.starMat); pts.frustumCulled = false; this.stars = new THREE.Scene(); this.stars.add(pts)
    this._labels(); this.view(this.which); this._state(0); s.tri.material = this.mat
    await Promise.all([r.compileAsync(s.qScene, s.qCam), r.compileAsync(this.stars, s.qCam)]).catch(() => {}); if (s.dead) return
    onStep?.(); s.start((dt) => this.frame(dt))
  }
  _ground(r) {
    const t = this.stage.own(new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }))
    const m = quadMaterial(GROUND, {}); this.stage.pass(m, t); r.setRenderTarget(null); m.dispose(); return t.texture
  }

  // ---- the views
  view(id) {
    this.fly = null; this.which = id; this.card = null; const L = this.stage.look
    if (id === 'sky') { this._sky(); this._locate() } else if (id === 'stand') {
      // no such world is known, so which way its ground faces is ours to choose: the cluster stands over the plain, its sun low beside it
      const c = norm(sub(MID, HOST_P)), t = turn(flat(N, c), c, -118 * D), el = 31 * D; this.up = add(mul(c, Math.sin(el)), mul(t, Math.cos(el))); this.fwd = flat(c, this.up)
      const right = cross(this.fwd, this.up), az = 8.5 * D, h = 5.6 * D; this.sun = add(mul(add(mul(this.fwd, Math.cos(az)), mul(right, Math.sin(az))), Math.cos(h)), mul(this.up, Math.sin(h)))
      const side = cross(this.sun, this.up); this.band = norm(add(mul(norm(side), Math.cos(-24 * D)), mul(norm(cross(side, this.sun)), Math.sin(-24 * D)))); this.pos = HOST_P; L.reset({ pitch: 17, fov: 64 })
    } else { this.which = 'stay'; this.pos = STAY; this.fwd = norm(sub(MID, STAY)); this.up = flat(STAY_UP, this.fwd); L.reset({ pitch: 0, fov: 62 }) }
    this._bodies(); this.stage.fresh = true; if (this.u) this._state(0); this.changed?.()
  }
  _sky(keepLook = false) {
    const k = this.k = mySky(appNow(), this.here), h = this.h = horizonAt(k.date, this.here), L = this.stage.look; this.at = Date.now(); this.pos = [0, 0, 0]; this.up = h.up
    // face the cluster, a little toward Orion; if they are down, face where they come up
    let az = k.az, alt = k.alt
    if (!k.up) { const r = k.rise && altAzOf(A, horizonAt(k.rise, this.here)); az = r ? r.az : 180; alt = 14 }
    const o = altAzOf(dirOf(83.8, -1.2), h), da = ((o.az - az + 540) % 360) - 180; if (k.up && o.alt > 0) az += clamp(da * 0.45, -15, 15)
    this.fwd = norm(add(mul(h.north, Math.cos(az * D)), mul(h.west, -Math.sin(az * D))))
    const fov = clamp(alt + 14, 62, 84); if (!keepLook) L.reset({ pitch: clamp(alt - fov * 0.33, fov * 0.30, 60), fov }); else { L.basePitch = clamp(alt - fov * 0.33, fov * 0.30, 60); L.baseFov = fov }
  }
  _locate() { if (this.asked) return; this.asked = true; getObserverLocation().then((l) => { if (this.stage.dead || (l.lat === this.here.lat && l.lon === this.here.lon)) return; if (l.isDefault && !this.here.isDefault) return; this.here = l; if (this.which === 'sky' && !this.fly) { this._sky(this.stage.look.held); this._bodies(); this.stage.fresh = true; this.changed?.() } }) }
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
    if (sky) { const o = new Astronomy.Observer(this.here.lat, this.here.lon, 0), J = (b) => { const q = Astronomy.Equator(b, this.k.date, o, false, true); return dirOf(q.ra * 15, q.dec) }; this.moon = J(Astronomy.Body.Moon); this.moonSun = J(Astronomy.Body.Sun); this.moonLit = Astronomy.Illumination(Astronomy.Body.Moon, this.k.date).phase_fraction * smooth(-0.03, 0.12, dot(this.moon, this.h.up)); this.dusk = smooth(-17, -11, sunAltAt(this.k.date, this.here)) }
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
    else if (this.which === 'sky' && Date.now() - this.at > 20000) { this._sky(true); this._bodies() } // the sky turns with the hour
    L.update(dt, 0, s.finger)
    const sky = this.which === 'sky', land = this.fly ? 1 - smooth(1, 8, this.fly.t) : 1, stand = this.which === 'stand', ax = L.axes(this.fwd, this.up), ty = Math.tan(L.fov * D / 2), tan = [ty * s.w / s.h, ty]
    const put = (k, a) => u[k].value.set(...a); put('uP', this.pos); put('uR', ax.r); put('uU', ax.u); put('uF', ax.f); u.uTan.value.set(...tan); u.uPx.value = 2 * ty / s.H; u.uTime.value = this.t
    put('uZ', sky ? this.h.up : this.up); if (sky) { put('uY', this.h.north); put('uX', mul(this.h.west, -1)); put('uMoon', this.moon); put('uMoonSun', this.moonSun); u.uMoonK.value = this.moonLit; u.uDusk.value = this.dusk } else { put('uY', this.fwd); put('uX', cross(this.fwd, this.up)) }
    if (stand) { put('uSun', this.sun); put('uBand', this.band) }
    const near = this.fly ? smooth(60, 4, this.fly.left) : 0
    u.uMode.value = stand ? 1 : sky && land > 0 ? 2 : 0; u.uLand.value = sky ? land : 0
    u.uNebK.value = stand ? 0.42 : sky ? mix(0.16, 0.5, near) : 0.5; u.uMilkyK.value = stand ? 0.2 : sky ? mix(mix(1.1, 1.3, 1 - land), 0.3, near) : 0.3
    S.uAir.value = sky ? land : 0; S.uPt.value = Math.max(1, s.out); S.uM0.value = sky ? mix(1.7, 1.2, near) : stand ? 0.9 : 1.2; S.uG.value = sky ? mix(0.62, 0.56, near) : 0.56; S.uGain.value = Math.pow(clamp(L.baseFov / L.fov, 1, 12), 0.55)
    this.cam = { r: ax.r, u: ax.u, f: ax.f, p: this.pos, tan }
  }
  frame(dt) {
    const s = this.stage, u = this.u, r = s.renderer; this._state(dt); u.uSeed.value = (u.uSeed.value + 1) % 16
    // the dust and the ground stand still: once the picture has settled they are only refreshed now and then, which keeps the phone cool
    const c = this.cam, key = [...c.f, ...c.u, ...c.p, ...c.tan, u.uLand.value].map((x) => x.toFixed(6)).join(); this.calm = key === this.key && !s.fresh && s.result ? (this.calm || 0) + 1 : 0; this.key = key
    if (this.calm < 40 || this.calm % (this.which === 'stand' ? 12 : 3) === 0) { s.nextJitter(); s.pass(this.mat, s.hdr); s.blend(c) }
    s.lay()
    this.su.uSoft.value = s.result.texture; r.setRenderTarget(s.full); r.render(this.stars, s.qCam)
    s.exposure = 1.6; s.glowK = 0.055; s.contrast = 1.08; s.sat = 1.12; s.vig = this.which === 'stand' ? 0.25 : 0.35; this._place()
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
    const out = [], from = (p) => norm(sub(p, this.pos)), sky = this.which === 'sky' && !this.fly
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
    if (this.which === 'stand') return { ...base, title: 'A young world at HD 23514', light: 'Imagined world', line: `About ${Math.round(HOST.pc * LY / 10) * 10} light years from home`, still: 'The star, its dust and the sky are real. No planet has been found here: this ground is imagined.' }
    if (this.which === 'stay') return { ...base, title: 'The Pleiades', light: 'Beside the cluster', line: `Alcyone is ${(len(sub(STARS7.Alcyone.p, this.pos)) * LY).toFixed(0)} light years away from here`, still: 'Real stars in their real places. The dust is brightened and its shapes are artistic. Tap a star for its name.' }
    const k = this.k, tm = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), day = (d) => { const n = appNow(); return d.toDateString() === n.toDateString() ? 'today' : d - n < 36 * 3600e3 ? 'tomorrow' : `on ${d.toLocaleDateString([], { month: 'long', day: 'numeric' })}` }
    const where = this.here.isDefault ? 'Long Island, NY (your location is not shared)' : 'where you are', next = k.visible && `You can next see them in a dark sky ${day(k.visible)} from about ${tm(k.visible)}.`
    return { ...base, title: k.up ? 'The Pleiades tonight' : 'Below the horizon', light: k.live ? 'Your sky, now' : k.dark ? `Your sky at ${tm(k.date)}, once it is dark` : 'Your sky, now (it does not get fully dark)',
      line: k.up ? `${Math.round(k.alt)}° up in the ${compass(k.az)}` : k.rise ? `They rise at ${tm(k.rise)}, ${day(k.rise)}` : 'They never rise here', still: `The real sky for ${where}. ${!k.up || k.visible ? next || '' : 'Pinch to zoom in on them.'}`.trim() }
  }
  dispose() { this.ac.abort(); this.box?.remove(); this.stage.dispose() }
}
