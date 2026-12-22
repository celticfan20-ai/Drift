// Pure geometry for the Globe: tile maths (NASA Trek WMTS "default028mm", plate carrée), lat/lon <-> unit
// vectors, level-of-detail choice and the Sun's direction on the globe. No Three.js, no DOM: unit-tested.
//
// Tile scheme: level z has 2^(z+1) columns and 2^z rows of 256 px tiles; row 0 is the top (north), column 0
// starts at -180° east longitude. Longitudes are planetocentric EAST, latitudes planetocentric (as in the Trek
// layers and the IAU frames used by src/lib/astro).
import * as Astronomy from 'astronomy-engine'
import { bodyFrame, vec } from '../../lib/astro/site.js'

export const D2R = Math.PI / 180
export const R2D = 180 / Math.PI
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const mod = (x, m) => ((x % m) + m) % m
export const wrapLon = (l) => mod(l + 180, 360) - 180

export const tileCols = (z) => 2 ** (z + 1)
export const tileRows = (z) => 2 ** z

/** Tile (x = column, y = row) containing lat/lon at level z. */
export function lonLatToTile(z, lonDeg, latDeg) {
  const cols = tileCols(z), rows = tileRows(z)
  const x = Math.floor(((wrapLon(lonDeg) + 180) / 360) * cols)
  const y = Math.floor(((90 - clamp(latDeg, -90, 90)) / 180) * rows)
  return { z, x: clamp(x, 0, cols - 1), y: clamp(y, 0, rows - 1) }
}

/** Geographic bounds of a tile. */
export function tileBounds(z, x, y) {
  const w = 360 / tileCols(z), h = 180 / tileRows(z)
  return { lon0: -180 + x * w, lon1: -180 + (x + 1) * w, lat1: 90 - y * h, lat0: 90 - (y + 1) * h }
}

/** Parent tile at a coarser level, plus where the child sits inside it (offset/scale in 0..1 uv). */
export function ancestorRect(z, x, y, zp) {
  const k = 2 ** (z - zp)
  const xp = Math.floor(x / k), yp = Math.floor(y / k)
  return { z: zp, x: xp, y: yp, ox: (x - xp * k) / k, oy: (y - yp * k) / k, s: 1 / k }
}

export function tileUrl(layer, z, x, y) {
  return layer.url.replace('{z}', z).replace('{y}', y).replace('{x}', x)
}

/** Planetocentric lat/lon (deg) -> point on the unit sphere in scene axes: +Y = north pole, east to the right. */
export function toVec3(latDeg, lonDeg, r = 1) {
  const p = latDeg * D2R, l = lonDeg * D2R
  return [r * Math.cos(p) * Math.cos(l), r * Math.sin(p), -r * Math.cos(p) * Math.sin(l)]
}
export function fromVec3([x, y, z]) {
  const r = Math.hypot(x, y, z) || 1
  return { lat: Math.asin(clamp(y / r, -1, 1)) * R2D, lon: Math.atan2(-z, x) * R2D }
}

/** Great-circle angular distance in degrees. */
export function angDist(a, b) {
  const u = toVec3(a.lat, a.lon), v = toVec3(b.lat, b.lon)
  return Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1)) * R2D
}

/**
 * Which tile level matches the screen: one texel (256 px tile) per screen pixel. `dist` is the camera distance
 * from the globe centre in radii, `heightPx` the canvas height in device pixels, `fovDeg` vertical field of view.
 */
export function pixelsPerRadian(dist, heightPx, fovDeg) {
  return heightPx / (2 * Math.tan((fovDeg * D2R) / 2) * Math.max(dist - 1, 1e-4))
}
export function levelForView(dist, heightPx, fovDeg, maxZ, bias = 0) {
  const ppr = pixelsPerRadian(dist, heightPx, fovDeg)
  const z = Math.ceil(Math.log2((Math.PI * ppr) / 256) + bias)
  return clamp(z, 0, maxZ)
}
/** Closest distance (in radii) at which the finest level still has one texel per `px` screen pixels. */
export function minDistFor(maxZ, heightPx, fovDeg, px = 1) {
  const texelRad = Math.PI / 2 ** maxZ / 256
  return 1 + heightPx / (2 * Math.tan((fovDeg * D2R) / 2) * (px / texelRad))
}

/** Sun direction in scene axes (see toVec3) for a body at `date`; null when the body has no rotation model. */
const BODY_ENUM = {
  mercury: Astronomy.Body.Mercury, venus: Astronomy.Body.Venus, moon: Astronomy.Body.Moon, mars: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter, saturn: Astronomy.Body.Saturn, uranus: Astronomy.Body.Uranus, neptune: Astronomy.Body.Neptune,
  earth: Astronomy.Body.Earth,
}
export function sunDirection(bodyKey, date = new Date()) {
  if (!BODY_ENUM[bodyKey] && bodyKey !== 'titan') return null
  const h = vec(Astronomy.HelioVector(BODY_ENUM[bodyKey] ?? BODY_ENUM.saturn, date))
  const bf = bodyFrameAny(bodyKey, date)([-h[0], -h[1], -h[2]])
  const n = Math.hypot(...bf) || 1
  // body-fixed (x to lon 0, y to lon 90E, z north) -> scene (x, y up, z)
  return [bf[0] / n, bf[2] / n, -bf[1] / n]
}
// astro/site.js only knows Mars, Jupiter and the Moon; the IAU elements exist for the others too.
function bodyFrameAny(bodyKey, date) {
  if (bodyKey === 'mars' || bodyKey === 'moon' || bodyKey === 'jupiter') return bodyFrame(bodyKey, date)
  // Titan: IAU 2015 elements (Archinal et al. 2018), pole in degrees and prime meridian from J2000. astronomy-engine has none.
  const ax = bodyKey === 'titan' ? { ra: 39.4827 / 15, dec: 83.4279, spin: 186.5855 + 22.5769768 * ((date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000) } : Astronomy.RotationAxis(BODY_ENUM[bodyKey], date)
  const a = ax.ra * 15 * D2R, d = ax.dec * D2R, W = mod(ax.spin, 360) * D2R
  const r3 = (t, [x, y, z]) => [Math.cos(t) * x + Math.sin(t) * y, -Math.sin(t) * x + Math.cos(t) * y, z]
  const r1 = (t, [x, y, z]) => [x, Math.cos(t) * y + Math.sin(t) * z, -Math.sin(t) * y + Math.cos(t) * z]
  return (v) => r3(W, r1(Math.PI / 2 - d, r3(Math.PI / 2 + a, v)))
}

/** Sub-solar point (lat, east lon) from a scene-axes sun direction. */
export const subSolar = (sun) => fromVec3(sun)

/**
 * Illustrative lighting for the tidally locked moons (Io, Europa), which have no rotation model here:
 * the sub-solar longitude sweeps once per orbit, starting at the J2000 epoch. Labelled "approximate" in the UI.
 */
export function approxMoonSun(periodDays, date = new Date()) {
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000
  const lon = -mod((days / periodDays) * 360, 360)
  return toVec3(0, lon)
}

/** Local solar time (0..24 h on that world's own clock) at a lon given the sub-solar longitude. */
export const localSolarHours = (lonDeg, subLonDeg) => mod(12 + wrapLon(lonDeg - subLonDeg) / 15, 24)

/**
 * J2000 equatorial -> scene axes for a world at `date`, as a function. Used to place the star field so it agrees
 * with the Sun and the globe. Moons without a rotation model of their own borrow their planet's frame.
 */
export function sceneFrame(bodyKey, date = new Date()) {
  const key = BODY_ENUM[bodyKey] || bodyKey === 'titan' ? bodyKey : 'jupiter'
  const f = bodyFrameAny(key, date)
  return (v) => { const b = f(v); return [b[0], b[2], -b[1]] }
}
