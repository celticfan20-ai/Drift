import { useEffect, useRef, useState } from 'react'
import { IconBack, IconRecenter } from '../../ui/Icons.jsx'
import { formatAltitude } from '../../lib/units.js'
import { IconButton } from '../../ui/Chrome.jsx'
import { navigate } from '../../lib/router.js'
import { JupiterLab } from './JupiterLab.js'
import './lab.css'

const params = new URLSearchParams(window.location.search)
const num = (k) => (params.has(k) ? Number(params.get(k)) : undefined)
const LEVEL_NAMES = ['low', 'low+', 'medium', 'high']

// /drift-lab: visual experiment. Debug URLs: ?sun=<deg> ?alt=<km> ?yaw=<deg> ?pitch=<deg>
// ?quality=low|low+|medium|high (otherwise auto) ?perf (frame-time overlay) ?freeze
export default function LabMode() {
  const canvasRef = useRef(null)
  const labRef = useRef(null)
  const [stats, setStats] = useState(null)
  const [status, setStatus] = useState('')
  const [tilt, setTilt] = useState(false)
  const perf = params.has('perf')

  useEffect(() => {
    const q = params.get('quality')
    const debug = {
      sunDeg: num('sun'), alt: num('alt'), yaw: num('yaw'), pitch: num('pitch'),
      level: q ? Math.max(0, LEVEL_NAMES.indexOf(q)) : undefined, freeze: params.has('freeze'), earth: params.has('earth'),
    }
    const lab = new JupiterLab(canvasRef.current, { debug, onStatus: setStatus })
    labRef.current = lab
    window.__lab = lab // handy for headless screenshots
    const iv = setInterval(() => setStats(lab.getStats()), 500)
    return () => { clearInterval(iv); lab.dispose(); labRef.current = null }
  }, [])

  const toggleTilt = async () => {
    const lab = labRef.current
    if (!lab) return
    if (lab.tiltOn) { lab.disableTilt(); setTilt(false) } else setTilt(await lab.enableTilt())
  }

  return (
    <div className="lab">
      <canvas ref={canvasRef} className="lab-canvas" />
      <div className="lab-top">
        <IconButton label="Home" onClick={() => navigate('/')}><IconBack /></IconButton>
        <div className="lab-title">Drift lab · takram clouds</div>
        <IconButton label="Tilt to look" on={tilt} onClick={toggleTilt}><IconRecenter /></IconButton>
      </div>
      {perf && stats && (
        <div className="lab-perf">
          {stats.frameMs.toFixed(1)} ms · {(1000 / stats.frameMs).toFixed(0)} fps<br />
          tier {stats.level} · pr {stats.pixelRatio.toFixed(2)} · clouds ×{stats.cloudScale}<br />
          cpu {stats.cpuMs.toFixed(1)} ms · sun {stats.sunDeg.toFixed(0)}° · alt {stats.alt != null ? formatAltitude(stats.alt) : '–'}<br />
          {status}
        </div>
      )}
    </div>
  )
}
