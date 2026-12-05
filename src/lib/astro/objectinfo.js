import { AU_KM } from './constants.js'

// What a tapped thing in the sky is, how far away, and how old its light is. Star distances are
// rounded literature values (Hipparcos / Gaia era) for the brightest named stars; they are "about"
// numbers and shown that way. Stars not in the table get no distance rather than a guess.
const STAR_LY = {
  Sirius: 8.6, Canopus: 310, Arcturus: 37, 'Rigil Kentaurus': 4.4, Vega: 25, Capella: 43, Rigel: 860, Procyon: 11.5,
  Achernar: 139, Betelgeuse: 550, Hadar: 390, Altair: 16.7, Acrux: 320, Aldebaran: 65, Spica: 250, Antares: 550,
  Pollux: 34, Fomalhaut: 25, Mimosa: 280, Deneb: 2600, Toliman: 4.4, Regulus: 79, Adhara: 430, Castor: 51,
  Gacrux: 88, Shaula: 570, Bellatrix: 250, Elnath: 130, Miaplacidus: 113, Alnilam: 2000, Alnair: 101, Alnitak: 1260,
  Regor: 1100, Alioth: 82, Mirfak: 590, 'Kaus Australis': 143, Dubhe: 123, Wezen: 1600, Alkaid: 104, Avior: 630,
  Sargas: 270, Menkalinan: 82, Atria: 415, Alhena: 105, Peacock: 180, Polaris: 430, Alphard: 177, Hamal: 66,
  Diphda: 96, Nunki: 228, Alpheratz: 97, Mirach: 197, Saiph: 650, Kochab: 131, Rasalhague: 49,
}
const C_KM_S = 299792.458

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const sig = (v) => (v >= 100 ? nf.format(Math.round(v / 10) * 10) : v >= 10 ? nf.format(Math.round(v)) : v.toFixed(1))

export function formatSpan(seconds) {
  if (seconds < 90) return `${Math.round(seconds)} seconds`
  if (seconds < 5400) return `${(seconds / 60).toFixed(seconds < 3600 ? 1 : 0)} minutes`
  if (seconds < 172800) return `${(seconds / 3600).toFixed(1)} hours`
  return `${nf.format(Math.round(seconds / 86400))} days`
}

function starKind(bv) {
  if (bv == null) return 'A star'
  if (bv < 0) return 'A hot blue-white star, much hotter than the Sun'
  if (bv < 0.4) return 'A white star, hotter than the Sun'
  if (bv < 0.8) return 'A yellow-white star, a lot like the Sun'
  if (bv < 1.2) return 'An orange star, cooler than the Sun'
  return 'A cool red star, probably a swollen giant'
}

/**
 * Card contents for something the viewer tapped. `o` is { kind, name, data, ... } from SkyViewer.pick();
 * `date` is the moment shown. Returns { title, kindLabel, what, rows: [[label, value]], note? }.
 */
export function describeObject(o, date) {
  const year = date.getUTCFullYear()
  if (o.kind === 'star') {
    const ly = STAR_LY[o.name]
    const rows = []
    if (ly) {
      const km = ly * 9.4607e12
      rows.push(['Distance', `about ${sig(ly)} light-years (${sig(km / 1e12)} trillion km)`])
      rows.push(['Light left', ly < 2 ? 'under 2 years ago' : `about ${sig(ly)} years ago, around ${year - Math.round(ly)}`])
    } else rows.push(['Distance', 'not listed for this star'])
    rows.push(['Brightness', `magnitude ${o.data.mag.toFixed(1)} from here`])
    return { title: o.name || 'A star', kindLabel: 'STAR', what: `${starKind(o.data.bv)}. Stars look the same from Mars as from Earth; only the sky’s tilt differs.`, rows }
  }
  if (o.kind === 'planet' || o.kind === 'earth') {
    const km = o.data.distanceKm
    const t = km / C_KM_S
    const what = {
      venus: 'The bright inner planet. Wrapped in cloud, it shines by reflected sunlight.',
      jupiter: 'The giant of the Solar System, a ball of gas 11 times wider than Earth.',
      saturn: 'The ringed gas giant. Even from Mars you could not see the rings without a telescope.',
      earth: 'Home. From Mars it is a bright blue-white star that never strays far from the Sun.',
    }[o.id] || 'A planet.'
    return {
      title: o.name, kindLabel: o.kind === 'earth' ? 'PLANET · HOME' : 'PLANET', what,
      rows: [
        ['Distance', `${nf.format(Math.round(km / 1e6))} million km (${(km / AU_KM).toFixed(2)} AU)`],
        ['Light left', `${formatSpan(t)} ago`],
        ['Brightness', `magnitude ${o.data.magnitude.toFixed(1)} (estimated)`],
      ],
    }
  }
  if (o.kind === 'moon') {
    const km = o.data.distanceKm
    return {
      title: o.name, kindLabel: 'MOON',
      what: o.id === 'phobos' ? 'Mars’s inner moon: a lumpy rock about 22 km across, circling faster than Mars spins.' : 'Mars’s outer moon: a smooth, dark rock about 12 km across that lingers in the sky for days.',
      rows: [
        ['Distance', `${nf.format(Math.round(km))} km from you`],
        ['Light left', `${(km / C_KM_S).toFixed(3)} seconds ago`],
        ['Lit', `${Math.round(o.data.illuminatedFraction * 100)}%`],
      ],
      note: 'Position modelled: real orbit and speed, not an ephemeris.',
    }
  }
  // the Sun
  const au = o.data.distanceAU
  return {
    title: 'The Sun', kindLabel: 'STAR · OURS',
    what: 'The same Sun, but from here a little smaller and dimmer: Mars is about 1.5 times farther out.',
    rows: [
      ['Distance', `${nf.format(Math.round((au * AU_KM) / 1e6))} million km (${au.toFixed(2)} AU)`],
      ['Light left', `${formatSpan((au * AU_KM) / C_KM_S)} ago`],
    ],
  }
}
