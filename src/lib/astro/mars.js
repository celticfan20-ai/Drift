import * as Astronomy from 'astronomy-engine'

/**
 * Mars time, using the Mars24 algorithm of Allison & McEwen (2000), as used by
 * NASA GISS (https://www.giss.nasa.gov/tools/mars24/help/algorithm.html):
 *
 *   JD_TT = JD_UT + (TT − UTC) / 86400
 *   MSD   = (JD_TT − 2451549.5) / 1.0274912517 + 44796.0 − 0.0009626   (Mars Sol Date)
 *   MTC   = 24 h × frac(MSD)                                          (Coordinated Mars Time, Airy-0 clock)
 *   LMST  = MTC − Λ(west)/15 = MTC + Λ(east)/15                        (Local Mean Solar Time)
 *
 * Longitudes are IAU planetocentric east longitudes.
 */
export const MARS_SOL_DAYS = 1.0274912517 // Earth days in one mean solar day on Mars (88 775.244 s)

export const MARS_SITES = {
  jezero: {
    key: 'jezero',
    name: 'Jezero Crater',
    rover: 'Perseverance',
    lat: 18.4446,
    lonEast: 77.4509, // Mars 2020 landing site (NASA/JPL)
    // Perseverance touchdown 18 Feb 2021, spacecraft event time ≈ 20:43:38 UTC (Earth-received 20:55 UTC minus
    // 11 m 22 s light time), NASA press kit: 3:53 p.m. local mean solar time. Landing sol = sol 0.
    landing: new Date(Date.UTC(2021, 1, 18, 20, 43, 38)),
  },
  gale: {
    key: 'gale',
    name: 'Gale Crater',
    rover: 'Curiosity',
    lat: -4.5895,
    lonEast: 137.4417, // MSL landing site "Bradbury Landing" (NASA/JPL)
    // Curiosity touchdown 6 Aug 2012 05:17:57 UTC spacecraft event time = 15:03 local mean solar time
    // (NASA PDS MARS_SCIENCE_LABORATORY.CAT). Landing sol = sol 0.
    landing: new Date(Date.UTC(2012, 7, 6, 5, 17, 57)),
  },
}

/** Mars Sol Date: continuous count of Mars days at the prime meridian. */
export function marsSolDate(date = new Date()) {
  const jdTT = 2451545.0 + Astronomy.MakeTime(date).tt // astronomy-engine: tt = days since J2000 (TT)
  return (jdTT - 2451549.5) / MARS_SOL_DAYS + 44796.0 - 0.0009626
}

/** Local mean solar time-of-day at a site, as hours 0..24, plus the site's mission sol. */
function siteSolarDate(site, date) {
  return marsSolDate(date) + site.lonEast / 360
}

export function marsLocalTime(siteKey, date = new Date()) {
  const site = typeof siteKey === 'string' ? MARS_SITES[siteKey] : siteKey
  if (!site) throw new Error(`Unknown Mars site: ${siteKey}`)
  const sd = siteSolarDate(site, date)
  const hoursFloat = (sd - Math.floor(sd)) * 24
  const h = Math.floor(hoursFloat)
  const m = Math.floor((hoursFloat - h) * 60)
  const s = Math.floor(((hoursFloat - h) * 60 - m) * 60)
  // Mission sol: sol 0 is the landing sol; sols turn over at local mean midnight.
  const sol = Math.floor(sd) - Math.floor(siteSolarDate(site, site.landing))
  const h12 = ((h + 11) % 12) + 1
  return {
    site: site.name,
    rover: site.rover,
    hours: h, minutes: m, seconds: s, hours12: h12,
    hoursFloat,
    sol,
    text24: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    text12: `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`,
    isDaylight: hoursFloat >= 6 && hoursFloat < 18, // rough: local mean time, sun near the equator
  }
}

export const marsSol = (siteKey, date = new Date()) => marsLocalTime(siteKey, date).sol

/**
 * Areocentric solar longitude Ls (degrees, 0 = northern spring equinox, 90 = northern summer solstice, 180 = autumn,
 * 270 = southern summer solstice), from the Mars24 algorithm (Allison & McEwen 2000, GISS):
 *   M = 19.3871° + 0.52402073° · ΔT          mean anomaly,   ΔT = JD_TT − 2451545.0
 *   α_FMS = 270.3863° + 0.52403840° · ΔT     fictitious mean Sun
 *   ν − M = equation of centre (5 terms) + planetary perturbations Σ A_i cos(0.985626° ΔT/τ_i + φ_i)
 *   Ls = α_FMS + (ν − M)
 */
const LS_PBS = [
  [0.0071, 2.2353, 49.409], [0.0057, 2.7543, 168.173], [0.0039, 1.1177, 191.837], [0.0037, 15.7866, 21.736],
  [0.0021, 2.1354, 15.704], [0.0020, 2.4694, 95.528], [0.0018, 32.8493, 49.095],
]
export function marsLs(date = new Date()) {
  const dT = Astronomy.MakeTime(date).tt // days since J2000 (TT)
  const D2R = Math.PI / 180
  const M = (19.3871 + 0.52402073 * dT) * D2R
  const aFms = 270.3863 + 0.52403840 * dT
  let pbs = 0
  for (const [A, tau, phi] of LS_PBS) pbs += A * Math.cos((0.985626 * dT / tau + phi) * D2R)
  const eoc = (10.691 + 3.0e-7 * dT) * Math.sin(M) + 0.623 * Math.sin(2 * M) + 0.050 * Math.sin(3 * M)
    + 0.005 * Math.sin(4 * M) + 0.0005 * Math.sin(5 * M) + pbs
  return (((aFms + eoc) % 360) + 360) % 360
}
