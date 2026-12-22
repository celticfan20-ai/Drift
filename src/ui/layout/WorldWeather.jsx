import { useEffect, useMemo, useState } from 'react'
import { now as clockNow } from '../../lib/astro/clock.js'
import { navigate } from '../../lib/router.js'
import { WORLD_NAMES, sitesFor, siteFor, conditionsSite, formatLatLon } from '../../lib/conditions/sites.js'
import { solarAt } from '../../lib/conditions/solar.js'
import { educatedGuesses } from '../../lib/conditions/guesses.js'
import { clock12 } from '../../lib/conditions/util.js'
import { ConditionsCard, ReadingsCard } from '../ConditionsCard.jsx'
import { NightButton } from '../Chrome.jsx'
import { L, formatAltitude, useUnits } from '../../lib/units.js'
import { getWorld } from '../../modes/globe/worlds.js'
import WorldMap from './WorldMap.jsx'
import Screen from './Screen.jsx'
import { standPath } from './routes.js'

const toGlobe = (world, s) => navigate(`/globe/${world}?lat=${s.lat}&lon=${s.lon}`)

/** /weather/:world: one named place on one world, its local solar time, a small map, its conditions and our guesses. */
export default function WorldWeather({ world }) {
  useUnits()
  const sites = sitesFor(world)
  const [key, setKey] = useState(() => siteFor(world, new URLSearchParams(window.location.search).get('site'))?.key)
  const site = siteFor(world, key)
  const csite = useMemo(() => conditionsSite(site), [site])
  const [now, setNow] = useState(() => clockNow())
  useEffect(() => { const id = setInterval(() => { if (!document.hidden) setNow(clockNow()) }, 15000); return () => clearInterval(id) }, [])
  const minute = Math.floor(now.getTime() / 60000)
  const sol = useMemo(() => solarAt(world, site.lat, site.lon, now), [world, site, now])
  const guesses = useMemo(() => educatedGuesses(world, site, new Date(minute * 60000)), [world, site, minute])
  const pick = (k) => { setKey(k); window.history.replaceState({}, '', `/weather/${world}${k === sites[0].key ? '' : `?site=${k}`}`) }
  const name = WORLD_NAMES[world]
  const height = site.altKm ? `, ${formatAltitude(site.altKm)} above the 1-bar level` : !site.surface ? ', at the 1-bar level' : ''
  return (
    <Screen title={name} back={{ label: 'Weather', onClick: () => navigate('/weather') }} right={<NightButton />} className="ww">
      {sites.length > 1 && (
        <div className="seg ww-seg" role="group" aria-label={`${name} site`}>
          {sites.map((s) => <button key={s.key} aria-pressed={s.key === site.key} className={s.key === site.key ? 'on' : ''} onClick={() => pick(s.key)}>{s.name.replace(' Crater', '')}</button>)}
        </div>
      )}
      <section className="ww-head" aria-label="Place">
        <p className="ww-place t-display">{site.name}</p>
        <p className="ww-coord t-mono">{formatLatLon(site.lat, site.lon)}{L(height)}</p>
        <p className="ww-why">{L(site.why)}</p>
        {sol && (
          <>
            <p className="ww-time">Local solar time: <b className="t-mono">{clock12(sol.hours)}</b> here{sol.approx ? ' (approximate)' : ''}</p>
            <p className="ww-tnote">Local solar time is the time by the Sun at this exact spot. It is different from clock time on Earth.{world === 'mars' ? ' (The Mars clock below is mean solar time, which can differ by up to about 50 minutes.)' : ''}</p>
          </>
        )}
      </section>
      <div className="ww-map">
        <WorldMap world={world} site={site} date={now} label={`Map of ${name}, centred on ${site.name}, with day and night shading`} />
        <div className="ww-map-side">
          <p className="ww-map-note">{sol ? (sol.el > 0 ? `Daytime here: the Sun is ${Math.round(sol.el)}° up.` : `Night here: the Sun is ${Math.round(-sol.el)}° below the horizon.`) : ''}</p>
          {standPath(world, site.key) && <button className="ww-globe btn" onClick={() => navigate(`${standPath(world, site.key)}?from=weather`)}>Stand here</button>}
          {getWorld(world) && <button className="ww-globe btn" onClick={() => toGlobe(world, site)}>Show on globe</button>}
        </div>
      </div>
      <ConditionsCard body={world} site={csite} title="Conditions here" inlineHow />
      <h2 className="wx-h t-display ww-h">More educated guesses</h2>
      <p className="ww-lede">Nobody measures these at this spot today. Each one is worked out with a simple model, and says how.</p>
      <ReadingsCard rows={guesses} title="Estimates" sub={site.name} inlineHow howLabel="How we guess" nowMs={now.getTime()} />
    </Screen>
  )
}
