// Jupiter-ish parameters for takram's precomputed (Bruneton) atmosphere.
// The library hard-codes Earth in shader *constants* only for the LUT size; every physical
// quantity below comes from AtmosphereParameters, so we can re-run the precompute with ours.
//
// Units match the library: coefficients per km, heights in km (expScale is per km).
// We keep the planet radius at Earth's value (6360 km) on purpose: the LUT parameterisation and
// float precision assume it, and over the ~100 km we look at, a 70,000 km radius vs 6,360 km only
// changes horizon curvature (Drift's own shader fakes the true curvature separately).
import { Color, Vector3 } from 'three'
import { AtmosphereParameters, DensityProfileLayer } from '@takram/three-atmosphere'

// Sunlight at Jupiter is 1/27 of Earth's (5.2 AU -> 1/5.2^2). 1.474/1.8504/1.91198 is the
// library's Earth top-of-atmosphere RGB irradiance.
export const SUN_DIM = 1 / 27.04
export const SUN_ANGULAR_RADIUS = 0.00089 // rad: the Sun is ~0.1 deg across from Jupiter (0.533 / 5.2)

export function makeJupiterAtmosphere() {
  const H = 27 // km, approximate scale height of Jupiter's upper atmosphere near the 1 bar level
  const expScale = -1 / H
  return new AtmosphereParameters({
    solarIrradiance: new Vector3(1.474, 1.8504, 1.91198).multiplyScalar(SUN_DIM),
    sunAngularRadius: SUN_ANGULAR_RADIUS,
    bottomRadius: 6378137, // = WGS84 equatorial radius (see JupiterLab R)
    topRadius: 6378137 + 170000, // ~6 scale heights of air above the deck
    // H2/He gas: Rayleigh scattering ~0.4x of Earth's per unit column at the 1 bar level
    // (more molecules per m^3, but each scatters ~4x less). Same lambda^-4 shape as Earth.
    rayleighDensity: [new DensityProfileLayer(0, 0, 0, 0, 0), new DensityProfileLayer(0, 1, expScale, 0, 0)],
    rayleighScattering: new Vector3(0.00232, 0.00542, 0.01324),
    // Chromophore-tinted haze: scatters a bit, absorbs blue (tan/amber), forward-peaked.
    mieDensity: [new DensityProfileLayer(0, 0, 0, 0, 0), new DensityProfileLayer(0, 1, -1 / 14, 0, 0)],
    mieScattering: new Vector3(0.0046, 0.0041, 0.0031),
    mieExtinction: new Vector3(0.0056, 0.0053, 0.0049),
    miePhaseFunctionG: 0.75,
    // Methane absorbs red/orange light (619, 727, 889 nm bands) and leaves the sky bluer.
    // Reuse the library's ozone-like slot, but as a smooth exponential layer.
    absorptionDensity: [new DensityProfileLayer(0, 0, 0, 0, 0), new DensityProfileLayer(0, 1, expScale, 0, 0)],
    absorptionExtinction: new Vector3(0.0016, 0.00045, 0.00008),
    groundAlbedo: new Color(0.55, 0.45, 0.34), // the cream/ochre cloud deck below
  })
}
