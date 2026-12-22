// One named place per world, for the per-world Weather pages (/weather/:world).
//
// Longitude convention: the same as the rest of Drift (src/modes/globe/geo.js, the Globe pins, the Station sites):
// planetocentric EAST longitude in degrees, stored in -180..180. So "303°E" is stored as -57, and a feature that is
// published in WEST longitude (the IAU custom for Io, Europa and Titan) is converted: 308°W -> 52°E.
// lat is planetocentric, north positive. altKm is height above the surface (rocky worlds) or above the 1-bar level
// (giant planets, which have no surface). `why` is the one line under the place name.
import { MARS_SITES } from '../astro/mars.js'
import { STATION_SITES, DEFAULT_SITE } from '../../modes/station/sites.js'
import { WEATHER_WORLDS } from '../../ui/layout/routes.js'

export { WEATHER_WORLDS }

const st = STATION_SITES[DEFAULT_SITE]

export const WORLD_NAMES = {
  moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn',
  titan: 'Titan', io: 'Io', europa: 'Europa', uranus: 'Uranus', neptune: 'Neptune',
}

/** world -> list of sites (the first is the default). */
export const WORLD_SITES = {
  moon: [{ key: 'tranquility', name: 'Tranquility Base', lat: 0.6741, lon: 23.4730, altKm: 0, surface: true, why: 'Apollo 11 landed here on 20 July 1969: the first footsteps on another world.' }],
  mercury: [{ key: 'caloris', name: 'Caloris Basin', lat: 30, lon: 160, altKm: 0, surface: true, why: 'One of the largest impact basins in the Solar System, near one of Mercury’s two “hot poles”, where noon is hottest.' }],
  venus: [{ key: 'venera13', name: 'Venera 13 landing site', lat: -7.5, lon: -57, altKm: 0, surface: true, why: 'Venera 13 sent the first colour pictures from the surface here on 1 March 1982, then lasted 127 minutes in the heat.' }],
  mars: [
    { key: 'jezero', name: MARS_SITES.jezero.name, lat: 18.4, lon: 77.5, altKm: 0, surface: true, why: 'An ancient lake bed with a river delta, where Perseverance landed in February 2021 and still drives.' },
    { key: 'gale', name: MARS_SITES.gale.name, lat: -5.4, lon: 137.8, altKm: 0, surface: true, why: 'Curiosity has been climbing Mount Sharp, the mound in the middle of this crater, since August 2012.' },
  ],
  jupiter: [{ key: 'station', name: 'The Station site', lat: st.lat, lon: st.lonE, altKm: st.altKm, why: 'Where Drift’s Station floats, 20 km above the 1-bar level, on the edge between the pale Equatorial Zone and the brown North Equatorial Belt.' }],
  saturn: [{ key: 'hexagon', name: 'North Polar Hexagon', lat: 78, lon: 0, altKm: 0, why: 'A six-sided jet stream around the north pole, wider than two Earths, unchanged since Voyager saw it in 1981. At the 1-bar level; the longitude is arbitrary.' }],
  titan: [{ key: 'huygens', name: 'Huygens landing site', lat: -10.6, lon: 167.7, altKm: 0, surface: true, why: 'Huygens landed here on 14 January 2005, on a damp plain of ice pebbles: the only landing ever made in the outer Solar System. (192.3°W in the usual west-longitude map grid.)' }],
  io: [{ key: 'loki', name: 'Loki Patera', lat: 13, lon: 52, altKm: 0, surface: true, why: 'The most powerful volcano on Io: a lava lake about 200 km across that crusts over and overturns. (308°W in the usual west-longitude map grid.)' }],
  europa: [{ key: 'conamara', name: 'Conamara Chaos', lat: 9, lon: 86, altKm: 0, surface: true, why: 'Rafts of broken ice that drifted and refroze, maybe over liquid water only a few km down. (274°W in the usual west-longitude map grid.)' }],
  uranus: [{ key: 'equator', name: 'The equator', lat: 0, lon: 0, altKm: 0, why: 'Uranus has no surface, so this is its “sea level”, the 1-bar level, on the equator. The longitude is arbitrary.' }],
  neptune: [{ key: 'gds', name: 'Great Dark Spot latitude', lat: -20, lon: 0, altKm: 0, why: 'Voyager 2 saw the Great Dark Spot, a storm as wide as Earth, near 20°S in 1989; it has since faded. At the 1-bar level; the longitude is arbitrary.' }],
}

export const sitesFor = (world) => WORLD_SITES[world] ?? []
export const siteFor = (world, key) => sitesFor(world).find((s) => s.key === key) ?? sitesFor(world)[0] ?? null
/** The site in the shape the Conditions engine takes. */
export const conditionsSite = (s) => (s ? { key: s.key, lat: s.lat, lon: s.lon, altKm: s.altKm, label: s.name } : null)

const trim = (x) => String(Number(Math.abs(x).toFixed(2)))
/** "0.67°N 23.47°E": east longitude shown 0..360, as maps of most worlds print it. */
export function formatLatLon(lat, lon) {
  const e = ((lon % 360) + 360) % 360
  return `${trim(lat)}°${lat < 0 ? 'S' : 'N'} ${trim(e)}°E`
}
