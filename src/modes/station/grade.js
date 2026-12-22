// Time of day for the painted Station, driven only by the real Sun elevation (degrees).
// Also where the Sun and the moons sit in the picture. Pure functions, tested in grade.test.js.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// Palette at key elevations; in between they cross-fade. shadow / light are the ends of the painting's tones,
// top / hor the sky gradient, rim the edge light on the clouds, sun the colour of the disc.
export const KEYS = [
  { el: -13, name: 'night', shadow: [0.060, 0.052, 0.140], top: [0.105, 0.115, 0.290], hor: [0.215, 0.190, 0.420], light: [0.580, 0.640, 0.950], rim: [0.45, 0.55, 1.00], rimK: 0.75, sun: [1.0, 0.45, 0.45], night: 1 },
  { el: -7, name: 'twilight', shadow: [0.075, 0.042, 0.150], top: [0.135, 0.095, 0.330], hor: [0.440, 0.185, 0.500], light: [0.760, 0.470, 0.780], rim: [0.90, 0.40, 0.85], rimK: 0.7, sun: [1.0, 0.45, 0.45], night: 0.45 },
  { el: 0.9, name: 'sunset', shadow: [0.150, 0.045, 0.190], top: [0.330, 0.120, 0.480], hor: [0.880, 0.180, 0.500], light: [1.000, 0.600, 0.620], rim: [1.00, 0.38, 0.58], rimK: 1.0, sun: [1.0, 0.56, 0.42], night: 0 },
  { el: 9.5, name: 'golden', shadow: [0.250, 0.085, 0.090], top: [0.640, 0.290, 0.320], hor: [1.000, 0.450, 0.110], light: [1.000, 0.760, 0.440], rim: [1.00, 0.55, 0.20], rimK: 1.25, sun: [1.0, 0.74, 0.38], night: 0 },
  { el: 34, name: 'day', shadow: [0.400, 0.285, 0.165], top: [0.800, 0.610, 0.270], hor: [1.000, 0.820, 0.420], light: [1.000, 0.900, 0.580], rim: [1.00, 0.90, 0.58], rimK: 0.6, sun: [1.0, 0.93, 0.62], night: 0 },
]
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t)

export function gradeFor(el) {
  let i = 0
  while (i < KEYS.length - 2 && el > KEYS[i + 1].el) i++
  const a = KEYS[i], b = KEYS[i + 1], t = smooth(a.el, b.el, el)
  const out = { name: t < 0.5 ? a.name : b.name }
  for (const k of ['shadow', 'top', 'hor', 'light', 'rim', 'rimK', 'sun', 'night']) out[k] = mix(a[k], b[k], t)
  return out
}

/** Screen height of the horizon in the painting, 0 = top. */
export const HORIZON_V = 0.745
/** The Sun's height in the picture from its elevation: on the horizon at 0, high by day, under the deck after sunset. */
export function sunV(el) {
  const s = Math.sin(el * Math.PI / 180)
  return s >= 0 ? HORIZON_V - 0.6 * s ** 0.75 : HORIZON_V - s * 0.8
}
export const sunAmount = (el) => smooth(-3.5, 0.3, el)

/**
 * The moons to draw: Io, Europa and Ganymede that are above the horizon and in sunlight. Height follows the real
 * elevation. Left-right is squeezed into the frame from the real azimuth (270 = straight ahead, the sunset side),
 * because a phone shows too little of the sky to place them truly. Size is enlarged so they can be seen.
 */
export function moonsInView(moons) {
  return moons
    .filter((m) => m.id !== 'callisto' && m.el > 0.5 && !m.eclipsedByJupiter)
    .map((m) => ({
      id: m.id,
      x: 0.5 - 0.34 * Math.sin((m.az - 270) * Math.PI / 180),
      y: Math.max(0.15, HORIZON_V - 0.04 - 0.6 * Math.sin(m.el * Math.PI / 180)),
      r: 0.011 + 0.012 * Math.min(1, (m.angRadiusDeg * 2) / 0.5),
      phase: m.phase,
      color: m.color,
    }))
}
