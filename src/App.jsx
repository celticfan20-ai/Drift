import { Suspense, useEffect } from 'react'
import { startUpdateWatcher, useUpdate, isImmersive, reloadNow } from './lib/version.js'
import UpdatePill from './ui/UpdatePill.jsx'
import { usePath } from './lib/router.js'
import Home from './home/Home.jsx'
import Runner from './modes/perf/Runner.jsx'
import StylePage from './ui/StylePage.jsx'
import { NightVeil } from './ui/theme.jsx'
import MusicHost from './ui/MusicHost.jsx'
import './base.css'

// Each mode is its own chunk: Home stays light, and Three.js only loads
// when you actually go somewhere.
const DriftMode = lazy(() => import('./modes/drift/DriftMode.jsx'))
const ViewMode = lazy(() => import('./modes/view/ViewMode.jsx'))
const JupiterView = lazy(() => import('./modes/view/JupiterView.jsx'))
const NowMode = lazy(() => import('./modes/now/NowMode.jsx'))
const LabMode = lazy(() => import('./modes/lab/LabMode.jsx'))
const PerfScreen = lazy(() => import('./modes/perf/PerfScreen.jsx'))
const StationMode = lazy(() => import('./modes/station/StationMode.jsx'))
const GlobeMode = lazy(() => import('./modes/globe/GlobeMode.jsx'))

// /  = Home   /view/:placeId = View mode   /drift = Drift mode   /now = Right now
export default function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  const { ready } = useUpdate()
  useEffect(() => { startUpdateWatcher() }, [])
  // a newer build exists: reload on Home / any calm screen, never inside a scene
  useEffect(() => { if (ready && !isImmersive(path)) reloadNow() }, [ready, path])
  let page
  const view = path.match(/^\/view\/([\w-]+)$/)
  if (view && view[1] === 'jupiter') page = <JupiterView />
  else if (view) page = <ViewMode key={view[1]} placeId={view[1]} />
  else if (/^\/globe(\/[\w-]+)?$/.test(path)) page = <GlobeMode bodyId={path.split('/')[2] || 'mars'} />
  else if (/^\/station(\/[\w-]+)?$/.test(path)) page = <StationMode siteId={path.split('/')[2] === 'jupiter' || !path.split('/')[2] ? undefined : path.split('/')[2]} />
  else if (path === '/drift') page = <DriftMode />
  else if (path === '/now') page = <NowMode />
  else if (path === '/drift-lab') page = <LabMode />
  else if (path === '/style') page = <StylePage />
  else if (path === '/perf') page = <PerfScreen />
  else page = <Home />
  return (
    <>
      <Runner />
      <Suspense fallback={<div className="boot"><span className="loading-note">Descending…</span></div>}>
        <div className="page" key={path.startsWith('/globe') ? '/globe' : path}>{page}</div>
      </Suspense>
      <MusicHost />
      <UpdatePill />
      <NightVeil />
    </>
  )
}
