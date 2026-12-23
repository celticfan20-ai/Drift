// Vercel serverless function: latest public rover weather summary from NASA's PDS Atmospheres node.
// GET /api/mars-latest?rover=perseverance|curiosity  ->  small JSON; cached at the edge for a day; fails soft ({ ok:false }).
// The archive is slow and sometimes stalls, so the whole answer has one deadline (DEADLINE_MS, under the limit in vercel.json).
// The app never waits for it: it shows the summary shipped with it (public/data/mars-latest-*.json) and swaps in a newer one.
// The NASA archive sends no CORS headers and its files are megabytes, so a browser cannot read them directly.
import { summarizeMedaPressure, summarizeMedaAirTemp, summarizeRemsTab, lastDir, solToDate } from '../src/lib/conditions/marsData.js'

const HOST = 'https://atmos.nmsu.edu/PDS/data'
const M20 = `${HOST}/PDS4/Mars2020/mars2020_meda`
const MSL = `${HOST}/mslrem_1001/DATA`

const DEADLINE_MS = 24000
const TRY_MS = 10000

async function get(url, over, tries = 3) {
  let err
  for (let i = 0; i < tries && !over.aborted; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.any([over, AbortSignal.timeout(TRY_MS)]), headers: { 'user-agent': 'drift-conditions/1.0' } })
      if (r.ok) return await r.text()
      err = new Error(`${r.status} ${url}`)
      if (r.status === 404) break
    } catch (e) { err = e }
    if (i < tries - 1 && !over.aborted) await new Promise((res) => setTimeout(res, 400 * (i + 1))) // the archive resets connections now and then
  }
  throw over.aborted ? new Error('the NASA archive did not answer in time') : err
}

async function latestSolDir(base, over) {
  const block = lastDir(await get(`${base}/`, over), /href="(sol_\d+_\d+)\/"/g)
  const solDir = lastDir(await get(`${base}/${block}/`, over), /href="(sol_\d+)\/"/g)
  return { block, solDir, sol: parseInt(solDir.slice(4), 10) }
}

/** The newest sol of a MEDA data set that has the file we want (a few sols back at most): { sol, value } or null. */
async function newestMeda(set, name, summarize, over) {
  const dir = await latestSolDir(`${M20}/${set}`, over)
  for (let s = dir.sol; s > dir.sol - 4 && !over.aborted; s--) {
    const pad = String(s).padStart(4, '0')
    try {
      const value = summarize(await get(`${M20}/${set}/${dir.block}/sol_${pad}/WE__${pad}___________${name}P01.CSV`, over, 2))
      if (value) return { sol: s, value }
    } catch { /* try the sol before */ }
  }
  return null
}

async function perseverance(over) {
  // the two data sets are asked side by side: one after the other took up to a minute
  const [ps, at] = (await Promise.allSettled([
    newestMeda('data_derived_env', 'DER_PS__________________', summarizeMedaPressure, over),
    newestMeda('data_calibrated_env', 'CAL_ATS_________________', summarizeMedaAirTemp, over),
  ])).map((r) => (r.status === 'fulfilled' ? r.value : null))
  if (!ps && !at) throw new Error(over.aborted ? 'the NASA archive did not answer in time' : 'no MEDA sol found')
  return { sol: Math.max(ps?.sol ?? 0, at?.sol ?? 0), pressure: ps?.value ?? null, airTemp: at?.value ?? null, wind: null, pressureSol: ps?.sol ?? null, airTempSol: at?.sol ?? null, files: 'MEDA DER_PS + CAL_ATS', ...(!(ps && at) && { partial: true }) }
}

async function curiosity(over) {
  const block = lastDir(await get(`${MSL}/`, over), /href="(SOL_\d+_\d+)\/"/g)
  const solDir = lastDir(await get(`${MSL}/${block}/`, over), /href="(SOL\d+)\/"/g)
  const sol = parseInt(solDir.slice(3), 10)
  const listing = await get(`${MSL}/${block}/${solDir}/`, over)
  const file = /href="(RME_\d+RMD\d+_+P\d\.TAB)"/.exec(listing)?.[1]
  if (!file) throw new Error('no REMS MODRDR file')
  const s = summarizeRemsTab(await get(`${MSL}/${block}/${solDir}/${file}`, over))
  return { sol, pressure: s.pressure, airTemp: s.airTemp && { ...s.airTemp, lmstFrom: s.lmstFrom, lmstTo: s.lmstTo }, wind: s.wind && s.wind.n > 0 ? s.wind : null, files: 'REMS MODRDR (RMD)' }
}

export default async function handler(req, res) {
  const rover = req.query?.rover === 'curiosity' ? 'curiosity' : 'perseverance'
  const over = AbortSignal.timeout(DEADLINE_MS)
  try {
    const d = await (rover === 'curiosity' ? curiosity(over) : perseverance(over))
    // NASA adds to this archive in batches, months apart: once a day is plenty
    res.setHeader('Cache-Control', d.partial ? 'public, s-maxage=3600' : 'public, s-maxage=86400, stale-while-revalidate=604800')
    res.status(200).json({ ok: true, rover, ...d, date: solToDate(rover, d.sol).toISOString(), fetchedAt: new Date().toISOString(), source: 'NASA PDS Atmospheres node (atmos.nmsu.edu)' })
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600')
    res.status(200).json({ ok: false, rover, error: String(e?.message || e).slice(0, 200) })
  }
}
