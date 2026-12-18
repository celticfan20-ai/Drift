import { useEffect, useState } from 'react'
import { BUILD, buildLabel } from '../../lib/version.js'
import { stats } from '../../lib/gl/index.js'

// ?debug: a text block (build, viewport, visualViewport, DPR, safe-area insets, standalone, live WebGL contexts), safe-area boxes, the dock box, and an outline on every tap target (green >= 44x44, red smaller).
function info() {
  const vv = window.visualViewport
  const p = document.createElement('div')
  p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'
  document.body.appendChild(p)
  const c = getComputedStyle(p), g = stats()
  const ins = `T${parseFloat(c.paddingTop) || 0} R${parseFloat(c.paddingRight) || 0} B${parseFloat(c.paddingBottom) || 0} L${parseFloat(c.paddingLeft) || 0}`
  p.remove()
  const sa = !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches)
  return [buildLabel(BUILD), `route ${location.pathname}`, `inner ${innerWidth}x${innerHeight}  visual ${vv ? `${Math.round(vv.width)}x${Math.round(vv.height)}` : 'n/a'}`, `screen ${screen.width}x${screen.height}  dpr ${devicePixelRatio}`, `safe ${ins}`, `standalone ${sa}`, `GL live ${g.live} pending ${g.pending} made ${g.created}`].join('\n')
}

export default function DebugOverlay() {
  const [boxes, setBoxes] = useState([])
  const [text, setText] = useState(info)
  useEffect(() => {
    const scan = () => {
      const out = []
      for (const el of document.querySelectorAll('button, a[href], input, select, [role=button]')) {
        const r = el.getBoundingClientRect()
        if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue
        // ::after padding counts as part of the target
        const cs = getComputedStyle(el, '::after')
        const pad = cs.content !== 'none' ? { w: parseFloat(cs.width) || 0, h: parseFloat(cs.height) || 0 } : { w: 0, h: 0 }
        const w = Math.max(r.width, pad.w), h = Math.max(r.height, pad.h)
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height, small: w < 43.5 || h < 43.5 })
      }
      setBoxes(out.slice(0, 200))
    }
    scan()
    const id = setInterval(() => { scan(); setText(info()) }, 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="dbg" aria-hidden="true">
      <pre className="dbg-text">{text}</pre>
      <div className="dbg-safe top" /><div className="dbg-safe bottom" /><div className="dbg-safe left" /><div className="dbg-safe right" />
      {boxes.map((b, i) => <i key={i} className={b.small ? 'bad' : ''} style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />)}
    </div>
  )
}
