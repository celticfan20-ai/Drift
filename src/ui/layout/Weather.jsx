import { useMemo, useState } from 'react'
import { MARS_SITES } from '../../lib/astro/mars.js'
import { conditions } from '../../lib/conditions/index.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { mergeRoverReadings, isStale } from '../../lib/conditions/marsData.js'
import { ConditionsCard, TagChip, useConditions, useRoverLatest } from '../ConditionsCard.jsx'
import { IconChevron } from '../Icons.jsx'
import { NightButton } from '../Chrome.jsx'
import Screen from './Screen.jsx'
import { L, readingText, useUnits } from '../../lib/units.js'
import { Sheet } from './Sheet.jsx'

// The Weather screen: Mars at Jezero first (real rover data when fresh), then every other world as one number plus its tag.
const OTHERS = [
  { body: 'moon', name: 'Moon', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Sub-Earth point' } },
  { body: 'venus', name: 'Venus', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Surface' } },
  { body: 'mercury', name: 'Mercury', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Equator' } },
  { body: 'jupiter', name: 'Jupiter', key: 'wind', site: { lat: 7.5, lon: 0, altKm: 0, label: 'Cloud tops' } },
  { body: 'saturn', name: 'Saturn', key: 'wind', site: { lat: 0, lon: 0, altKm: 0, label: 'Cloud tops' } },
  { body: 'titan', name: 'Titan', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Surface' } },
  { body: 'io', name: 'Io', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Surface' } },
  { body: 'europa', name: 'Europa', key: 'temp', site: { lat: 0, lon: 0, altKm: 0, label: 'Surface' } },
]
const fmt = (r) => readingText(r)

export default function Weather() {
  const [open, setOpen] = useState(null)
  useUnits()
  const rv = useRoverLatest('perseverance')
  const nowMs = Date.now()
  const merge = useMemo(() => (rv && !isStale(rv, nowMs) ? (base) => mergeRoverReadings(base, rv, nowMs) : null), [rv]) // eslint-disable-line react-hooks/exhaustive-deps
  const j = MARS_SITES.jezero
  const site = useMemo(() => ({ key: 'jezero', lat: j.lat, lon: j.lonEast, label: 'Jezero Crater' }), [j])
  const rows = useConditions('mars', site, undefined, merge)
  const dust = rows.find((r) => r.id === 'dust'), season = rows.find((r) => r.id === 'ls')
  const list = useMemo(() => OTHERS.map((o) => {
    const all = conditions(o.body, o.site, clockNow())
    return { ...o, row: all.find((r) => r.id === o.key) || all[0] }
  }), [])
  const sel = open === 'mars' ? { body: 'mars', name: 'Mars · Jezero', site } : OTHERS.find((o) => o.body === open)
  return (
    <Screen title="Weather" lede="What it is like out there, with how we know." right={<NightButton />}>
      <div className="wx-top">
        <ConditionsCard body="mars" site={site} title="Mars · Jezero" merge={merge} />
        <button className="wx-more" onClick={() => setOpen('mars')}>What do these mean? <IconChevron /></button>
      </div>
      <div className="wx-chips" role="group" aria-label="Dust and season">
        {dust && <span className="wx-chip t-mono"><b>Dust</b> {fmt(dust)} <TagChip tag={dust.tag} /></span>}
        {season && <span className="wx-chip t-mono"><b>Season</b> {season.display}{season.note ? ` · ${L(season.note)}` : ''} <TagChip tag={season.tag} /></span>}
      </div>
      <h2 className="wx-h t-display">Other worlds</h2>
      <ul className="wx-list">
        {list.map((o) => (
          <li key={o.body}>
            <button className="wx-row" onClick={() => setOpen(o.body)} aria-label={`${o.name} conditions`}>
              <span className="wx-name">{o.name}</span>
              <span className="wx-val t-mono">{o.row ? <><span className="wx-k">{o.row.label}</span> {fmt(o.row)}</> : '–'}</span>
              {o.row && <TagChip tag={o.row.tag} />}
              <IconChevron />
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!sel} onClose={() => setOpen(null)} title={sel?.name}>
        {sel && <ConditionsCard body={sel.body} site={sel.site} title="Conditions" merge={sel.body === 'mars' ? merge : undefined} />}
      </Sheet>
    </Screen>
  )
}
