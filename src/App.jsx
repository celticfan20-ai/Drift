import { Suspense, useEffect, useRef, useState } from 'react'
import ErrorBoundary from './ui/ErrorBoundary.jsx'
import { lazyRetry as lazy } from './lib/lazyRetry.js'
import { visit } from './lib/visits.js'
import { whenReleased, onGLEvent } from './lib/gl/contexts.js'
import { installGlobalErrorLog } from './lib/errors.js'
import { startUpdateWatcher, useUpdate, isImmersive, reloadNow } from './lib/version.js'
import UpdatePill from './ui/UpdatePill.jsx'
import { usePath, navigate } from './lib/router.js'
import { weatherRoute } from './ui/layout/routes.js'
import { matchRoute, scenes } from './appRoutes.js'
import Home from './home/Home.jsx'
import AppShell from './ui/layout/AppShell.jsx'
import Worlds from './ui/layout/Worlds.jsx'
import { NightVeil } from './ui/theme.jsx'
import { loadingText } from './ui/SceneLoading.jsx'
import MusicHost from './ui/MusicHost.jsx'
import { AmbientHost } from './ui/Ambient.jsx'
import './base.css'

// Each mode is its own chunk: Home stays light, and Three.js only loads
// when you actually go somewhere.
const Runner = lazy(() => import('./modes/perf/Runner.jsx'))
const StylePage = lazy(() => import('./ui/StylePage.jsx'))
const DriftMode = lazy(() => import('./modes/drift/DriftMode.jsx'))
const ViewMode = lazy(() => import('./modes/view/ViewMode.jsx'))
const JupiterView = lazy(() => import('./modes/view/JupiterView.jsx'))
const NowMode = lazy(() => import('./modes/now/NowMode.jsx'))
const LabMode = lazy(() => import('./modes/lab/LabMode.jsx'))
const PerfScreen = lazy(() => import('./modes/perf/PerfScreen.jsx'))
const StandMode = lazy(() => import('./modes/stand/StandMode.jsx'))
const StationMode = lazy(() => import('./modes/station/StationMode.jsx'))
const MapMode = lazy(() => import('./modes/map/MapMode.jsx'))
const JourneyMode = lazy(() => import('./modes/journey/JourneyMode.jsx'))
const WatchMode = lazy(() => import('./modes/watch/WatchMode.jsx'))
const Weather = lazy(() => import('./ui/layout/Weather.jsx'))
const WorldWeather = lazy(() => import('./ui/layout/WorldWeather.jsx'))
const GlobeMode = lazy(() => import('./modes/globe/GlobeMode.jsx'))

// What each route in appRoutes.js shows (path, second path segment).
const SCREENS = {
  home: () => <Home />,
  worlds: () => <Worlds />,
  now: () => <NowMode />,
  weather: () => <Weather />,
  worldWeather: (path) => <WorldWeather world={weatherRoute(path)?.world} />,
  jupiterView: () => <WatchMode id="jupiter-still" />,
  jupiterClouds: () => <JupiterView />,
  view: (path, id) => <ViewMode key={id} placeId={id} />,
  globe: (path, id) => <GlobeMode bodyId={id || 'mars'} />,
  stand: (path, id) => <StandMode key={path} world={id} />,
  station: (path, id) => <StationMode siteId={id === 'jupiter' || !id ? undefined : id} />,
  watchList: () => <WatchMode />,
  watch: (path, id) => <WatchMode id={id} />,
  map: () => <MapMode />,
  journey: () => <JourneyMode />,
  drift: () => <DriftMode />,
  driftLab: () => <LabMode />,
  style: () => <StylePage />,
  perf: () => <PerfScreen />,
}

export default function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  const { ready } = useUpdate()
  useEffect(() => { startUpdateWatcher() }, [])
  // a newer build exists: reload on Home / any calm screen, never inside a scene
  useEffect(() => { if (ready && !isImmersive(path) && !window.__quickTest) reloadNow() }, [ready, path])
  // an unknown /weather/:world goes back to the Weather list
  const wx = weatherRoute(path)
  useEffect(() => { if (wx?.redirect) navigate(wx.redirect, { replace: true }) }, [wx?.redirect])
  const route = matchRoute(path)
  const page = (wx?.redirect ? SCREENS.weather : SCREENS[route?.id] || SCREENS.home)(path, path.split('/')[2])
  // Strictly sequential mode switching: the old page unmounts (disposes its renderer, audio, rAF),
  // we wait until its GL context is really gone, and only then mount the latest target.
  // Taps in between just move the target: intermediate screens are never mounted.
  const [shown, setShown] = useState(path)
  const [glRev, setGlRev] = useState(0)
  const first = useRef(true)
  useEffect(() => {
    installGlobalErrorLog()
    const q = new URLSearchParams(location.search)
    if (q.has('audit') || q.has('debug')) import('./lib/perf/detectors.js').then((m) => { window.__domChecks = m.domChecks })
    if (q.has('glfail')) window.__glFail = Number(q.get('glfail')) || 1
    if (q.has('storm')) import('./lib/perf/storm.js').then((m) => m.runStorm({ n: Number(q.get('storm')) || 150, seed: Number(q.get('seed')) || 1, finalRoute: q.get('final') || '/station', routes: [...new Set(scenes('full').filter((x) => !x.tap).map((x) => x.path.split('?')[0]))].filter((r) => !(q.get('skip') || '').split(',').some((k) => k && r.includes(k))) }))
  }, [])
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (shown === path) return
    let cancelled = false
    setShown(null)
    whenReleased().then(() => { if (!cancelled) setShown(path) })
    return () => { cancelled = true }
  }, [path]) // eslint-disable-line react-hooks/exhaustive-deps
  // the star map lights up a place once you have stayed a few seconds
  useEffect(() => { if (!/^\/(watch|stand|globe|view|station)\/./.test(path)) return; const t = setTimeout(() => visit(path), 4000); return () => clearTimeout(t) }, [path])
  // a lost GL context that the browser restores: rebuild the scene from scratch
  useEffect(() => onGLEvent((t) => { if (t === 'restored') setGlRev((n) => n + 1) }), [])

  return (
    <AppShell>
      <ErrorBoundary name="runner" quiet><Suspense fallback={null}><Runner /></Suspense></ErrorBoundary>
      <ErrorBoundary name="page" resetKey={path} homeOnFail>
        <Suspense fallback={<div className="boot"><span className="loading-note">{loadingText(path)}</span></div>}>
          {shown === path
            ? <div className="page" key={`${path}#${glRev}`} data-route={path}>{page}</div>
            : <div className="boot"><span className="loading-note">{loadingText(path)}</span></div>}
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary name="music" quiet><MusicHost /></ErrorBoundary>
      <AmbientHost />
      <UpdatePill />
      <NightVeil />
    </AppShell>
  )
}
