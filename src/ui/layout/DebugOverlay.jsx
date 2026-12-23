import { useEffect, useState } from 'react'
import { BUILD, buildLabel } from '../../lib/version.js'
import { stats } from '../../lib/gl/contexts.js'
import { readEnvInsets, viewportState } from '../../lib/viewport.js'

// ?debug: a mono text block (build, route, raw env() safe-area insets and the values the app uses, innerHeight,
// visualViewport, screen, app height, the dock's measured box, DPR, standalone, live WebGL contexts), safe-area boxes,
// 1 px lines at the dock's top and bottom edges, and an outline on every tap target (green >= 44x44, red smaller).
function px(name) {
  const p = document.createElement('div')
  p.style.cssText = `position:fixed;visibility:hidden;height:var(${name})`
  document.body.appendChild(p)
  const v = parseFloat(getComputedStyle(p).height) || 0
  p.remove()
  return Math.round(v * 10) / 10
}
function measure() {
  const vv = window.visualViewport, g = stats(), env = readEnvInsets(), st = viewportState()
  const dk = document.querySelector('.dock')?.getBoundingClientRect() || null
  const sa = !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches)
  const text = [
    buildLabel(BUILD),
    `route ${location.pathname}`,
    `env safe-top ${env.top}  safe-bottom ${env.bottom}  (L${env.left} R${env.right})`,
    `used safe-top ${px('--safe-top')}  safe-bottom ${px('--safe-bottom')}`,
    `innerHeight ${innerHeight}  innerWidth ${innerWidth}`,
    `visualViewport.height ${vv ? Math.round(vv.height * 10) / 10 : 'n/a'}`,
    `screen.height ${screen.height}  screen.width ${screen.width}  dpr ${devicePixelRatio}`,
    `app-h ${px('--app-h')}  vp-short ${st ? st.vpShort : 0}`,
    dk ? `dock h ${Math.round(dk.height * 10) / 10}  top ${Math.round(dk.top)}  bottom ${Math.round(dk.bottom)}` : 'dock none',
    `standalone ${sa}`,
    `GL live ${g.live} pending ${g.pending} made ${g.created}`,
  ].join('\n')
  return { text, dock: dk ? { top: dk.top, bottom: dk.bottom } : null }
}

export default function DebugOverlay() {
  const [boxes, setBoxes] = useState([])
  const [m, setM] = useState(measure)
  useEffect(() => {
    const scan = () => {
      const out = []
      for (const el of document.querySelectorAll('button, a[href], input, select, [role=button]')) {
        const r = el.getBoundingClientRect()
        if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > (document.querySelector(".shell")?.clientHeight || innerHeight)) continue
        // ::after padding counts as part of the target
        const cs = getComputedStyle(el, '::after')
        const pad = cs.content !== 'none' ? { w: parseFloat(cs.width) || 0, h: parseFloat(cs.height) || 0 } : { w: 0, h: 0 }
        const w = Math.max(r.width, pad.w), h = Math.max(r.height, pad.h)
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height, small: w < 43.5 || h < 43.5 })
      }
      setBoxes(out.slice(0, 200))
    }
    scan()
    const id = setInterval(() => { scan(); setM(measure()) }, 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="dbg" aria-hidden="true">
      <pre className="dbg-text" data-testid="debug-overlay">{m.text}</pre>
      {m.dock && <><b className="dbg-line top" style={{ top: m.dock.top }} /><b className="dbg-line bottom" style={{ top: m.dock.bottom - 1 }} /></>}
      <div className="dbg-safe top" /><div className="dbg-safe bottom" /><div className="dbg-safe left" /><div className="dbg-safe right" />
      {boxes.map((b, i) => <i key={i} className={b.small ? 'bad' : ''} style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />)}
    </div>
  )
}
