import { useState } from 'react'
import { usePath } from '../../lib/router.js'
import Dock from './Dock.jsx'
import MoreSheet from './MoreSheet.jsx'
import DebugOverlay from './DebugOverlay.jsx'
import { hasDock, isImmersive } from './routes.js'
import './layout.css'

const DEBUG = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')

/** The frame around every screen: the dock on tab screens, nothing on immersive scenes, the update banner, the debug overlay. */
export default function AppShell({ children }) {
  const path = usePath()
  const [more, setMore] = useState(false)
  const dock = hasDock(path)
  return (
    <div className="shell" data-immersive={isImmersive(path) ? 'true' : 'false'} data-dock={dock ? 'true' : 'false'}>
      {children}
      {dock && <Dock moreOpen={more} onMore={() => setMore((m) => !m)} />}
      <MoreSheet open={more && dock} onClose={() => setMore(false)} />
      {DEBUG && <DebugOverlay />}
    </div>
  )
}
