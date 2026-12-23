import { useEffect, useState } from 'react'
import { watchScene } from '../modes/watch/list.js'

const cap = (s) => s[0].toUpperCase() + s.slice(1)
/** The world a scene path opens, by name, or null when the page is not a scene. */
export function sceneName(path) {
  const [, mode, id] = path.split('/')
  if (mode === 'stand' || mode === 'globe') return cap(id || 'mars')
  if (mode === 'station' || mode === 'drift') return 'Jupiter'
  if (mode === 'view') return id === 'jupiter' ? 'Jupiter' : 'Mars'
  if (mode === 'watch' && id) return watchScene(id)?.world ?? null
  return null
}
export const loadingText = (path) => { const n = sceneName(path); return n ? `Loading ${n}…` : 'Loading…' }

/** True once `isLoaded()` says the whole scene can be drawn (checked ten times a second until then). `key` starts it again. */
export function useSceneLoaded(isLoaded, key) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    setOk(false)
    const id = setInterval(() => { if (isLoaded()) { setOk(true); clearInterval(id) } }, 100)
    return () => clearInterval(id)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return ok
}

/** Covers a scene until it is complete, then fades. The back button stays above it. */
export function SceneLoading({ name, loaded, failed = false }) {
  const [gone, setGone] = useState(false)
  useEffect(() => { if (!loaded) { setGone(false); return undefined } const id = setTimeout(() => setGone(true), 1000); return () => clearTimeout(id) }, [loaded])
  if (gone) return null
  return (
    <div className={`scene-loading ${loaded ? 'done' : ''}`} role="status">
      <span className={failed ? 'scene-failed' : 'loading-note'}>{failed ? `${name} could not be loaded. Check your connection, then open it again.` : `Loading ${name}…`}</span>
    </div>
  )
}
