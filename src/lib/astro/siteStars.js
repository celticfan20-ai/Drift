// The catalogued stars as seen from a site. Kept out of site.js so the star list is not part of the first download.
import { STARS } from './stars.data.js'
import { bodyFrame, getSite, toHorizon } from './site.js'

const D2R = Math.PI / 180
// Pre-computed unit vectors for the catalogue (J2000).
const STAR_VECS = STARS.map(([ra, dec]) => {
  const a = ra * D2R, d = dec * D2R
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
})

/**
 * Every catalogued star's altitude/azimuth from the site. Uses the world's real
 * spin axis, so Mars's north pole sits near Deneb, not Polaris. Stars are so far
 * away that no parallax is applied.
 */
export function starsAtSite(placeId, date = new Date(), { minAlt = -90, maxMag = 99 } = {}) {
  const s = getSite(placeId)
  const R = bodyFrame(s.body, date)
  const out = []
  for (let i = 0; i < STARS.length; i++) {
    const [ra, dec, mag, bv, name] = STARS[i]
    if (mag > maxMag) continue
    const { alt, az } = toHorizon(R(STAR_VECS[i]), s.lat, s.lonEast)
    if (alt < minAlt) continue
    out.push({ alt, az, mag, bv, name, ra, dec })
  }
  return out
}
