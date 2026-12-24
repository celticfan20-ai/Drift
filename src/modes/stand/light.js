// Sunlight, sky colour and night light for each solid world, from the Sun's height. Pure functions (light.test.js).
// Output is display-linear and already exposed, in the form view/SkyViewer.js and MarsGround.setLight() take.
import { lutElev, lutPhi } from '../view/marsSky.js'

const W = 96, H = 64, D2R = Math.PI / 180
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lin = (r, g, b) => [r, g, b].map((v) => (v / 255) ** 2.2)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

const flat = (f) => { const lut = new Float32Array(W * H * 4); for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) { lut.set(f(lutElev(i), lutPhi(j)), (i * W + j) * 4); lut[(i * W + j) * 4 + 3] = 1 } return lut }
const BLACK = {} // the airless sky is the same table all day: keep one of each

/**
 * Airless worlds: black sky, sunlight that is full strength until the Sun touches the ground, and a little light bounced
 * from the ground itself in the shadows. k: exposure for this ground. half: the Sun's angular radius in degrees.
 * cover: share of the Sun hidden by a neighbour (an eclipse). glow: { dir, color, level } light from Earth or Jupiter.
 */
export function airlessLight(alt, { k, half = 0.27, cover = 0, bounce = 0.028, glow = null, sunTint = [1, 0.985, 0.96], ambTint = [1, 1, 1] }) {
  const up = smooth(-half, half, alt) * (1 - cover)
  // the eye adapts to a low Sun, but not all the way
  const e = k * Math.max(0.05, Math.sin(Math.max(alt, 0) * D2R)) ** -0.42
  const face = sunTint.map((c) => c * e * up)
  const amb = bounce * k * up * (0.5 + 0.5 * Math.min(1, Math.max(0, alt) / 25))
  const night = 1 - smooth(-1.2, 1.2, alt) * (1 - smooth(0.9, 1, cover))
  const lut = (BLACK.t ??= flat(() => [0.00012, 0.00013, 0.00018]))
  return {
    alt, lut, w: W, h: H, face, groundAmbient: ambTint.map((c) => c * amb), groundDirect: face, night: night * (glow ? 0.62 + 0.75 * glow.level : 0.8) * (1 - 0.45 * smooth(0.9, 1, cover)),
    nightDir: glow && glow.up > 0.02 ? glow.dir : [-0.55, 0.62, 0.35], nightTint: glow?.color, sunColor: [1, 1, 1], up, limMag: up > 0.02 ? -3.6 : 6.4 - 1.6 * (glow?.level ?? 0),
  }
}

/** Worlds under a deep haze: the whole sky is the lamp. c: { zenith, horizon, floor (sRGB), glow: how much brighter toward the Sun, wide, k }. */
export function hazeLight(alt, c) {
  const day = smooth(c.dark ?? -12, c.full ?? 38, alt) ** 0.8, night = 1 - smooth(-9, 7, alt)
  const Z = lin(...c.zenith), HZ = lin(...c.horizon), F = lin(...c.floor), s = [Math.cos(alt * D2R), Math.sin(alt * D2R)]
  const lut = flat((el, phi) => {
    const e = el * D2R, cosT = Math.cos(e) * Math.cos(phi) * s[0] + Math.sin(e) * s[1], ang = Math.acos(Math.min(1, Math.max(-1, cosT))) / D2R
    const base = mix(HZ, Z, smooth(0, c.bank ?? 45, el)), g = 1 + c.glow * Math.exp(-((ang / c.wide) ** 2))
    return base.map((v, i) => v * g * (0.06 + 0.94 * day) * day ** 0.15 + F[i] * (1 - day))
  })
  const amb = mix(HZ, Z, 0.6).map((v) => v * c.k * day)
  return { alt, lut, w: W, h: H, face: [0, 0, 0], groundAmbient: amb, groundDirect: [0, 0, 0], night: night, diffuse: true, nightDir: [-0.2, 0.95, 0.2], sunColor: [1, 1, 1], up: 0, limMag: -9 }
}
export const HAZE = {
  // Venera 13 and 14 measured the light: blue is almost gone at the ground, so everything is orange (colours by eye from the calibrated pictures)
  venus: { zenith: [214, 142, 60], horizon: [232, 168, 84], floor: [58, 35, 16], glow: 0.05, wide: 60, k: 9.5, bank: 30 },
  // Huygens DISR: an even orange-tan sky, a little brighter round the Sun's place, which itself is a faint smudge at best
  titan: { zenith: [204, 148, 78], horizon: [178, 126, 66], floor: [54, 37, 20], glow: 0.26, wide: 34, k: 9.0, bank: 40 },
}

/**
 * The air above a giant planet's cloud tops: scattered light in the planet's own colour, a glow round the Sun, twilight.
 * c: { zenith, horizon, warm (low Sun), floor (night), bank, wide, glow, k }. The Sun is weak out there; the eye adapts, which `k` stands for.
 */
export function gasLight(alt, c) {
  const Z = lin(...c.zenith), HZ = lin(...c.horizon), W0 = lin(...c.warm), F = lin(...c.floor)
  const day = smooth(-11, 24, alt) ** 0.55, night = 1 - smooth(-8, -1, alt), low = 1 - smooth(3, 28, alt), up = smooth(-0.8, 0.4, alt)
  const s = [Math.cos(alt * D2R), Math.sin(alt * D2R)]
  const lut = flat((el, phi) => {
    const e = el * D2R, ang = Math.acos(Math.min(1, Math.max(-1, Math.cos(e) * Math.cos(phi) * s[0] + Math.sin(e) * s[1]))) / D2R
    const base = mix(HZ, Z, smooth(0, c.bank, el) ** 0.75), toward = 0.5 + 0.5 * Math.cos(phi)
    const g = c.glow * (Math.exp(-ang / c.wide) + 0.35 * Math.exp(-((ang / (c.wide * 2.6)) ** 2))) * (0.25 + 0.75 * smooth(-7, 2, alt))
    const band = low * Math.exp(-el / 9) * toward ** 2 * 0.55 * smooth(-13, 0, alt)
    return base.map((v, i) => (v * (0.86 + 0.14 * toward * low + 0.14 * (1 - low)) + W0[i] * (g + band)) * c.e * day * (1 - 0.97 * night) + F[i] * night * (1.25 - 0.5 * smooth(0, 60, el)))
  })
  const sun = mix(W0, [1, 1, 1], 1 - low * 0.9), direct = sun.map((v) => v * c.k * smooth(-2.6, 1.2, alt) * (0.62 + 0.38 * smooth(0, 30, alt)))
  const amb = mix(HZ, Z, 0.35).map((v) => v * c.k * 0.42 * day * (1 - night))
  return { alt, lut, w: W, h: H, face: direct, groundAmbient: amb, groundDirect: direct, night, sunColor: sun.map((v) => v * 1.5), up, limMag: alt > -7 ? -9 : 3.9 }
}
export const GAS = {
  saturn: { zenith: [186, 176, 150], horizon: [246, 226, 184], warm: [255, 229, 186], floor: [30, 28, 27], bank: 38, wide: 11, glow: 0.62, k: 3.4, e: 1.6 },
  uranus: { zenith: [104, 192, 208], horizon: [184, 232, 236], warm: [240, 250, 236], floor: [16, 27, 32], bank: 48, wide: 14, glow: 0.45, k: 2.5, e: 1.5 },
  neptune: { zenith: [38, 92, 166], horizon: [136, 192, 226], warm: [250, 242, 226], floor: [11, 19, 34], bank: 42, wide: 11, glow: 0.55, k: 2.5, e: 1.3 },
}
