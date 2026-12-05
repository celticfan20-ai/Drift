// Helper for screenshots: find moments at a site with given sky conditions. node scripts/find-moments.mjs [site]
import { sunAtSite } from '../src/lib/astro/site.js'
import { galacticCentreAtSite, moonsFromSite, findTransits } from '../src/lib/astro/skyobjects.js'
const site = process.argv[2] || 'jezero'
const t0 = Date.UTC(2026, 11, 5, 0, 0, 0)
const out = {}
for (let m = 0; m < 3 * 1480; m += 5) {
  const d = new Date(t0 + m * 60000)
  const sun = sunAtSite(site, d)
  const gc = galacticCentreAtSite(site, d)
  const mo = moonsFromSite(site, d).find((x) => x.id === 'phobos')
  if (!out.mw && sun.alt < -30 && gc.alt > 30) out.mw = [d.toISOString(), sun.alt.toFixed(1), gc.alt.toFixed(1), gc.az.toFixed(0)]
  if (!out.day && sun.alt > 45) out.day = [d.toISOString(), sun.alt.toFixed(1)]
  if (!out.sunset && sun.alt < 0 && sun.alt > -1.5 && sun.az > 180) out.sunset = [d.toISOString(), sun.alt.toFixed(1), sun.az.toFixed(0)]
  if (!out.twi && sun.alt < -6 && sun.alt > -8 && sun.az > 180) out.twi = [d.toISOString(), sun.alt.toFixed(1)]
  if (!out.phobos && sun.alt < -25 && mo.alt > 35 && mo.illuminatedFraction > 0.4) out.phobos = [d.toISOString(), mo.alt.toFixed(0), mo.az.toFixed(0), (mo.illuminatedFraction * 100).toFixed(0) + '%']
}
console.log(out)
const tr = findTransits(site, 'phobos', new Date(t0), { sols: 700, stepS: 30 })
console.log('transits', tr.length, tr.slice(0, 3).map((x) => [x.at.toISOString(), x.minSepDeg.toFixed(3), x.coverage.toFixed(2), ((x.end - x.start) / 1000) + 's']))
