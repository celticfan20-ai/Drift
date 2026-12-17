// Every test the perf lab ships with. The first ten (a..k) are the original tests, unchanged in behaviour.
import { registerPerfTest as reg } from '../registry.js'

// --- original tests (ids and behaviour unchanged) ---
reg({ id: 'a', leak: true, name: 'Drift idle', sec: 300, route: '/drift', params: 'autostart&station=1', group: 'drift', quick: true, heavy: 5, what: 'Floating at the ammonia station. Don’t touch the screen.' })
reg({ id: 'b', name: 'Drift looking around', sec: 300, route: '/drift', params: 'autostart&station=1', pan: true, group: 'drift', heavy: 5, what: 'Same scene with a slow automatic look-around (a simulated drag).' })
reg({ id: 'c', name: 'Drift deep, lightning', sec: 300, route: '/drift', params: 'autostart&station=3', group: 'drift', heavy: 5, what: 'Down in the water clouds, where the lightning is.' })
reg({ id: 'd', name: 'Jupiter still view', sec: 180, route: '/view/jupiter', params: '', group: 'view', quick: true, budget: { fps: 0, low1: 20 }, what: 'The rendered panorama with flashes and the live overlay.' })
reg({ id: 'e', name: 'Mars sky at night', sec: 180, route: '/view/jezero', params: '', night: true, group: 'view', quick: true, budget: { fps: 0, low1: 20 }, what: 'Jezero at night with the Milky Way, stars and moons.' })
reg({ id: 'g', leak: true, name: 'Globe Jupiter live', sec: 180, route: '/globe/jupiter', params: 'live=1&speed=600', script: 'globe', group: 'globe', quick: true, heavy: 3, budget: { fps: 20, low1: 12 }, what: 'The live Jupiter globe: planet turning, moons, lightning and auroras at 600× so everything moves, with a scripted slow drag and zoom.' })
reg({ id: 'h', name: 'Globe Jupiter close', sec: 180, route: '/globe/jupiter', params: 'lat=-21&lon=-47.5&L=0.03&sunlon=28', pan: true, script: 'globe', group: 'globe', heavy: 4, budget: { fps: 20, low1: 12 }, what: 'Skimming the cloud tops about 2,000 km up, with a slow simulated drag and tilt (the volume cloud layer is on).' })
reg({ id: 'j', leak: true, name: 'Station idle', sec: 180, route: '/station/jupiter', params: 'station=1', group: 'station', quick: true, heavy: 4, what: 'The fixed viewpoint in Jupiter’s clouds, in daylight, left alone. Don’t touch the screen.' })
reg({ id: 'k', leak: true, name: 'Station night with lightning', sec: 180, route: '/station/jupiter', params: 'station=1', stationNight: true, group: 'station', heavy: 4, what: 'The same place at night, with storm flashes and moonlight.' })
reg({ id: 'f', leak: true, name: 'Home screen idle', sec: 120, route: '/', params: '', group: 'home', quick: true, budget: { fps: 0, low1: 0 }, what: 'Just the Home screen, left alone.' })

// --- one test for every other scene (suites run them for 8 s quick / 20 s full) ---
reg({ id: 'drift-s0', name: 'Drift station 0', route: '/drift', params: 'autostart&station=0', group: 'drift', heavy: 5, what: 'Drift at the first station, in daylight.' })
reg({ id: 'drift-s2', name: 'Drift station 2', route: '/drift', params: 'autostart&station=2', group: 'drift', heavy: 5, what: 'Drift at the third station.' })
reg({ id: 'drift-s3n', name: 'Drift deep, night', route: '/drift', params: 'autostart&station=3&sun=-30', group: 'drift', heavy: 5, what: 'The water-cloud station at night, where the storms light up.' })
reg({ id: 'drift-lab', name: 'Drift lab', route: '/drift-lab', params: 'sun=30', readyWhen: () => !!window.__lab?.ready, skipCi: true, group: 'drift', heavy: 3, what: 'The Drift lab page.' })
reg({ id: 'view-jezero', leak: true, name: 'Mars Jezero day', route: '/view/jezero', group: 'view', budget: { fps: 0, low1: 20 }, what: 'Jezero Crater by day, rover panorama and sky.' })
reg({ id: 'view-gale', name: 'Mars Gale', route: '/view/gale', group: 'view', budget: { fps: 0, low1: 20 }, what: 'Gale Crater.' })
reg({ id: 'now', leak: true, name: 'Right now', route: '/now', group: 'now', quick: true, budget: { fps: 0, low1: 0 }, what: 'The Right now page.' })
for (const [body, name, heavy, quick] of [['mars', 'Mars', 2, true], ['moon', 'Moon', 2, false], ['venus', 'Venus', 2, true], ['mercury', 'Mercury', 2, false], ['saturn', 'Saturn', 2, false], ['io', 'Io', 1, false], ['europa', 'Europa', 1, false], ['titan', 'Titan', 1, false]]) {
  reg({ id: `globe-${body}`, leak: body === 'mars' || body === 'moon', name: `Globe ${name}`, route: `/globe/${body}`, group: 'globe', script: 'globe', heavy, quick, budget: { fps: 20, low1: 12 }, pan: true, what: `The ${name} globe with a scripted slow drag, tilt and zoom (the real thing while a finger is on it).` })
  if (body === 'mars') reg({ id: 'globe-mars-still', name: 'Globe Mars at rest', route: '/globe/mars', group: 'globe', heavy: 1, budget: { fps: 0, low1: 0 }, what: 'The Mars globe left alone: it only draws when something changes, so this reports cost per draw.' })
}
// the Conditions card: open the Mars View sheet (setup) and let the readings sit
reg({ id: 'conditions', leak: true, name: 'Conditions card (Mars)', route: '/view/jezero', group: 'conditions', quick: true, budget: { fps: 0, low1: 0 },
  setup: (ctx) => ctx.click('button[aria-label="Open details"]'), what: 'The Conditions card open in the Mars View sheet.' })
