// Physically based colour for the sky above Jupiter's ammonia clouds. Pure functions, tested in skycolor.test.js.
// All colours are LINEAR sRGB unless a name says otherwise. Reasoning and sources: docs/COLOR_SCIENCE.md.
//
// Model: sunlight (5772 K blackbody) is scattered once by H2/He (Rayleigh, 1/wavelength^4) and by a thin
// ammonia-ice haze (grey, forward-peaked), with a small isotropic term standing in for multiple scattering.
// The atmosphere is spherical only through the airmass formula and the planet's shadow after sunset.

export const SUN_K = 5772
export const SUN_AT_JUPITER = 1 / 5.2 ** 2 // about 1/27 of the sunlight at Earth
const R_KM = 71000        // Jupiter radius near 7.5 N
const H_GAS = 27          // km, pressure scale height
const H_HAZE = 8          // km, haze layer scale height (estimate)
export const ALT_BAR = Math.exp(-20 / H_GAS) // pressure at the Station's 20 km above the 1-bar level
export const HAZE_TAU = 0.012 // vertical optical depth of the ammonia-ice haze above the Station (estimate)
const PI = Math.PI, D2R = PI / 180

// ---- spectrum -> colour -----------------------------------------------------------------------------------
/** Planck spectral radiance (arbitrary units), wavelength in nm. */
export const planck = (nm, T) => { const l = nm * 1e-9; return 1 / (l ** 5 * (Math.exp(1.4387769e-2 / (l * T)) - 1)) }
const lobe = (x, mu, s1, s2) => { const t = (x - mu) / (x < mu ? s1 : s2); return Math.exp(-0.5 * t * t) }
/** CIE 1931 2-degree colour matching functions, multi-lobe fit of Wyman, Sloan and Shirley (2013). */
export const cie = (nm) => [
  1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
  0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
  1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
]
export const xyzToLinear = ([x, y, z]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.2040 * y + 1.0570 * z,
]
export const encodeSRGB = (c) => c.map((v) => { const u = Math.min(1, Math.max(0, v)); return u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055 })

const BANDS = []
for (let nm = 390; nm <= 730; nm += 10) BANDS.push(nm)
const CMF = BANDS.map(cie)
const Y_NORM = BANDS.reduce((a, nm, i) => a + planck(nm, SUN_K) * CMF[i][1], 0)
/** Sunlight per band, scaled so that unattenuated sunlight at Earth has luminance Y = 1. */
const SUN = BANDS.map((nm) => planck(nm, SUN_K) / Y_NORM)
const spectrumToLinear = (spec) => {
  let x = 0, y = 0, z = 0
  for (let i = 0; i < BANDS.length; i++) { x += spec[i] * CMF[i][0]; y += spec[i] * CMF[i][1]; z += spec[i] * CMF[i][2] }
  return xyzToLinear([x, y, z]).map((v) => Math.max(0, v))
}

/** Colour of a blackbody at T kelvin as sRGB 0..1, brightest channel = 1. */
export function blackbodySRGB(T) {
  let x = 0, y = 0, z = 0
  for (let nm = 380; nm <= 780; nm += 5) { const p = planck(nm, T), c = cie(nm); x += p * c[0]; y += p * c[1]; z += p * c[2] }
  const rgb = xyzToLinear([x, y, z]).map((v) => Math.max(0, v))
  const m = Math.max(...rgb)
  return encodeSRGB(rgb.map((v) => v / m))
}

// ---- atmosphere -------------------------------------------------------------------------------------------
/** Rayleigh cross-section (m^2) of a gas with refractivity n-1 at 0 C, 1 atm. */
const sigma = (nMinus1, nm) => { const N = 2.687e25, n2 = 2 * nMinus1 + nMinus1 ** 2; return (8 * PI ** 3 * n2 ** 2) / (3 * (nm * 1e-9) ** 4 * N ** 2) }
/** Vertical Rayleigh optical depth above a pressure level (bar) in an 86 % H2, 14 % He atmosphere. */
export function rayleighDepth(nm, pressureBar = ALT_BAR) {
  const column = (pressureBar * 1e5) / (2.22 * 1.6605e-27 * 24.8) // molecules per m^2
  return column * (0.86 * sigma(1.39e-4, nm) + 0.14 * sigma(3.5e-5, nm))
}
const TAU_R = BANDS.map((nm) => rayleighDepth(nm))

/** Path length through a layer of scale height H, in units of the vertical path (1 overhead, about 64 at the horizon). */
export function airmass(elDeg, H = H_GAS) {
  const s = Math.sin(Math.max(0, elDeg) * D2R), mh = Math.sqrt((PI * R_KM) / (2 * H))
  return 2 / (s + Math.sqrt(s * s + 4 / (mh * mh)))
}
/** Share of the sunlit atmosphere left above the planet's shadow when the Sun is below the horizon. */
export const shadowFactor = (elDeg, H = H_GAS) => (elDeg >= 0 ? 1 : Math.exp(-(R_KM * (1 / Math.cos(elDeg * D2R) - 1)) / H))

/** Direct sunlight reaching the Station, linear sRGB, in units of unattenuated sunlight at Earth. */
export function sunLight(elDeg) {
  const m = airmass(elDeg), mh = airmass(elDeg, H_HAZE), shade = shadowFactor(elDeg)
  return spectrumToLinear(SUN.map((f, i) => f * SUN_AT_JUPITER * shade * Math.exp(-TAU_R[i] * m - HAZE_TAU * mh)))
}

const HG = 0.72
const phaseR = (c) => 0.75 * (1 + c * c)
const phaseH = (c) => (1 - HG * HG) / (1 + HG * HG - 2 * HG * c) ** 1.5
const MULTI = 0.25 // isotropic share standing in for multiple scattering
const TWILIGHT = [0.55, 0.70, 1.0] // blue-grey light scattered more than once after sunset

/** Sky radiance for a view elevation and azimuth away from the Sun (degrees), linear sRGB. */
export function skyRadiance(viewEl, sunEl, azFromSun = 180) {
  const v = viewEl * D2R, s = sunEl * D2R
  const cosT = Math.max(-1, Math.min(1, Math.sin(v) * Math.sin(s) + Math.cos(v) * Math.cos(s) * Math.cos(azFromSun * D2R)))
  const pr = phaseR(cosT), ph = phaseH(cosT)
  const mvr = airmass(viewEl), mvh = airmass(viewEl, H_HAZE), msr = airmass(sunEl), msh = airmass(sunEl, H_HAZE)
  const shade = shadowFactor(sunEl)
  const spec = SUN.map((f, i) => {
    const tr = TAU_R[i], th = HAZE_TAU, tau = tr + th
    const mv = (tr * mvr + th * mvh) / tau, ms = (tr * msr + th * msh) / tau
    const path = Math.abs(mv - ms) < 1e-3 ? tau * mv * Math.exp(-tau * mv) : (mv / (mv - ms)) * (Math.exp(-tau * ms) - Math.exp(-tau * mv))
    const phase = (tr * pr + th * ph) / tau
    const multi = MULTI * (1 - Math.exp(-tau * mv)) * Math.exp(-tau * Math.min(ms, 4))
    return (f * SUN_AT_JUPITER * shade * (phase * path + multi)) / (4 * PI)
  })
  const out = spectrumToLinear(spec)
  if (sunEl >= 2) return out
  const k = 4e-6 * Math.min(1, (2 - sunEl) / 2) * Math.exp(Math.min(0, sunEl) / 2.5)
  const mix = out.map((c, i) => c + k * TWILIGHT[i])
  // leftover red light plus blue-grey twilight can average to a faint violet: keep green at least at the lower of the two
  mix[1] = Math.max(mix[1], Math.min(mix[0], mix[2]))
  return mix
}

export const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

/** Sky light falling on a flat surface, linear sRGB (same units as sunLight). */
export function skyIrradiance(sunEl) {
  const out = [0, 0, 0]
  const els = [10, 30, 55, 80], azs = [0, 60, 120, 180]
  let w = 0
  for (const el of els) {
    const k = Math.sin(el * D2R) * Math.cos(el * D2R)
    for (const az of azs) { const c = skyRadiance(el, sunEl, az); for (let i = 0; i < 3; i++) out[i] += c[i] * k; w += k }
  }
  return out.map((v) => (v / w) * PI)
}

/** Eye adaptation: partial, so a low Sun still looks dimmer than noon. The 1/27 sunlight is absorbed here. */
export function exposureFor(sunEl) {
  const sun = luminance(sunLight(sunEl)) * Math.max(0.3, Math.sin(Math.max(0, sunEl) * D2R))
  const lit = sun + luminance(skyIrradiance(sunEl))
  const ref = SUN_AT_JUPITER
  return (0.95 / ref) * Math.min(10, (Math.max(lit, 1e-9) / ref) ** -0.5)
}

/** Roll off highlights without changing the hue: scale all channels together. */
export function tone(c) {
  const m = Math.max(...c)
  if (m <= 0.8) return c.slice()
  const k = (0.8 + 0.2 * (1 - Math.exp(-(m - 0.8) / 0.2))) / m
  return c.map((v) => v * k)
}
/**
 * How the sky is shown. There is so little gas above the Station that, on the same exposure as the sunlit clouds,
 * the upper sky would be a near-black navy. Brightness is compressed (square root), as the eye does when it looks
 * into a dark part of a scene; the colour is left exactly as the model gives it. (Artistic licence, see the doc.)
 */
export function displaySky(exposed) {
  const Y = luminance(exposed)
  if (Y <= 0) return [0, 0, 0]
  const k = (2.3 * Math.sqrt(Y)) / Y
  return tone(exposed.map((v) => v * k))
}
/** The sky as it is put on screen (linear sRGB, 0..1). */
export const skyShown = (viewEl, sunEl, az, e = exposureFor(sunEl)) => displaySky(skyRadiance(viewEl, sunEl, az).map((v) => v * e))

export const LUT_W = 32, LUT_H = 48
export const lutElev = (i) => 90 * (i / (LUT_H - 1)) ** 2
export const lutAz = (j) => 180 * (j / (LUT_W - 1)) ** 2
/** The sky for one Sun elevation: displayable linear RGBA, row = view elevation, column = azimuth from the Sun. */
export function skyTable(sunEl) {
  const e = exposureFor(sunEl), data = new Float32Array(LUT_W * LUT_H * 4)
  for (let i = 0; i < LUT_H; i++) {
    for (let j = 0; j < LUT_W; j++) {
      data.set([...skyShown(lutElev(i), sunEl, lutAz(j), e), 1], (i * LUT_W + j) * 4)
    }
  }
  return data
}
