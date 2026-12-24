import * as THREE from 'three'
import { SkyViewer } from '../view/SkyViewer.js'
import { MarsGround } from '../view/mars/MarsGround.js'
import { worldSky, pointIds } from '../../lib/astro/worldsky.js'
import { LAND } from './land.js'
import { airlessLight, hazeLight, HAZE } from './light.js'
import { STYLE, TILES, tileFrag, groundFrag, bgFrag } from './shaders.js'

const DEG = Math.PI / 180
const clamp01 = (x) => Math.min(1, Math.max(0, x))
// exposure of sunlit ground (paler ground needs less), and the main neighbour in the sky
const LOOK = {
  moon: { k: 12.5, main: 'earth', tex: '/stand/earth.webp', kind: 1, discK: 4.2, dark: 0.004, glowC: [0.86, 0.98, 1.18] },
  mercury: { k: 20, fierce: 2.4 },
  io: { k: 3.9, fierce: 0.5, main: 'jupiter', tex: '/stand/jupiter.webp', kind: 2, discK: 1.9, dark: 0.0025, glowC: [1.10, 1.0, 0.86], bounce: 0.06, plume: [48 * DEG, 13 * DEG, 11 * DEG, 0.115] },
  europa: { k: 3.5, fierce: 0.5, ambTint: [0.62, 0.86, 1.22], main: 'jupiter', tex: '/stand/jupiter.webp', kind: 2, discK: 1.9, dark: 0.0025, glowC: [1.06, 1.0, 0.92], bounce: 0.30 },
  venus: { haze: HAZE.venus }, titan: { haze: HAZE.titan },
}

/** A solid world seen from its named place: the Mars sky viewer and ground engine with this world's sky, land and light. */
export class WorldViewer extends SkyViewer {
  constructor(canvas, site, world) {
    super(canvas, site, world)
    const L = this.L, b = this.bg, four = (f) => ({ value: [0, 1, 2, 3].map(f) })
    // (the background material already holds this.bg, so new uniforms join it)
    Object.assign(b, {
      uDiscP: four(() => new THREE.Vector4(0, 1, 0, 0)), uDiscS: four(() => new THREE.Vector3(0, 1, 0)), uDiscC: four(() => new THREE.Vector3(1, 1, 1)),
      uDiscMap: { value: new THREE.Matrix3() }, uDiscTex: { value: null }, uDiscKind: { value: L.kind ?? 0 }, uDiscShift: { value: 0 }, uDiscDark: { value: L.dark ?? 0 }, uDiscVeil: { value: 0 },
      uPlume: { value: new THREE.Vector4(...(L.plume ?? [0, 1, 1, 0])) }, uPx: { value: 0.001 }, uFierce: { value: L.fierce ?? 1 },
    })
    if (L.haze) { b.uVeil.value = this.world === 'venus' ? 0.18 : 0.24; this.ground.U.uDust.value = this.world === 'venus' ? 0.75 : 0.65 }
    if (L.tex) new THREE.TextureLoader().load(L.tex, (t) => {
      if (this.disposed) { t.dispose(); return }
      t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping
      this.discTex = t; b.uDiscTex.value = t
    }, undefined, () => { this.discFailed = true })
  }
  get L() { return LOOK[this.world] }
  get loaded() { return super.loaded && (!this.L.tex || !!this.discTex || !!this.discFailed) }

  _bgFrag() { return bgFrag }
  _makeGround(share) {
    const l = LAND[this.world]
    return new MarsGround(this.renderer, this.world, share, { S: { ...l.S }, hills: l.hills, tiles: TILES[this.world], tileFrag, groundFrag, defines: { STYLE: STYLE[this.world] } })
  }
  _stars(date) { return worldSky(this.world, this.siteId, date).stars.filter((s) => s.mag <= 5.6) }
  _nPoints() { return pointIds(this.world).length }
  _updateMoons() { /* neighbours are drawn as discs instead */ }
  setClimate() { /* no weather link here */ }

  _ephem(date) {
    const k = worldSky(this.world, this.siteId, date)
    const behind = (dir) => k.discs.some((d) => dir[0] * d.dir[0] + dir[1] * d.dir[1] + dir[2] * d.dir[2] > Math.cos(d.radius))
    this.discs = k.discs
    this.cover = k.sunCover
    return { ...k, stars: k.stars.filter((s) => s.mag <= 5.6).map((s) => ({ ...s, hidden: behind(s.dir) })), points: k.points.map((p) => ({ ...p, hidden: behind(p.dir), data: p })), rows: k.gal }
  }
  /** Light at this moment. The table is only rebuilt when the Sun has moved or an eclipse has begun. */
  _model(alt) {
    const L = this.L
    if (L.haze) return hazeLight(alt, L.haze)
    const sun = this.ephem.sun, main = this.discs.find((d) => d.id === L.main)
    let glow = null
    if (main) { // how much light the neighbour sends: its lit share, how wide it is, and whether it is up
      const dir = main.dir, up = clamp01((main.alt + main.radius / DEG) / (2 * main.radius / DEG))
      glow = { dir: [dir[0], Math.max(dir[1], 0.12), dir[2]], up: Math.max(0.03, dir[1]), level: main.phase * up, color: L.glowC }
    }
    return airlessLight(alt, { k: L.k, half: sun.angularDiameterDeg / 2, cover: this.cover, glow, bounce: L.bounce, ambTint: L.ambTint })
  }
  _bakeSky(alt) {
    if (this.lutAlt !== null && Math.abs(this.cover - (this.lutCover ?? 0)) > 0.02) this.lutAlt = null
    this.lutCover = this.cover
    super._bakeSky(alt)
  }

  setTime(date) {
    super.setTime(date)
    const b = this.bg, L = this.L, o = this.sky.objects, m = this.skyModel
    if (L.haze) { b.uSunColor.value.set(0, 0, 0); b.uSunAlt.value = -90; b.uMW.value = 0 } // the Sun's disc never shows through
    else if (L.gas) { b.uSunColor.value.set(...m.sunColor); b.uMW.value = 0; b.uDiscVeil.value = 1 }
    else { b.uSunColor.value.setScalar(1); b.uMW.value *= 0.75 }
    // a bright neighbour is held back at night, when everything else is lifted
    const day = 1 - clamp01(m.night), k = (L.discK ?? 0) * (0.62 + 0.38 * day)
    this.discs.slice(0, 4).forEach((d, i) => {
      const show = !d.hidden && !L.haze
      b.uDiscP.value[i].set(...d.dir, show ? d.radius : 0)
      b.uDiscS.value[i].set(...d.sunDir)
      const c = i === 0 && L.kind ? [k, k, k] : d.color.map((v) => v * 1.5 * k * (d.dark ? 0.03 : 1))
      b.uDiscC.value[i].set(...c)
      if (i === 0 && d.map) { const r = d.map; b.uDiscMap.value.set(...r[0], ...r[1], ...r[2]); b.uDiscShift.value = (d.lonShift ?? 0) / 360 }
      if (show) o.push({ id: d.id, name: d.name, kind: 'disc', alt: d.alt, az: d.az, mag: -10, vis: d.alt + d.radius / DEG > 0 && !(L.gas && m.night < 0.3) ? 1 : 0, data: d })
    })
    if (L.plume) b.uPlume.value.w = L.plume[3] * (0.18 + 0.82 * m.up)
  }

  _resize() { super._resize(); if (this.bg.uPx) this.bg.uPx.value = (2 * Math.tan(this.fov / 2)) / this.bg.uRes.value.y }
  _loop(now) { this.bg.uPx.value = (2 * Math.tan(this.fov / 2)) / this.bg.uRes.value.y; super._loop(now) }
  dispose() { this.disposed = true; this.discTex?.dispose(); super.dispose() }
}
