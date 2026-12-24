// Which routes get the bottom dock, and which are immersive (full-bleed, no dock).
export const DOCK_TABS = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'worlds', label: 'Worlds', path: '/worlds' },
  { id: 'now', label: 'Now', path: '/now' },
  { id: 'weather', label: 'Weather', path: '/weather' },
]
export const normPath = (p) => (p || '/').replace(/\/+$/, '') || '/'

/** Worlds with their own Weather page at /weather/:world (sites in src/lib/conditions/sites.js). */
export const WEATHER_WORLDS = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'titan', 'io', 'europa', 'uranus', 'neptune']
/**
 * /weather/:world -> { world } for a known world, { redirect: '/weather' } for an unknown one, null for anything else.
 */
export function weatherRoute(p) {
  const m = normPath(p).match(/^\/weather\/([^/]+)$/)
  if (!m) return null
  const w = decodeURIComponent(m[1]).toLowerCase()
  return WEATHER_WORLDS.includes(w) ? { world: w } : { redirect: '/weather' }
}

/** Worlds with a scene at /stand/:world. Mars and Jupiter have their own (View and Station). */
export const STAND_WORLDS = ['moon', 'mercury', 'venus', 'titan', 'io', 'europa', 'saturn', 'uranus', 'neptune']
/** Where "Stand here" goes for a world (and, on Mars, one of its sites); null if it has no scene. */
export const standPath = (world, site) => (world === 'mars' ? `/view/${site || 'jezero'}` : world === 'jupiter' ? '/station/jupiter' : STAND_WORLDS.includes(world) ? `/stand/${world}` : null)

/** Immersive scenes: no dock, a single top bar. */
export const isImmersive = (p) => /^\/(station|view|stand|globe|drift|journey)(\/|$)|^\/watch\/./.test(normPath(p)) || normPath(p) === '/drift-lab'
/** Screens that show the dock (the four tabs, and each world's Weather page). */
export const hasDock = (p) => DOCK_TABS.some((t) => t.path === normPath(p)) || !!weatherRoute(p)?.world
export const activeTab = (p) => DOCK_TABS.find((t) => t.path === normPath(p))?.id ?? (weatherRoute(p)?.world ? 'weather' : null)
