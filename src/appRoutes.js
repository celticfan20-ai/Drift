// THE list of screens. App.jsx renders from it and the Quick test visits it, so a new screen cannot be added
// without being tested. `samples` are the concrete pages to visit; `test` says how (see src/lib/perf/run.js):
//   page  text screen (quick look)     scene  has a canvas (frame rate, black screen, cleanup, sound)
//   full  too slow for Quick, Full test only     skip  never tested (the tester itself)
// `more`: further samples only "Test everything" visits (it also opens every view button inside a place).
import { STAND_WORLDS, WEATHER_WORLDS } from './ui/layout/routes.js'
import { WATCH } from './modes/watch/list.js'
import { WORLD_ORDER } from './modes/globe/worldOrder.js'

const cap = (s) => s[0].toUpperCase() + s.slice(1)
const one = (path, name) => () => [{ path, name }]

export const APP_ROUTES = [
  { id: 'home', match: /^\/$/, test: 'page', samples: one('/', 'Home') },
  { id: 'worlds', match: /^\/worlds$/, test: 'page', samples: one('/worlds', 'Worlds') },
  { id: 'now', match: /^\/now$/, test: 'page', samples: one('/now', 'Right now') },
  { id: 'weather', match: /^\/weather$/, test: 'page', samples: one('/weather', 'Weather') },
  { id: 'worldWeather', match: /^\/weather\/[^/]+$/, test: 'page', samples: () => WEATHER_WORLDS.map((w) => ({ path: `/weather/${w}`, name: `Weather: ${cap(w)}` })) },
  { id: 'jupiterView', match: /^\/view\/jupiter$/, test: 'scene', samples: one('/view/jupiter', 'Jupiter view') },
  { id: 'jupiterClouds', match: /^\/view\/jupiter-clouds$/, test: 'scene', samples: one('/view/jupiter-clouds', 'Among Jupiter’s clouds') },
  { id: 'view', match: /^\/view\/[\w-]+$/, test: 'scene', samples: () => [{ path: '/view/jezero', name: 'Mars: Jezero' }, { path: '/view/gale', name: 'Mars: Gale' }] },
  { id: 'globe', match: /^\/globe(\/[\w-]+)?$/, test: 'scene', samples: () => WORLD_ORDER.map((w) => ({ path: `/globe/${w}`, name: `Globe: ${cap(w)}` })) },
  { id: 'stand', match: /^\/stand\/[\w-]+$/, test: 'scene', samples: () => STAND_WORLDS.map((w) => ({ path: `/stand/${w}`, name: `Stand on ${cap(w)}` })) },
  { id: 'station', match: /^\/station(\/[\w-]+)?$/, test: 'scene', heavy: true, samples: one('/station/jupiter', 'Station') },
  { id: 'watchList', match: /^\/watch$/, test: 'page', samples: one('/watch', 'Watch') },
  { id: 'watch', match: /^\/watch\/[\w-]+$/, test: 'scene', samples: () => WATCH.map((w) => ({ path: `/watch/${w.id}`, name: `Watch: ${w.name}` })) },
  { id: 'map', match: /^\/map$/, test: 'page', samples: one('/map', 'Star map') },
  { id: 'journey', match: /^\/journey$/, test: 'page', samples: one('/journey', 'Night journey'), more: [{ path: '/journey?go=1', name: 'Night journey, playing', test: 'scene' }] },
  { id: 'drift', match: /^\/drift$/, test: 'scene', heavy: true, samples: one('/drift?autostart&station=1', 'Drift float'), more: [0, 2, 3].map((n) => ({ path: `/drift?autostart&station=${n}`, name: `Drift float, stop ${n + 1}`, test: 'scene' })) },
  { id: 'driftLab', match: /^\/drift-lab$/, test: 'full', samples: one('/drift-lab?sun=30', 'Drift lab') },
  { id: 'style', match: /^\/style$/, test: 'page', samples: one('/style', 'Style page') },
  { id: 'perf', match: /^\/perf$/, test: 'skip', samples: one('/perf', 'Perf lab') },
]
/** Screens that are not routes: a tap after loading opens them. */
export const EXTRA_SCENES = [{ path: '/', name: 'Settings (More)', test: 'page', tap: '.dock-tab:last-child' }]
export const matchRoute = (path) => APP_ROUTES.find((r) => r.match.test(path))

/** Every screen once, in visiting order. mode 'quick' leaves out the `full` ones, 'all' adds the `more` ones. */
export function scenes(mode = 'quick') {
  const out = []
  for (const r of APP_ROUTES) if (r.test !== 'skip' && (mode !== 'quick' || r.test !== 'full')) for (const s of [...r.samples(), ...(mode === 'all' ? r.more || [] : [])]) out.push({ test: r.test === 'full' ? 'scene' : r.test, ...s, heavy: !!r.heavy })
  return out.concat(EXTRA_SCENES)
}
