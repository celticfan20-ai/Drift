import { useMemo } from 'react'
import { MARS_SITES } from '../../lib/astro/mars.js'
import { conditions } from '../../lib/conditions/index.js'
import { WEATHER_WORLDS, WORLD_NAMES, siteFor, conditionsSite } from '../../lib/conditions/sites.js'
import { now as clockNow } from '../../lib/astro/clock.js'
import { mergeRoverReadings, isStale } from '../../lib/conditions/marsData.js'
import { navigate } from '../../lib/router.js'
import { ConditionsCard, TagChip, useConditions, useRoverLatest } from '../ConditionsCard.jsx'
import { IconChevron } from '../Icons.jsx'
import { NightButton } from '../Chrome.jsx'
import Screen from './Screen.jsx'
import { L, readingText, useUnits } from '../../lib/units.js'

// The Weather screen: Mars at Jezero first (real rover data when fresh), then every other world as its named place,
// one number and its tag. Each row opens that world's page at /weather/:world.
const KEY = { moon: 'temp', mercury: 'temp', venus: 'temp', jupiter: 'wind', saturn: 'wind', titan: 'temp', io: 'temp', europa: 'temp', uranus: 'temp', neptune: 'wind' }
const OTHERS = WEATHER_WORLDS.filter((w) => w !== 'mars')

export default function Weather() {
  useUnits()
  const rv = useRoverLatest('perseverance')
  const nowMs = Date.now()
  const merge = useMemo(() => (rv && !isStale(rv, nowMs) ? (base) => mergeRoverReadings(base, rv, nowMs) : null), [rv]) // eslint-disable-line react-hooks/exhaustive-deps
  const j = MARS_SITES.jezero
  const site = useMemo(() => ({ key: 'jezero', lat: j.lat, lon: j.lonEast, label: 'Jezero Crater' }), [j])
  const rows = useConditions('mars', site, undefined, merge)
  const dust = rows.find((r) => r.id === 'dust'), season = rows.find((r) => r.id === 'ls')
  const list = useMemo(() => OTHERS.map((w) => {
    const s = siteFor(w)
    const all = conditions(w, conditionsSite(s), clockNow())
    return { world: w, name: WORLD_NAMES[w], place: s.name, row: all.find((r) => r.id === KEY[w]) || all[0] }
  }), [])
  return (
    <Screen title="Weather" lede="What it is like out there, with how we know." right={<NightButton />}>
      <div className="wx-top">
        <ConditionsCard body="mars" site={site} title="Mars · Jezero" merge={merge} />
        <button className="wx-more" onClick={() => navigate('/weather/mars')}>What do these mean? <IconChevron /></button>
      </div>
      <div className="wx-chips" role="group" aria-label="Dust and season">
        {dust && <span className="wx-chip t-mono"><b>Dust</b> {readingText(dust)} <TagChip tag={dust.tag} /></span>}
        {season && <span className="wx-chip t-mono"><b>Season</b> {season.display}{season.note ? ` · ${L(season.note)}` : ''} <TagChip tag={season.tag} /></span>}
      </div>
      <h2 className="wx-h t-display">Other worlds</h2>
      <ul className="wx-list">
        {list.map((o) => (
          <li key={o.world}>
            <button className="wx-row" onClick={() => navigate(`/weather/${o.world}`)} aria-label={`${o.name}, ${o.place}: weather`}>
              <span className="wx-name">{o.name}<span className="wx-place">{o.place}</span></span>
              <span className="wx-val t-mono">{o.row ? <><span className="wx-k">{o.row.label}</span> {readingText(o.row)}</> : '–'}</span>
              {o.row && <TagChip tag={o.row.tag} />}
              <IconChevron />
            </button>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
