// Every place in Drift by where it is. The star map, the Worlds list and Watch are all laid out from this.
import { WATCH, watchScene } from '../watch/list.js'

const has = (id) => !!watchScene(id)
const w = (id, name) => ({ path: `/watch/${id}`, name: name || watchScene(id)?.name, id })
const stand = (id, name) => ({ path: `/stand/${id}`, name })
/** Deep sky: J2000 degrees. side: where its name fits on the map. */
export const DEEP = [
  { id: 'pleiades', name: 'Pleiades', ra: 56.75, dec: 24.12 }, { id: 'orion', name: 'Orion Nebula', ra: 83.82, dec: -5.39, side: 'under' }, { id: 'horsehead', name: 'Horsehead', ra: 85.24, dec: -2.46, side: 'over' }, { id: 'crab', name: 'Crab Nebula', ra: 83.63, dec: 22.01, side: 'over' },
  { id: 'andromeda', name: 'Andromeda', ra: 10.68, dec: 41.27 }, { id: 'pillars', name: 'Pillars of Creation', ra: 274.7, dec: -13.81, side: 'over' }, { id: 'desert', name: 'Middle of the Milky Way', ra: 266.42, dec: -29.01, side: 'under' }, { id: 'carina', name: 'Cosmic Cliffs', ra: 159.2, dec: -58.62 },
].filter((d) => has(d.id)).map((d) => ({ ...d, path: `/watch/${d.id}` }))

const G = [[-0.0548755604, -0.873437090, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]], D = Math.PI / 180
/** Where a direction falls on public/home/map.webp, 0..1 from its left top. */
export function onMap(ra, dec) {
  const v = [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)], g = G.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])
  const l = Math.atan2(g[1], g[0]) / D, b = Math.asin(g[2]) / D
  return [(((240 - l) % 360) + 360) % 360 / 360, (42 - b) / 84]
}

const world = (id, name, line, list, extra) => ({ id, name, line, places: list.filter((p) => !p.id || has(p.id)), ...extra })
/** From the Sun outward. `globe`: it can be orbited. */
export const WORLDS = [
  world('mercury', 'Mercury', 'Craters and the Sun up close', [stand('mercury', 'Stand there')], { globe: true }),
  world('venus', 'Venus', 'Radar maps under the clouds', [stand('venus', 'Stand there')], { globe: true }),
  world('moon', 'Moon', 'Apollo sites and the far side', [stand('moon', 'Stand there'), w('moon'), w('apollo'), w('moon-eclipse')], { globe: true }),
  world('mars', 'Mars', 'Rovers, canyons and the real terrain', [{ path: '/view/jezero', name: 'Jezero' }, { path: '/view/gale', name: 'Gale' }, w('mars-rim', 'Valles Marineris')], { globe: true }),
  world('jupiter', 'Jupiter', 'Live rotation, moons and storms', [{ path: '/station/jupiter', name: 'Station' }, { path: '/view/jupiter', name: 'From Juno' }, { path: '/view/jupiter-clouds', name: 'In the clouds' }, w('jupiter')], { globe: true }),
  world('io', 'Io', 'The volcano moon', [stand('io', 'Stand there'), w('io-plume')], { globe: true }),
  world('europa', 'Europa', 'Ice and cracks', [stand('europa', 'Stand there')], { globe: true }),
  world('saturn', 'Saturn', 'The real Cassini map', [stand('saturn', 'Stand there'), w('saturn', 'Ring ride'), w('saturn-shadow'), w('enceladus', 'Enceladus')], { globe: true }),
  world('titan', 'Titan', 'Seas of methane', [stand('titan', 'Stand there'), w('titan-shore')], { globe: true }),
  world('uranus', 'Uranus', 'Pale cyan haze, tipped on its side', [stand('uranus', 'Stand there'), w('miranda', 'Miranda’s cliff')]),
  world('neptune', 'Neptune', 'The fastest winds known', [stand('neptune', 'Stand there'), w('triton')]),
  world('pluto', 'Pluto', 'Ice plains, and a moon that never moves', [w('pluto')], { card: 'pluto' }),
  world('comet', 'Comet 67P', 'Dust, cliffs and jets', [w('comet')], { card: 'comet' }),
].filter((x) => x.places.length)
/** Where a tap on a world goes first. */
export const mainPath = (x) => (x.globe ? `/globe/${x.id}` : x.places[0].path)
export const placesOf = (x) => [...(x.globe ? [{ path: `/globe/${x.id}`, name: 'Orbit it' }] : []), ...x.places]
export const EARTH = [w('sky'), w('lapland'), w('desert'), w('iss')].filter((p) => has(p.id))
/** Watch, in three shelves. */
const deep = ['pleiades', 'orion', 'pillars', 'carina', 'horsehead', 'andromeda', 'crab'], earth = EARTH.map((p) => p.id)
export const SHELVES = [
  { name: 'From Earth', line: 'Real skies over real places.', scenes: earth.map(watchScene) },
  { name: 'Among the stars', line: 'Built from real photographs, most by Hubble and Webb.', scenes: deep.filter(has).map(watchScene) },
  { name: 'Other worlds', line: 'Planets, moons and rings.', scenes: WATCH.filter((s) => !deep.includes(s.id) && !earth.includes(s.id)) },
]
export const everyPlace = () => { const m = new Map(); for (const p of [...EARTH, ...DEEP, ...WORLDS.flatMap(placesOf)]) m.set(p.path, p); return [...m.values()] }
/** Something tapped in Your sky: the place in Drift you can go to from it, if there is one. */
export function visitFor({ name, go }) { if (go) return everyPlace().find((p) => p.path === go)?.path || null; const w = WORLDS.find((x) => x.name === name.replace(/^The /, '')); return w && w.id !== 'comet' ? mainPath(w) : null }
