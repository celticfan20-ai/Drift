// Which routes get the bottom dock, and which are immersive (full-bleed, no dock).
export const DOCK_TABS = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'worlds', label: 'Worlds', path: '/worlds' },
  { id: 'now', label: 'Now', path: '/now' },
  { id: 'weather', label: 'Weather', path: '/weather' },
]
export const normPath = (p) => (p || '/').replace(/\/+$/, '') || '/'

/** Immersive scenes: no dock, a single top bar. */
export const isImmersive = (p) => /^\/(station|view|globe|drift)(\/|$)/.test(normPath(p)) || normPath(p) === '/drift-lab'
/** Screens that show the dock. */
export const hasDock = (p) => DOCK_TABS.some((t) => t.path === normPath(p))
export const activeTab = (p) => DOCK_TABS.find((t) => t.path === normPath(p))?.id ?? null
