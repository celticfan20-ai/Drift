// Vercel serverless function: NASA's published trajectory of the International Space Station, cut down to what the Watch scene needs.
// GET /api/iss -> { ok, created, t0, rows } for the next two days; cached at the edge for 3 h; fails soft ({ ok:false }).
import { parseOem, packTrack } from '../src/lib/astro/issTrack.js'

const DEADLINE_MS = 8000 // the app stops waiting after 9 s and uses the copy it has
const URL_ = 'https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt'

export default async function handler(req, res) {
  let err
  const over = AbortSignal.timeout(DEADLINE_MS)
  for (let i = 0; i < 2 && !over.aborted; i++) {
    try {
      const r = await fetch(URL_, { signal: AbortSignal.any([over, AbortSignal.timeout(5000)]), headers: { 'user-agent': 'drift-watch/1.0' } })
      if (!r.ok) throw new Error(`${r.status}`)
      const oem = parseOem(await r.text()), now = Date.now()
      const inside = now < oem.rows[oem.rows.length - 1][0] - 36e5
      const p = inside ? packTrack(oem, now - 36e5, now + 48 * 36e5) : packTrack({ ...oem, rows: oem.rows.slice(-40) })
      res.setHeader('Cache-Control', 'public, s-maxage=10800, stale-while-revalidate=86400')
      res.status(200).json({ ok: true, ...p, source: 'NASA Johnson Space Center, TOPO (public trajectory data)' })
      return
    } catch (e) { err = e; await new Promise((s) => setTimeout(s, 300)) }
  }
  res.setHeader('Cache-Control', 'public, s-maxage=600')
  res.status(200).json({ ok: false, error: String(err?.message || err).slice(0, 200) })
}
