import { useCallback, useEffect, useRef, useState } from 'react'
import { IconMoon } from '../ui/Icons.jsx'
import { useCover } from '../lib/perf/power.js'

export const SLEEP_FADE_MS = 4 * 60 * 1000 // the last four minutes are the fade
export const SLEEP_OPTIONS = [15, 30, 60]

/**
 * Fade amount 0..1 from the time left: 0 until the last `fadeMs`, then an ease (smoothstep) to 1 at the end.
 * A smoothstep has zero slope at both ends, so the fade starts and finishes without a visible step.
 */
export function sleepFade(remainingMs, totalMs, fadeMs = SLEEP_FADE_MS) {
  const f = Math.min(fadeMs, totalMs * 0.8)
  const t = Math.min(1, Math.max(0, 1 - remainingMs / f))
  return t * t * (3 - 2 * t)
}

/** A sleep timer: start(minutes) / cancel(). `fade` 0..1 drives the veil, the sound and the calm. */
export function useSleepTimer() {
  const [timer, setTimer] = useState(null) // { endAt, totalMs }
  const [now, setNow] = useState(Date.now())
  const raf = useRef(null)
  const testSpeed = typeof window !== 'undefined' && Number(new URLSearchParams(window.location.search).get('sleepspeed')) || 1 // debug: ?sleepspeed=60 runs a minute per second

  useEffect(() => {
    if (!timer) return
    // twice a second is smooth (the veil glides over 1.6 s), and once it is over there is nothing left to count
    const id = setInterval(() => { const t = Date.now(); setNow(t); if (t >= timer.endAt) clearInterval(id) }, 500)
    return () => clearInterval(id)
  }, [timer])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const start = useCallback((minutes) => {
    const total = (minutes * 60 * 1000) / testSpeed
    setNow(Date.now())
    setTimer({ endAt: Date.now() + total, totalMs: total, minutes })
  }, [testSpeed])
  const cancel = useCallback(() => setTimer(null), [])
  const remaining = timer ? Math.max(0, timer.endAt - now) : 0
  const fade = timer ? sleepFade(remaining * testSpeed, timer.totalMs * testSpeed, SLEEP_FADE_MS) : 0
  return { active: !!timer, minutes: timer?.minutes, remainingMs: remaining * testSpeed, fade, done: !!timer && remaining <= 0, start, cancel }
}

// A veil over everything that dims the screen as the fade rises. Never fully black, nothing flashes:
// opacity glides with a CSS transition on top of the eased value.
export function SleepVeil({ fade, done, onWake }) {
  useCover(!!done, 0) // asleep: hold the last, almost dark picture and let the phone cool
  return (
    <div className={`sleep-veil ${done ? 'done' : ''}`} style={{ opacity: fade * 0.93 }} onPointerDown={done ? onWake : undefined} />
  )
}

export const SleepButton = ({ on, onClick }) => (
  <button className={`ibtn glass ${on ? 'on' : ''}`} onClick={onClick} aria-label="Sleep timer" aria-pressed={!!on}>
    <IconMoon />
  </button>
)

const fmt = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min` }

export function SleepSheet({ open, onClose, timer }) {
  if (!open) return null
  return (
    <div className="sleep-sheet glass" role="dialog" aria-label="Sleep timer">
      <div className="sleep-title t-display">Sleep timer</div>
      <p className="sleep-note">{timer.active && !timer.done
        ? `The sound fades out and the screen dims over the last four minutes. About ${fmt(timer.remainingMs)} to go.`
        : 'The sound fades out and the screen slowly dims. Nothing flashes.'}</p>
      <div className="sleep-chips">
        {SLEEP_OPTIONS.map((m) => (
          <button key={m} className={`sleep-chip ${timer.minutes === m && timer.active ? 'on' : ''}`} onClick={() => { timer.start(m); onClose() }}>
            <span className="t-mono">{m}</span> min
          </button>
        ))}
        {timer.active && <button className="sleep-chip off" onClick={() => { timer.cancel(); onClose() }}>Off</button>}
      </div>
      <button className="sleep-close" onClick={onClose} aria-label="Close">Close</button>
    </div>
  )
}
