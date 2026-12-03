// Mars clock and Earth–Mars distance.
//
// Local time follows the Mars24 algorithm (Allison & McEwen 2000, NASA GISS):
//   https://www.giss.nasa.gov/tools/mars24/help/algorithm.html
// The small planetary-perturber terms (a few hundredths of a degree, under
// a minute of clock time) are left out.
//
// Distance uses JPL's approximate Keplerian elements for 1800–2050
// (E. M. Standish, "Keplerian Elements for Approximate Positions of the
// Major Planets"). Good to roughly 0.01 AU, plenty for "about X million km".

const RAD = Math.PI / 180
const sin = (d) => Math.sin(d * RAD)

export function julianDate(date) {
  return date.getTime() / 86400000 + 2440587.5
}

// Seconds that Terrestrial Time runs ahead of UTC (37 s TAI−UTC + 32.184 s).
const TT_MINUS_UTC = 37 + 32.184

export function marsTime(date, eastLongitudeDeg) {
  const jdTT = julianDate(date) + TT_MINUS_UTC / 86400
  const dt = jdTT - 2451545.0
  const M = 19.3871 + 0.52402073 * dt // mean anomaly, degrees
  const fms = 270.3871 + 0.524038496 * dt // fictitious mean sun
  const nu =
    (10.691 + 3.0e-7 * dt) * sin(M) + 0.623 * sin(2 * M) + 0.05 * sin(3 * M) + 0.005 * sin(4 * M) + 0.0005 * sin(5 * M)
  const Ls = (((fms + nu) % 360) + 360) % 360 // areocentric solar longitude
  const eot = 2.861 * sin(2 * Ls) - 0.071 * sin(4 * Ls) + 0.002 * sin(6 * Ls) - nu // degrees
  const mtc = (24 * ((jdTT - 2451549.5) / 1.0274912517 + 44796.0 - 0.0009626)) % 24 // Mars coordinated time, h
  const west = 360 - eastLongitudeDeg
  const lmst = (((mtc - (west * 24) / 360) % 24) + 24) % 24
  const ltst = (((lmst + (eot * 24) / 360) % 24) + 24) % 24
  return { ltst, lmst, Ls }
}

export function formatClock(hours) {
  const total = Math.floor(hours * 60 + 1e-6)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// "Dawn", "Morning", ... for a local true solar time in hours.
export function dayPart(h) {
  if (h < 4.5 || h >= 20.5) return 'Night'
  if (h < 7) return 'Dawn'
  if (h < 11) return 'Morning'
  if (h < 14) return 'Midday'
  if (h < 17.5) return 'Afternoon'
  return 'Dusk'
}

// Standish elements: [a, a', e, e', I, I', L, L', varpi, varpi', Omega, Omega'] (AU, deg, per Julian century)
const EARTH = [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0]
const MARS = [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343]

function heliocentric(el, T) {
  const a = el[0] + el[1] * T
  const e = el[2] + el[3] * T
  const I = el[4] + el[5] * T
  const L = el[6] + el[7] * T
  const wbar = el[8] + el[9] * T
  const Om = el[10] + el[11] * T
  const w = wbar - Om
  let M = (((L - wbar) % 360) + 540) % 360 - 180
  let E = M + (e / RAD) * sin(M)
  for (let i = 0; i < 8; i++) {
    E += (M - (E - (e / RAD) * sin(E))) / (1 - e * Math.cos(E * RAD))
  }
  const xp = a * (Math.cos(E * RAD) - e)
  const yp = a * Math.sqrt(1 - e * e) * sin(E)
  const cw = Math.cos(w * RAD), sw = sin(w), cO = Math.cos(Om * RAD), sO = sin(Om), cI = Math.cos(I * RAD), sI = sin(I)
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ]
}

export const AU_KM = 149597870.7
export const LIGHT_SECONDS_PER_AU = 499.004784

export function earthMarsDistanceAU(date) {
  const T = (julianDate(date) - 2451545.0) / 36525
  const e = heliocentric(EARTH, T)
  const m = heliocentric(MARS, T)
  return Math.hypot(e[0] - m[0], e[1] - m[1], e[2] - m[2])
}
