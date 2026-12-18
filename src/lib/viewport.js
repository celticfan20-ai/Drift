// One place that decides how tall the app is and how big the safe areas are.
//
// The installed iPhone app (Add to Home Screen, black-translucent status bar) can hand the page a layout
// viewport that is shorter than the screen: on a 440x956 iPhone, innerHeight comes out 894, i.e. short by
// the status-bar height. Anything pinned with `position: fixed; bottom: 0` then stops 62 px above the
// physical bottom, and the screen below it shows plain ink (the "empty bar under the dock"). In that
// state env(safe-area-inset-*) can also read 0, which puts screen titles under the status bar.
//
// installViewport() measures what the browser reports and writes four variables on <html>:
//   --app-h            px height of the physical screen in the installed app (CSS falls back to 100dvh)
//   --vp-short         how far the physical bottom lies below the layout viewport's bottom (0 normally)
//   --safe-top-fix     status-bar height to use when env(safe-area-inset-top) reads 0 in that state
//   --safe-bottom-fix  home-indicator height to use when env(safe-area-inset-bottom) reads 0 in that state
// tokens.css turns them into --safe-top / --safe-bottom (max of env() and the fix), so every screen keeps
// using one pair of variables and the inset is added in exactly one place per edge.

const HOME_BAR_PORTRAIT = 34 // iPhone home indicator, portrait
const HOME_BAR_LANDSCAPE = 21

/** Pure: what the app should use, from what the browser reports. Unit-tested in viewport.test.js. */
export function computeViewport({ innerWidth, innerHeight, screenWidth, screenHeight, standalone, envTop = 0, envBottom = 0 }) {
  const portrait = innerHeight >= innerWidth
  const long = Math.max(screenWidth || 0, screenHeight || 0), shortSide = Math.min(screenWidth || 0, screenHeight || 0)
  const physH = portrait ? long : shortSide
  // only the installed app, and only when the browser reports a screen at all
  const appH = standalone && physH > 0 ? Math.max(physH, innerHeight) : null
  const vpShort = appH ? Math.max(0, Math.round(appH - innerHeight)) : 0
  const faceIdPhone = long >= 812 // phones with a home indicator instead of a home button
  const fixTop = vpShort > 0 && portrait && envTop < 1 ? vpShort : 0
  const fixBottom = vpShort > 0 && faceIdPhone && envBottom < 1 ? (portrait ? HOME_BAR_PORTRAIT : HOME_BAR_LANDSCAPE) : 0
  return { appH, vpShort, fixTop, fixBottom, portrait }
}

let last = null
/** The last result, plus the raw env() insets it was computed from (for ?debug). */
export const viewportState = () => last

/** The app's height in px: the physical screen in the installed app, otherwise the layout viewport. */
export function appHeight() {
  if (typeof window === 'undefined') return 0
  return last?.appH || window.innerHeight
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return window.navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches
}

/** Raw env(safe-area-inset-*) values, in px, as the browser reports them right now. */
export function readEnvInsets() {
  const p = document.createElement('div')
  p.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.appendChild(p)
  const c = getComputedStyle(p)
  const r = { top: parseFloat(c.paddingTop) || 0, right: parseFloat(c.paddingRight) || 0, bottom: parseFloat(c.paddingBottom) || 0, left: parseFloat(c.paddingLeft) || 0 }
  p.remove()
  return r
}

export function syncViewport() {
  if (typeof window === 'undefined' || !document.body) return null
  const env = readEnvInsets()
  const r = computeViewport({
    innerWidth: window.innerWidth, innerHeight: window.innerHeight,
    screenWidth: window.screen?.width, screenHeight: window.screen?.height,
    standalone: isStandalone(), envTop: env.top, envBottom: env.bottom,
  })
  const s = document.documentElement.style
  if (r.appH) s.setProperty('--app-h', r.appH + 'px'); else s.removeProperty('--app-h')
  s.setProperty('--vp-short', r.vpShort + 'px')
  if (r.fixTop) s.setProperty('--safe-top-fix', r.fixTop + 'px'); else s.removeProperty('--safe-top-fix')
  if (r.fixBottom) s.setProperty('--safe-bottom-fix', r.fixBottom + 'px'); else s.removeProperty('--safe-bottom-fix')
  last = { ...r, env }
  return last
}

let installed = false
export function installViewport() {
  if (installed || typeof window === 'undefined') return
  installed = true
  syncViewport()
  const again = () => { syncViewport(); requestAnimationFrame(() => syncViewport()) }
  window.addEventListener('resize', again)
  window.addEventListener('orientationchange', again)
  window.addEventListener('pageshow', again)
  window.visualViewport?.addEventListener('resize', again)
  // iOS settles the standalone viewport a moment after launch
  setTimeout(syncViewport, 300)
  setTimeout(syncViewport, 1200)
}
