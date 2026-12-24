import { useEffect, useState } from 'react'
import { usePath } from '../lib/router.js'
import { canKeepAwake, setAmbient, useAmbient } from '../lib/ambient.js'
import { TiltRow } from './TiltRow.jsx'

export function AmbientRow({ onDone }) {
  return (
    <div className="m-row">
      <span><b>Ambient mode</b><small>{canKeepAwake() ? 'Only the picture. The screen stays on; best while charging' : 'Only the picture. This phone may still switch its screen off'}</small></span>
      <button className="seg-btn" onClick={() => { onDone?.(); setAmbient(true) }}>Start</button>
    </div>
  )
}
/** The two ways to turn the phone into a window; the same rows in every scene's menu. */
export const WindowRows = ({ onDone }) => <><TiltRow onDone={onDone} /><AmbientRow onDone={onDone} /></>

/** Lies over the scene in ambient mode: one tap offers the way out, and a few seconds later it is gone again. */
export function AmbientHost() {
  const on = useAmbient(), path = usePath(), [ask, setAsk] = useState(true)
  useEffect(() => () => setAmbient(false), [path])
  useEffect(() => { if (on) setAsk(true) }, [on])
  useEffect(() => { if (!on || !ask) return; const t = setTimeout(() => setAsk(false), 3500); return () => clearTimeout(t) }, [on, ask])
  useEffect(() => { if (!on) return; const k = (e) => { if (e.key === 'Escape') setAmbient(false) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [on])
  if (!on) return null
  return (
    <div className="amb" onClick={() => setAsk(true)}>
      <button className={`amb-out glass ${ask ? 'show' : ''}`} tabIndex={ask ? 0 : -1} onClick={(e) => { if (!ask) return; e.stopPropagation(); setAmbient(false) }}>Leave ambient mode</button>
    </div>
  )
}
