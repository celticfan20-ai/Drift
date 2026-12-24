import { useTilt, toggleTilt, tiltSupported } from '../lib/tilt.js'
import { IconButton } from './Chrome.jsx'
import { IconTilt } from './Icons.jsx'

/** "Tilt to look" in a scene's menu. The choice is shared by every scene and remembered. */
export function TiltRow({ onDone }) {
  const t = useTilt()
  if (!tiltSupported()) return null
  return (
    <div className="m-row">
      <span><b>Tilt to look</b><small>{t.on ? 'Your phone is the window. Dragging still works' : t.denied ? 'Your phone said no. Close Drift fully, open it again and choose Allow' : 'Move the phone to look around'}</small></span>
      <button className="seg-btn" aria-pressed={t.on} onClick={() => { toggleTilt(); onDone?.() }}>{t.on ? 'Turn off' : 'Turn on'}</button>
    </div>
  )
}
export function TiltButton() {
  const t = useTilt()
  return tiltSupported() ? <IconButton label={t.on ? 'Tilt to look: on' : 'Tilt to look: off'} on={t.on} onClick={toggleTilt}><IconTilt /></IconButton> : null
}
