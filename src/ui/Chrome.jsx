import { useEffect, useRef, useState } from 'react'
import { IconNight } from './Icons.jsx'
import { toggleNight, useNight } from './theme.jsx'

// Round glass icon button, 44px touch target.
export function IconButton({ label, on, onClick, children }) {
  return (
    <button className={`ibtn glass ${on ? 'on' : ''}`} onClick={onClick} aria-label={label} aria-pressed={on === undefined ? undefined : !!on}>
      {children}
    </button>
  )
}

export function NightButton() {
  const { on } = useNight()
  return <IconButton label="Night mode" on={on} onClick={toggleNight}><IconNight on={on} /></IconButton>
}

// True while the user has touched/moved within `ms`; any pointer activity brings it back.
// onRelease: letting go counts too, so what you see after a long drag stays a moment.
export function useIdle(ms = 4000, hold = false, onRelease = false) {
  const [idle, setIdle] = useState(false)
  const timer = useRef()
  useEffect(() => {
    const wake = () => {
      setIdle(false)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setIdle(true), ms)
    }
    wake()
    window.addEventListener('pointerdown', wake, { passive: true })
    if (onRelease) window.addEventListener('pointerup', wake, { passive: true })
    window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); clearTimeout(timer.current) }
  }, [ms, onRelease])
  return idle && !hold
}

// Sheet grab handle: tap toggles, drag up opens, drag down closes.
export function SheetGrab({ open, setOpen }) {
  const y0 = useRef(null)
  return (
    <button
      className="v-grab"
      aria-label={open ? 'Close details' : 'Open details'}
      aria-expanded={open}
      onPointerDown={(e) => { y0.current = e.clientY }}
      onPointerUp={(e) => {
        const dy = e.clientY - (y0.current ?? e.clientY)
        if (Math.abs(dy) < 8) setOpen(!open)
        else setOpen(dy < 0)
        y0.current = null
      }}
    >
      <span className="v-grab-bar" />
    </button>
  )
}

export const Section = ({ title, children }) => (
  <section className="sec"><h3 className="sec-title t-display">{title}</h3>{children}</section>
)
export const Readout = ({ label, tag, children, sub }) => (
  <div className="ro">
    <div className="ro-head"><span className="ro-k">{label}</span>{tag && <span className={`ro-tag ${tag.toLowerCase()}`}>{tag.toLowerCase()}</span>}</div>
    <div className="ro-v">{children}</div>
    {sub && <div className="ro-sub">{sub}</div>}
  </div>
)
