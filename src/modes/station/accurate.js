// "Accurate" colours for the painted Station: everything the shader needs for one Sun elevation.
// The physics is in src/lib/astro/skycolor.js; reasoning and sources are in docs/COLOR_SCIENCE.md.
import { sunLight, skyIrradiance, skyRadiance, exposureFor, luminance } from '../../lib/astro/skycolor.js'

// Cloud colours as sRGB 0..255, sampled from the Cassini map PIA07782 (public/globe/jupiter-color.webp), latitudes
// within 35 degrees of the equator, mean colour of a brightness band (percentiles of the pixels).
export const CLOUDS = {
  brown: [143, 113, 85],   // darkest 0-4 %: brownish-red belt material
  ochre: [159, 138, 116],  // 12-18 %
  tan: [172, 161, 147],    // 32-40 %
  cream: [186, 186, 183],  // 55-62 %: zones
  white: [212, 224, 231],  // brightest 97-99.8 %: fresh ammonia towers
}
export const toLinear = (c) => c.map((v) => (v / 255) ** 2.2)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** 0 by day and at sunset, 1 once the Sun is well down and the view switches to the exposure-adapted one. */
export const nightAmount = (el) => 1 - smooth(-5, -1, el)

/** Light on the clouds (linear, already exposed) and the colour of the Sun's disc. */
export function cloudLight(el) {
  const e = exposureFor(el)
  const sun = sunLight(el)
  // cloud towers show their sides to a low Sun, so the direct term falls off much less than on flat ground
  const face = 0.72 + 0.28 * Math.max(0, Math.sin((el * Math.PI) / 180))
  const direct = sun.map((v) => v * e * face)
  // shadows: skylight, cool blue-grey, plus some light bounced between neighbouring clouds
  const up = skyRadiance(60, el, 120)
  const chroma = up.map((v) => 0.75 * (v / Math.max(luminance(up), 1e-12)) + 0.25)
  const level = 2.2 * luminance(skyIrradiance(el)) * e + 0.13 * luminance(direct)
  const ambient = chroma.map((c) => c * level)
  const mx = Math.max(...sun, 1e-12)
  return { direct, ambient, disc: sun.map((v) => v / mx) }
}

/** Radius of a moon in painting heights (the view is about 64 degrees tall): real angular size, enlarged 4.5 times. */
export const MOON_SCALE = 4.5
export const moonRadius = (angRadiusDeg) => (angRadiusDeg / 64) * MOON_SCALE
/** The Sun at its true size. */
export const sunRadius = (angRadiusDeg) => angRadiusDeg / 64
