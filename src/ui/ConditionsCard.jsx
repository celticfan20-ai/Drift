import { useEffect, useMemo, useState } from 'react'
import { conditions, conditionsStrip, TAG_WORDS } from '../lib/conditions/index.js'
import { now as clockNow } from '../lib/astro/clock.js'
import { MARS_SITES } from '../lib/astro/mars.js'
import { loadRoverLatest } from '../lib/conditions/roverData.js'
import { mergeRoverReadings, roverForSite, isStale } from '../lib/conditions/marsData.js'
import { formatPressure, formatReading, isPascal, L, readingText, suffixText, useUnits } from '../lib/units.js'
import './conditions.css'

/** Which named Mars site (for mean pressure) a lat/lon is near, if any. */
export function marsKeyFor(lat, lon) {
  for (const s of Object.values(MARS_SITES)) if (Math.abs(s.lat - lat) < 3 && Math.abs(((s.lonEast - lon + 540) % 360) - 180) < 3) return s.key
  return undefined
}

/** Latest real rover summary for 'perseverance' | 'curiosity' (undefined = not asked yet / none). Loads once; never blocks. */
export function useRoverLatest(rover) {
  const [data, setData] = useState(undefined)
  useEffect(() => {
    let live = true
    setData(undefined)
    if (rover) loadRoverLatest(rover, { onUpdate: (d) => { if (live) setData(d) } }).then((d) => { if (live) setData(d) })
    return () => { live = false }
  }, [rover])
  return data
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
  const { display, unit } = formatReading(r)
  return (
    <span className="cd-val t-mono">
      {display}{unit && <span className="cd-unit">{unit === '°' ? '' : ' '}{unit}{suffixText(r)}</span>}
    </span>
  )
}

/** In US mode a pressure in pascal also shows psi in the detail line. */
function psiLine(r, units) {
  if (units !== 'us' || !isPascal(r.unit) || typeof r.value !== 'number') return ''
  return ` That is ${formatPressure(r.value, { detail: true })}.`
}

/**
 * A list of readings, each with its tag chip, the value, the note and the plain-English line. `inlineHow` also
 * shows each reading's "how we know" line under it (the world pages); otherwise those sit in one folded list.
 */
export function ReadingsCard({ rows, title = 'Conditions', sub = '', nowMs = Date.now(), inlineHow = false, howLabel = 'How we know', footnote, foot, className = '' }) {
  const [open, setOpen] = useState(false)
  const units = useUnits()
  if (!rows.length) return null
  return (
    <section className={`cd ${inlineHow ? 'cd-inline' : ''} ${className}`} aria-label={title}>
      <div className="cd-head"><h3 className="cd-title t-display">{title}</h3><span className="cd-sub t-mono">{sub}</span></div>
      <div className="cd-rows">
        {rows.map((r) => (
          <div key={r.id} className="cd-row">
            <div className="cd-line"><span className="cd-k">{L(r.label)}</span><TagChip tag={r.tag} /></div>
            <div className="cd-v"><Value r={r} />{r.note && <span className="cd-note">{L(r.note)}</span>}</div>
            {r.date && <div className="cd-age t-mono">Measured {new Date(r.date).toISOString().slice(0, 10)} (about), {ageText(r.date, nowMs)} ago. Not live.</div>}
            <div className="cd-plain"><span className="cd-q">What does this mean?</span> {L(r.plain)}{r.earth ? ` ${L(r.earth)}` : ''}{psiLine(r, units)}</div>
            {inlineHow && r.how && <div className="cd-howline"><span className="cd-q">{howLabel}:</span> {L(r.how)}</div>}
          </div>
        ))}
      </div>
      {foot}
      {inlineHow ? (
        <p className="cd-legend">{Object.keys(TAG_WORDS).map((t) => <span key={t}><TagChip tag={t} /> {TAG_WORDS[t]}</span>)}</p>
      ) : (
        <details className="cd-how" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>{howLabel}</summary>
          <ul>
            {rows.map((r) => <li key={r.id}><b>{L(r.label)}</b> <TagChip tag={r.tag} /> {L(r.how)}</li>)}
          </ul>
          <p className="cd-legend">{Object.keys(TAG_WORDS).map((t) => <span key={t}><TagChip tag={t} /> {TAG_WORDS[t]}</span>)}</p>
          {footnote && <p className="cd-legend">{footnote}</p>}
        </details>
      )}
    </section>
  )
}

export function ConditionsCard({ body, site, date, merge, title = 'Conditions', footnote, inlineHow = false }) {
  const rover = body === 'mars' ? roverForSite(site?.key) : undefined
  const rv = useRoverLatest(rover)
  const nowMs0 = (date ?? clockNow()).getTime()
  const roverMerge = useMemo(() => (rv && !isStale(rv, nowMs0) ? (base) => mergeRoverReadings(base, rv, nowMs0) : null), [rv]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useConditions(body, site, date, roverMerge ?? merge)
  const nowMs = (date ?? clockNow()).getTime()
  const foot = rover && rv !== undefined
    ? <p className="cd-foot t-mono">{roverMerge ? `Mars data is not live: NASA publishes ${rv.rover === 'curiosity' ? 'Curiosity' : 'Perseverance'} weather in batches, months after it happens.` : 'No recent rover data. Showing typical conditions.'}</p>
    : null
  return <ReadingsCard rows={rows} title={title} sub={site?.label ?? ''} nowMs={nowMs} inlineHow={inlineHow} footnote={footnote} foot={foot} />
}

/** Compact one-line strip: three or four readings with their tag glyph. */
export function ConditionsStrip({ body, site, date, className = '' }) {
  const [tick, setTick] = useState(0)
  useUnits()
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, [])
  const items = useMemo(() => (site ? conditionsStrip(body, site, date ?? clockNow()) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [body, site?.lat, site?.lon, site?.altKm, site?.key, tick, date ? Math.floor(date.getTime() / 60000) : 0])
  if (!items.length) return null
  return (
    <div className={`cd-strip t-mono ${className}`} aria-label="Conditions">
      {items.map((r) => (
        <span key={r.id} className="cd-chip" title={`${r.label}: ${TAG_WORDS[r.tag]}`}>
          <span className={`cd-g ${r.tag.toLowerCase()}`} aria-label={r.tag.toLowerCase()}>{GLYPH[r.tag]}</span> {r.label.replace(/ \(.*\)/, '')} {readingText(r)}
        </span>
      ))}
    </div>
  )
}
