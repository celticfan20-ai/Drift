import { useEffect, useRef } from 'react'
import { useCover } from '../../lib/perf/power.js'

/** Modal bottom sheet (More, a world's conditions). Backdrop tap, handle tap or Escape closes it. */
export function Sheet({ open, onClose, title, children, label }) {
  useCover(!!open) // the scene behind shows only faintly: draw it slowly
  useEffect(() => {
    if (!open) return undefined
    const k = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={label || title} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-handle" onClick={onClose} aria-label="Close"><span /></button>
        {title && <h2 className="sheet-title t-display">{title}</h2>}
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  )
}

/**
 * Bottom sheet on an immersive scene: three states. 'peek' shows the handle and the `peek` content, 'half' shows about half the
 * screen, 'full' most of it. Tap the handle to step up (and back to peek from full); drag it up or down to jump.
 */
export function PeekSheet({ state, setState, peek, children, bottom = 0, label = 'Conditions' }) {
  const y0 = useRef(null)
  useCover(state === 'full')
  const next = { peek: 'half', half: 'full', full: 'peek' }
  return (
    <section className={`psheet ${state}`} style={{ '--ps-bottom': typeof bottom === 'number' ? `${bottom}px` : bottom }} aria-label={label}>
      <button
        className="psheet-handle"
        aria-label={state === 'peek' ? `Open ${label.toLowerCase()}` : `Close ${label.toLowerCase()}`}
        aria-expanded={state !== 'peek'}
        onPointerDown={(e) => { y0.current = e.clientY }}
        onPointerUp={(e) => {
          const dy = e.clientY - (y0.current ?? e.clientY)
          y0.current = null
          if (Math.abs(dy) < 8) setState(next[state])
          else setState(dy < 0 ? (state === 'peek' ? 'half' : 'full') : (state === 'full' ? 'half' : 'peek'))
        }}
      ><span /></button>
      <div className="psheet-peek">{peek}</div>
      {state !== 'peek' && <div className="psheet-body">{children}</div>}
    </section>
  )
}
