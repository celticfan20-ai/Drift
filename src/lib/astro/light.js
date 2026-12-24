// Light's travel time: what was happening on Earth when the light you see left a star. Dates and where they were checked: docs/LIGHT.md.
/** name → [light years, how sure ('' = well measured, 'about', 'rough')]. */
export const FAR = {
  'Alpha Centauri': [4.34, ''], Sirius: [8.6, ''], Procyon: [11.5, ''], Altair: [16.7, ''], Vega: [25, ''], Fomalhaut: [25.1, ''], Pollux: [33.8, ''], Arcturus: [36.7, ''], Capella: [42.8, ''], Castor: [51, ''], Aldebaran: [65.3, ''], Regulus: [79.3, ''],
  Spica: [250, 'about'], Pleiades: [444, 'about'], Polaris: [433, 'about'], Antares: [550, 'rough'], Betelgeuse: [640, 'rough'], Rigel: [860, 'rough'],
  'Orion Nebula': [1344, 'about'], 'Horsehead Nebula': [1300, 'about'], 'Crab Nebula': [6500, 'rough'], 'Eagle Nebula': [6500, 'rough'], 'Carina Nebula': [7600, 'rough'], 'Middle of the Milky Way': [26700, 'about'], 'Andromeda galaxy': [2.5e6, 'about'],
}
for (const n of ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta', 'Pleione', 'Celaeno', 'Asterope']) FAR[n] = FAR.Pleiades
/** Watch places that show one far thing. */
export const PLACE_LIGHT = { pleiades: 'Pleiades', orion: 'Orion Nebula', horsehead: 'Horsehead Nebula', crab: 'Crab Nebula', pillars: 'Eagle Nebula', carina: 'Carina Nebula', andromeda: 'Andromeda galaxy', desert: 'Middle of the Milky Way' }
/** [year (minus = BC), how near in years the light must have left, what was happening]. */
export const THEN = [
  [2022.53, 0.9, 'the Webb telescope’s first pictures were shown'],
  [2018.9, 1, 'the InSight lander touched down on Mars'],
  [2015.54, 0.9, 'New Horizons flew past Pluto'],
  [2010.0, 1.2, 'the world’s tallest building, the Burj Khalifa, opened in Dubai'],
  [2001.12, 1.6, 'a spacecraft landed on an asteroid for the first time'],
  [1993.93, 1.3, 'astronauts repaired the Hubble telescope’s blurry sight'],
  [1990.31, 1.3, 'the Hubble telescope was launched'],
  [1984.1, 1.2, 'an astronaut flew free in space without a tether for the first time'],
  [1975.54, 1.5, 'an American and a Soviet spacecraft met in orbit and their crews shook hands'],
  [1961.28, 1.3, 'Yuri Gagarin became the first person in space'],
  [1947.78, 1.3, 'an airplane flew faster than sound for the first time'],
  [1776.5, 12, 'the United States declared its independence'],
  [1582.8, 15, 'Pope Gregory’s calendar, the one we still use, skipped ten days in October 1582'],
  [1476, 25, 'William Caxton set up England’s first printing press'],
  [1387, 30, 'Geoffrey Chaucer was starting The Canterbury Tales'],
  [1163, 30, 'work was beginning on Notre-Dame in Paris'],
  [683, 60, 'the great Maya king Pakal was buried at Palenque, in 683'],
  [-4500, 500, 'people at Varna, by the Black Sea, were burying some of the first gold jewelry ever made'],
  [-5300, 600, 'farmers in what is now Poland were learning to make cheese'],
  [-25000, 2500, 'people in what is now Czechia were firing small clay figures, the oldest baked clay known'],
  [-2.6e6, 3e5, 'early humans in Africa were making some of the first stone tools. There were no people like us yet'],
]
const n = (v) => Math.round(v).toLocaleString('en-US')
/** The moment the light set out, in words, or null when nothing is known about the thing. */
export function lightLeft(name, date = new Date()) {
  const f = FAR[name]; if (!f) return null
  const [ly, sure] = f, year = date.getUTCFullYear() + date.getUTCMonth() / 12, left = year - ly
  const ev = THEN.filter(([y, near]) => Math.abs(y - left) <= near).sort((a, b) => Math.abs(a[0] - left) - Math.abs(b[0] - left))[0]
  const when = ly > 1e6 ? `about ${ly / 1e6} million years ago` : ly > 5000 ? `roughly ${n(ly)} years ago` : ly > 1000 ? `about ${n(Math.round(ly / 50) * 50)} years ago` : sure ? `about ${n(ly)} years ago, near the year ${Math.round(left / 10) * 10}` : `in ${Math.floor(left)}`
  return { ly, year: left, text: `The light you see left it ${when}${ev ? `, around the time ${ev[2]}` : ''}.${sure === 'rough' ? ' Its distance is not known exactly.' : ''}` }
}
