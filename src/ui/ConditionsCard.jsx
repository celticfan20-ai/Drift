import { useEffect, useMemo, useState } from 'react'
import { conditions, conditionsStrip, TAG_WORDS } from '../lib/conditions/index.js'
import { now as clockNow } from '../lib/astro/clock.js'
import { MARS_SITES } from '../lib/astro/mars.js'
import './conditions.css'

/** Which named Mars site (for mean pressure) a lat/lon is near, if any. */
export function marsKeyFor(lat, lon) {
  for (const s of Object.values(MARS_SITES)) if (Math.abs(s.lat - lat) < 3 && Math.abs(((s.lonEast - lon + 540) % 360) - 180) < 3) return s.key
  return undefined
}

/**
 * Readings for a place. Computed on mount, whenever the inputs change, and every 60 s. No per-frame work.
 * `merge` lets the caller overlay real data (LATEST rover readings replace the TYPICAL ones with the same id).
 */
export function useConditions(body, site, date, merge) {
  const [tick, setTick] = useState(0)
  useEffect(() => { if (date) return undefined; const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, [date])
  const key = site ? `${site.key ?? ''}|${site.lat?.toFixed?.(1)}|${site.lon?.toFixed?.(1)}|${site.altKm ?? ''}` : ''
  return useMemo(() => {
    if (!site) return []
    const d = date ?? clockNow()
    const base = conditions(body, site, d)
    return merge ? merge(base) : base
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, key, tick, date ? Math.floor(date.getTime() / 60000) : 0, merge])
}

const GLYPH = { LIVE: '●', LATEST: '◆', TYPICAL: '○', ESTIMATED: '▲' }
export function TagChip({ tag }) {
  return <span className={`cd-tag ${tag.toLowerCase()}`} title={TAG_WORDS[tag]}><span aria-hidden="true">{GLYPH[tag]}</span> {tag}</span>
}

function ageText(d, nowMs) {
  const days = Math.max(0, Math.round((nowMs - new Date(d).getTime()) / 86400000))
  return days < 2 ? 'about a day' : days < 60 ? `about ${days} days` : `about ${Math.round(days / 30)} months`
}

function Value({ r }) {
  return (
    <span className="cd-val t-mono">
      {r.display}{r.unit && <span className="cd-unit">{r.unit === '°' ? '' : ' '}{r.unit}</span>}
    </span>
  )
}

export function ConditionsCard({ body, site, date, merge, title = 'Conditions', footnote }) {
  const rows = useConditions(body, site, date, merge)
  const [open, setOpen] = useState(false)
  if (!rows.length) return null
  const nowMs = (date ?? clockNow()).getTime()
  return (
    <section className="cd" aria-label={title}>
      <div className="cd-head"><h3 className="cd-title t-display">{title}</h3><span className="cd-sub t-mono">{site?.label ?? ''}</span></div>
      <div className="cd-rows">
        {rows.map((r) => (
          <div key={r.id} className="cd-row">
            <div className="cd-line"><span className="cd-k">{r.label}</span><TagChip tag={r.tag} /></div>
            <div className="cd-v"><Value r={r} />{r.note && <span className="cd-note">{r.note}</span>}</div>
            {r.date && <div className="cd-age t-mono">Measured {new Date(r.date).toISOString().slice(0, 10)}, {ageText(r.date, nowMs)} before the data was released.</div>}
            <div className="cd-plain"><span className="cd-q">What does this mean?</span> {r.plain}{r.earth ? ` ${r.earth}` : ''}</div>
          </div>
        ))}
      </div>
      <details className="cd-how" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>How we know</summary>
        <ul>
          {rows.map((r) => <li key={r.id}><b>{r.label}</b> <TagChip tag={r.tag} /> {r.how}</li>)}
        </ul>
        <p className="cd-legend">{Object.keys(TAG_WORDS).map((t) => <span key={t}><TagChip tag={t} /> {TAG_WORDS[t]}</span>)}</p>
        {footnote && <p className="cd-legend">{footnote}</p>}
      </details>
    </section>
  )
}

/** Compact one-line strip: three or four readings with their tag glyph. */
export function ConditionsStrip({ body, site, date, className = '' }) {
  const [tick, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, [])
  const items = useMemo(() => (site ? conditionsStrip(body, site, date ?? clockNow()) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [body, site?.lat, site?.lon, site?.altKm, site?.key, tick, date ? Math.floor(date.getTime() / 60000) : 0])
  if (!items.length) return null
  return (
    <div className={`cd-strip t-mono ${className}`} aria-label="Conditions">
      {items.map((r) => (
        <span key={r.id} className="cd-chip" title={`${r.label}: ${TAG_WORDS[r.tag]}`}>
          <span className={`cd-g ${r.tag.toLowerCase()}`} aria-label={r.tag.toLowerCase()}>{GLYPH[r.tag]}</span> {r.label.replace(/ \(.*\)/, '')} {r.display}{r.unit ? ` ${r.unit}` : ''}
        </span>
      ))}
    </div>
  )
}
