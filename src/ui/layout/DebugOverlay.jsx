import { useEffect, useState } from 'react'

// ?debug: safe-area boxes, the dock box, and an outline on every tap target (green >= 44x44, red smaller).
export default function DebugOverlay() {
  const [boxes, setBoxes] = useState([])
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
    const id = setInterval(scan, 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="dbg" aria-hidden="true">
      <div className="dbg-safe top" /><div className="dbg-safe bottom" /><div className="dbg-safe left" /><div className="dbg-safe right" />
      {boxes.map((b, i) => <i key={i} className={b.small ? 'bad' : ''} style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />)}
    </div>
  )
}
