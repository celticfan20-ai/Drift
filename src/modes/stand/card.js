// The card shown when something in the sky is tapped, for worlds other than Mars.
import { describeObject, formatSpan } from '../../lib/astro/objectinfo.js'

const AU = 149597870.7, C = 299792.458
const nf = (v) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v)
const far = (km) => (km > 2e6 ? `${nf(Math.round(km / 1e6))} million km` : `${nf(Math.round(km / 100) * 100)} km`)
const deg = (d) => (d >= 1 ? `${d.toFixed(1)}°` : `${(d * 60).toFixed(0)} arcminutes`)
const WHAT = {
  earth: 'Home.', jupiter: 'The giant of the Solar System, a ball of gas 11 times wider than Earth.', saturn: 'The ringed gas giant.', venus: 'A planet wrapped in bright cloud.',
  mercury: 'The smallest planet, and the closest to the Sun.', mars: 'The red planet.', io: 'The volcano moon.', europa: 'An icy moon with an ocean under its crust.', ganymede: 'The largest moon in the Solar System.', callisto: 'A dark, heavily cratered moon.',
  triton: 'Neptune’s largest moon, which circles the wrong way round.',
  titan: 'Saturn’s largest moon, wrapped in orange haze.',
}
export function describeHere(o, date) {
  const d = o.data
  if (o.kind === 'star') return { ...describeObject(o, date), what: describeObject(o, date).what.replace(/ Stars look the same.*$/, ' The stars make the same patterns here as from Earth.') }
  if (o.kind === 'sun') return { title: 'The Sun', kindLabel: 'STAR · OURS', what: `From here it looks ${(d.angularDiameterDeg / 0.533).toFixed(2)} times as wide as it does from Earth.`, rows: [['Distance', `${nf(Math.round((d.distanceAU * AU) / 1e6))} million km (${d.distanceAU.toFixed(2)} AU)`], ['Light left', `${formatSpan((d.distanceAU * AU) / C)} ago`], ['Width', deg(d.angularDiameterDeg)]] }
  if (o.kind === 'disc') {
    const w = d.radius * 2 * 57.29578
    return { title: o.name, kindLabel: o.id === 'earth' ? 'PLANET · HOME' : o.id === 'jupiter' ? 'PLANET' : 'MOON', what: `${WHAT[o.id] ?? ''} It looks ${(w / 0.52).toFixed(1)} times as wide as our Moon does from Earth.`, rows: [['Distance', far(d.distanceKm)], ['Light left', `${formatSpan(d.distanceKm / C)} ago`], ['Width', deg(w)], ['Lit', `${Math.round(d.phase * 100)}%`]] }
  }
  return { title: o.name, kindLabel: o.id === 'earth' ? 'PLANET · HOME' : 'PLANET', what: WHAT[o.id] ?? 'A planet.', rows: [['Distance', far(d.distanceKm)], ['Light left', `${formatSpan(d.distanceKm / C)} ago`], ['Brightness', `magnitude ${d.magnitude.toFixed(1)} (estimated)`]] }
}
