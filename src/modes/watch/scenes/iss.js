// Earth from the space station: the real track, the real Sun, Moon and stars, over NASA's maps.
import * as THREE from 'three'
import * as A from 'astronomy-engine'
import { Stage, quadMaterial } from '../engine/Stage.js'
import { loadTexture, TileWindow } from '../engine/textures.js'
import { buildTransmittance, RE_KM } from '../engine/atmosphere.js'
import { noiseTexture, rng } from '../engine/noise.js'
import { makeStars } from '../engine/stars.js'
import { EARTH } from './earthShader.js'
import { stationAt, apply } from '../../../lib/astro/iss.js'
import { loadPlaces, placeAt } from '../../../lib/astro/places.js'
import { loadTrack } from '../issData.js'
import { tapFacts, sunCard, hitBall, apart } from './tapFacts.js'
import { norm, cross, dot, sub, mul, add, headingOf, clamp } from '../engine/look.js'

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a)
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const llToVec = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)]
const MAG = llToVec(80.7, -72.7) // geomagnetic north pole (IGRF, 2025)
/** Which NASA month to show: the July map from May to October, the December map the rest of the year. */
export const season = (date) => { const m = date.getUTCMonth(); return m >= 4 && m <= 9 ? 'jul' : 'dec' }
/** Exposure, the way a camera is set: short while the Sun lights the horizon, long at night. sunLevel: the Sun's height over the horizon the station sees. */
export const exposureFor = (sunLevel) => 0.92 + 0.8 * (1 - smooth(22, 80, sunLevel)) + 1.5 * smooth(-9, -2, sunLevel) * (1 - smooth(1, 9, sunLevel)) + 5.4 * (1 - smooth(-13, -1.5, sunLevel))

const cardFor = { air: ['Airglow', 'A thin shell of air about 60 miles up, glowing faintly on its own at night as atoms settle down after a day of sunlight.'], blue: ['The blue line', 'All the air we breathe is in this thin band. Three quarters of it lies in the lowest 7 miles.'], aurora: ['Aurora', 'Electrons from space strike the thin air 60 to 200 miles up. Oxygen glows green, and red higher up. Drawn from where auroras usually are, not from tonight’s activity.'] }
export default class IssScene {
  constructor(host, { clock }) {
    this.clock = clock
    this.stage = new Stage(host, { look: { pitch: -29, fov: 64, minPitch: -88, maxPitch: 30, sway: { yaw: 9, pitch: 1.8, yawT: 113, pitchT: 71 } } })
    tapFacts(this, (d, pad) => this._what(d, pad)); this.ac = new AbortController(); this.ready = false; this.hud = {}; this.rand = rng(Date.now() & 0xffff); this.bolts = Array.from({ length: 4 }, () => ({ t: 9, len: 0 })); this.nextBolt = 2
  }

  async load(onStep) {
    const { stage: s, ac } = this, r = s.renderer, sig = ac.signal
    this.season = season(this.clock.now())
    const step = (p) => p.then((v) => { onStep?.(); return v })
    const [track, day, lit, clouds, milky] = await Promise.all([
      step(loadTrack(this.clock.now().getTime(), sig)),
      step(loadTexture(r, `/watch/earth/${this.season}-base.webp`, { signal: sig })), step(loadTexture(r, '/watch/earth/night-base.webp', { signal: sig, gray: true })),
      step(loadTexture(r, '/watch/earth/clouds.webp', { signal: sig, gray: true })), step(loadTexture(r, '/watch/milkyway.webp', { signal: sig, aniso: 1 })),
    ])
    if (s.dead) return
    this.track = track; loadPlaces(sig).then((g) => { this.places = g }, () => {})
    this.dayT = s.own(new TileWindow(r, { url: `/watch/earth/${this.season}` })); this.litT = s.own(new TileWindow(r, { url: '/watch/earth/night', gray: true, size: 768 }))
    this.noise = s.own(noiseTexture(512)); this.tr = s.own(buildTransmittance()); s.own(day, lit, clouds, milky)
    this._cloudGrid(sig)
    const u = this.u = Object.fromEntries(Object.entries({
      uUp: V([1, 0, 0]), uR: new THREE.Vector3(), uU: new THREE.Vector3(), uF: new THREE.Vector3(), uSun: new THREE.Vector3(), uMoon: new THREE.Vector3(), uPole: V(MAG), uMid: new THREE.Vector3(),
      uH: 0.066, uMoonE: 0, uAur: 0, uTime: 0, uCity: 0.34, uNight: 0.004, uSeed: 0, uTan: new THREE.Vector2(), uJit: this.stage.jitter,
      uDay: this.dayT.tex, uDayB: day, uLit: this.litT.tex, uLitB: lit, uCloud: clouds, uNoise: this.noise, uMilky: milky, uReadyD: this.dayT.ready, uReadyL: this.litT.ready,
      uWin: new THREE.Vector4(), uToSky: new THREE.Matrix3(), uBolt: Array.from({ length: 4 }, () => new THREE.Vector4()), uTr: this.tr,
    }).map(([k, value]) => [k, { value }]))
    this.mat = s.own(quadMaterial(EARTH, u))
    this.stars = s.own(makeStars({ uniforms: { uUp: u.uUp, uH: u.uH }, decl: 'uniform vec3 uUp; uniform float uH;', seen: 'vec3 ro=uUp*(1.+uH); float b=dot(ro,d), k=sqrt(max(0.,dot(ro,ro)-b*b)); return b<0. ? smoothstep(1.002,1.012,k) : 1.;' }))
    this._state(0)
    // the ground in view, sharp, before the curtain goes up (or as much as arrives in five seconds)
    const t0 = performance.now()
    while (!s.dead && !(this.dayT.complete && this.litT.complete) && performance.now() - t0 < 5000) { this._tiles(0.1); await new Promise((f) => setTimeout(f, 30)) }
    if (s.dead) return
    s.tri.material = this.mat; await r.compileAsync(s.qScene, s.qCam).catch(() => {})
    if (s.dead) return
    onStep?.(); this.ready = true
    s.start((dt, t) => this.frame(dt, t))
  }

  // a coarse copy of the cloud map the app itself can read, so lightning only happens inside big clouds
  async _cloudGrid(signal) {
    try {
      const b = await (await fetch('/watch/earth/clouds.webp', { signal })).blob(), im = await createImageBitmap(b, { resizeWidth: 360, resizeHeight: 180, resizeQuality: 'medium' })
      const c = document.createElement('canvas'); c.width = 360; c.height = 180; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 360, 180); im.close()
      const d = x.getImageData(0, 0, 360, 180).data; this.grid = Uint8Array.from({ length: 64800 }, (_, i) => d[i * 4]); c.width = c.height = 0
    } catch { /* no lightning then */ }
  }
  _tiles(dt) { const g = this.st; this.dayT.update(g.lon, g.lat, dt); this.litT.update(g.lon, g.lat, dt); const w = this.dayT.window; this.u.uWin.value.set(((w.x0 % 32) + 32) % 32, w.y0, 0, 0) }

  /** Where everything is, now. All vectors are turned into the Earth-fixed frame the maps live in. */
  _state(dt) {
    const date = this.clock.now(), g = this.st = stationAt(this.track.track, date), M = g.M
    const up = llToVec(g.lat, g.lon), sun = apply(M, g.sun), pos = mul(g.p, 1 / RE_KM)
    // the Moon is near enough that the station's own place matters a little
    const mv = A.GeoVector('Moon', date, true), AU = 149597870.7 / RE_KM, moon = apply(M, norm(sub([mv.x * AU, mv.y * AU, mv.z * AU], pos)))
    const vF = apply(M, g.v), fwd = norm(sub(vF, mul(up, dot(vF, up))))
    // look ahead along the track; when the Sun or an aurora is on the horizon, turn slowly towards it
    let target = 0
    const sunLevel = g.sunAlt + g.dip
    if (sunLevel > -9 && sunLevel < 5) target = clamp(headingOf(sun, fwd, up), -160, 160) * 0.82
    else {
      const hemi = g.lat >= 0 ? 1 : -1, pole = mul(MAG, hemi), ml = Math.asin(clamp(dot(up, pole), -1, 1)) / D
      if (g.sunAlt < -14 && ml > 47) target = clamp(headingOf(pole, fwd, up), -110, 110) * 0.7 * smooth(47, 53, ml)
      this.maglat = ml
    }
    this.sunLevel = sunLevel
    // a slow push-in while the Sun rises or sets, keeping the horizon a third of the way down the picture
    const L = this.stage.look, close = smooth(-8, -2, sunLevel) * (1 - smooth(4, 12, sunLevel)), f = 64 - 20 * close
    if (!L.held) { L.baseFov += (f - L.baseFov) * (dt ? 1 - Math.exp(-dt / 6) : 1); L.basePitch = -(g.dip + Math.atan((0.34 - 0.2 * close) * Math.tan(L.baseFov * D / 2)) / D) }
    L.update(dt, target, this.stage.finger)
    if (!dt) L.auto = target
    const phase = A.Illumination('Moon', date).phase_fraction
    const u = this.u, ax = this.stage.look.axes(fwd, up), hemi = dot(up, MAG) >= 0 ? 1 : -1
    u.uUp.value.set(...up); u.uH.value = g.alt / RE_KM; u.uSun.value.set(...sun); u.uMoon.value.set(...moon)
    u.uR.value.set(...ax.r); u.uU.value.set(...ax.u); u.uF.value.set(...ax.f)
    const ty = Math.tan(this.stage.look.fov * D / 2); u.uTan.value.set(ty * this.stage.w / this.stage.h, ty)
    u.uPole.value.set(...mul(MAG, hemi)); const anti = mul(sun, -1), P = mul(MAG, hemi); u.uMid.value.set(...norm(sub(anti, mul(P, dot(anti, P)))))
    const nightHere = smooth(-6, -18, g.sunAlt), mlat = Math.abs(Math.asin(dot(up, MAG))) / D
    u.uAur.value = 5.2 * smooth(38, 46, mlat) * (1 - smooth(-20, -6, g.sunAlt)); u.uMoonE.value = 0.028 * phase ** 1.6
    this.nightHere = nightHere
    u.uTime.value = this.sceneT = (this.sceneT || 0) + dt * (this.clock.rate > 1 ? 1.6 : 1)
    const E = M; u.uToSky.value.set(E[0][0], E[1][0], E[2][0], E[0][1], E[1][1], E[2][1], E[0][2], E[1][2], E[2][2])
    const e = exposureFor(sunLevel); this.exp = this.exp === undefined ? e : this.exp + (e - this.exp) * (1 - Math.exp(-dt / 2.5)); this.stage.exposure = this.exp
  }

  _lightning(dt) {
    const g = this.st, u = this.u
    this.nextBolt -= dt
    if (this.nextBolt < 0 && this.grid) {
      this.nextBolt = 0.5 + this.rand() * 2.2
      // try a few places in view: it must be night there, deep cloud, and warm enough latitudes for storms
      for (let i = 0; i < 24; i++) {
        const a = (this.stage.look.yaw / D + (this.rand() - 0.5) * 70) * D, dist = (4 + this.rand() * 13) * D, up = llToVec(g.lat, g.lon), vF = apply(g.M, g.v), f = norm(sub(vF, mul(up, dot(vF, up)))), rt = cross(f, up)
        const dir = add(mul(f, Math.cos(a)), mul(rt, Math.sin(a))), p = norm(add(mul(up, Math.cos(dist)), mul(dir, Math.sin(dist))))
        const lat = Math.asin(p[2]) / D, lon = Math.atan2(p[1], p[0]) / D, c = this.grid[Math.floor(clamp(90 - lat, 0, 179)) * 360 + Math.floor((lon + 540) % 360)]
        if (dot(p, this.sunE()) > -0.1 || c < 95 || Math.abs(lat) > 48 || this.rand() > 0.35 + 0.65 * smooth(40, 12, Math.abs(lat))) continue
        const b = this.bolts.reduce((x, y) => (x.t - x.len > y.t - y.len ? x : y)); if (b.t < b.len) break
        Object.assign(b, { p, t: 0, len: 0.5 + this.rand() * 0.7, peak: 0.10 + 0.22 * this.rand() ** 2, beats: Array.from({ length: 2 + Math.floor(this.rand() * 4) }, () => [this.rand() * 0.6, 0.35 + this.rand() * 0.65]) })
        if (this.rand() < 0.5) this.nextBolt = 0.15 + this.rand() * 0.4
        break
      }
    }
    this.bolts.forEach((b, i) => {
      b.t += dt; let k = 0
      if (b.p && b.t < b.len) for (const [t, a] of b.beats) if (b.t > t) k += a * Math.exp(-(b.t - t) * 13)
      const v = u.uBolt.value[i]; if (b.p) v.set(b.p[0], b.p[1], b.p[2], k * b.peak); else v.w = 0
    })
  }
  sunE() { return apply(this.st.M, this.st.sun) }

  frame(dt) {
    const s = this.stage, u = this.u
    this._state(dt); this._tiles(dt); this._lightning(dt)
    u.uSeed.value = (u.uSeed.value + 1) % 8
    s.nextJitter(); s.pass(this.mat, s.hdr)
    const m = this.stars.mat.uniforms, E = this.st.M
    m.uSky.value.set(...E[0], ...E[1], ...E[2]); m.uR.value.copy(u.uR.value); m.uU.value.copy(u.uU.value); m.uF.value.copy(u.uF.value); m.uTan.value.copy(u.uTan.value); m.uPx.value = Math.max(1, s.scale); m.uStar.value = 3.4 * this.nightHere + 0.001
    s.renderer.setRenderTarget(s.hdr); s.renderer.render(this.stars.scene, s.qCam)
    s.blend({ r: u.uR.value.toArray(), u: u.uU.value.toArray(), f: u.uF.value.toArray(), p: u.uUp.value.clone().multiplyScalar(1 + u.uH.value).toArray(), tan: u.uTan.value.toArray() })
    s.glowK = 0.05; s.contrast = 1.16; s.sat = 1.0
  }

  _what(d, pad) {
    const u = this.u, g = this.st, P = mul(u.uUp.value.toArray(), 1 + u.uH.value), t = hitBall(P, d, 1), low = (Math.hypot(...sub(P, mul(d, dot(P, d)))) - 1) * RE_KM // how high over the ground the line of sight passes
    if (t === null) {
      if (apart(d, u.uSun.value.toArray()) < pad) return sunCard('iss')
      if (apart(d, u.uMoon.value.toArray()) < pad) return { name: 'The Moon', fact: 'From the station it looks no bigger than from the ground: you are only a thousandth of the way there.' }
      if (dot(P, d) > 0 || low > 330) return null
      const [name, fact] = cardFor[u.uAur.value > 0.6 && low > 85 ? 'aurora' : this.sunLevel > -4 && low < 60 ? 'blue' : 'air']; return low < 130 || u.uAur.value > 0.6 ? { name, fact } : null
    }
    const h = norm(add(P, mul(d, t))), lat = Math.asin(h[2]) / D, lon = Math.atan2(h[1], h[0]) / D, pl = placeAt(this.places, lat, lon), away = Math.round(t * RE_KM * 0.621371 / 10) * 10, day = dot(h, u.uSun.value.toArray())
    return { name: pl?.name || 'Earth', fact: `About ${away.toLocaleString('en-US')} miles from you. ${day > 0.1 ? `The station crosses ${away > 60 ? 'that distance' : 'it'} in ${Math.max(1, Math.round(away / 4.76 / 60))} min.` : day > -0.12 ? 'The line between day and night is passing over it.' : 'It is night there: the warm points are towns and roads.'}` }
  }

  /** What the screen says. */
  readout() {
    const g = this.st; if (!g) return null
    const pl = placeAt(this.places, g.lat, g.lon), date = this.clock.now()
    const lv = g.sunAlt + g.dip
    const light = lv > 6 ? 'Daylight' : lv > -0.3 ? 'The Sun is on the horizon' : g.sunAlt > -30 ? 'Twilight on the horizon' : 'Night'
    const line = `${Math.round(g.alt)} km up, ${g.speed.toFixed(1)} km/s${pl?.region ? `, ${pl.region}` : ''}`
    const est = this.track.source === 'estimate' ? ' The track is an estimate carried forward from NASA’s last file.' : ''
    return { line, realNote: `Live: where the station is now.${est}`, fastNote: `Time is sped up 5 times, starting from where the station is now.${est}`, title: pl ? `Over ${pl.name}` : 'Above Earth', sub: pl?.region || '', light, facts: { alt: g.alt, speed: g.speed, lat: g.lat, lon: g.lon }, sun: { el: lv }, source: this.track.source, created: this.track.track.created, date }
  }
  async jump() { this.stage.fixed = true; const t0 = performance.now(); await new Promise((f) => setTimeout(f, 300)); while (!this.stage.dead && !(this.dayT.complete && this.litT.complete) && performance.now() - t0 < 6000) await new Promise((f) => setTimeout(f, 60)); this.stage.fixed = false }
  dispose() { this.ac.abort(); this.stage.dispose() }
}
