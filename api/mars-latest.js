// Vercel serverless function: latest public rover weather summary from NASA's PDS Atmospheres node.
// GET /api/mars-latest?rover=perseverance|curiosity  ->  small JSON; cached at the edge for 6 h; fails soft ({ ok:false }).
// The NASA archive sends no CORS headers and its files are megabytes, so a browser cannot read them directly.
import { summarizeMedaPressure, summarizeMedaAirTemp, summarizeRemsTab, lastDir, solToDate } from '../src/lib/conditions/marsData.js'

const HOST = 'https://atmos.nmsu.edu/PDS/data'
const M20 = `${HOST}/PDS4/Mars2020/mars2020_meda`
const MSL = `${HOST}/mslrem_1001/DATA`

async function get(url, tries = 4) {
  let err
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'drift-conditions/1.0' } })
      if (r.ok) return await r.text()
      err = new Error(`${r.status} ${url}`)
      if (r.status === 404) break
    } catch (e) { err = e }
    await new Promise((res) => setTimeout(res, 400 * (i + 1))) // the archive resets connections now and then
  }
  throw err
}

async function latestSolDir(base) {
  const block = lastDir(await get(`${base}/`), /href="(sol_\d+_\d+)\/"/g)
  const solDir = lastDir(await get(`${base}/${block}/`), /href="(sol_\d+)\/"/g)
  return { block, solDir, sol: parseInt(solDir.slice(4), 10) }
}

async function perseverance() {
  // pressure: newest derived sol that actually has a PS file (try a few sols back)
  const der = await latestSolDir(`${M20}/data_derived_env`)
  let pressure = null, psSol = null
  for (let s = der.sol; s > der.sol - 4 && !pressure; s--) {
    const pad = String(s).padStart(4, '0')
    const dir = `${M20}/data_derived_env/${der.block}/sol_${pad}`
    try { pressure = summarizeMedaPressure(await get(`${dir}/WE__${pad}___________DER_PS__________________P01.CSV`, 2)); psSol = s } catch { /* try the sol before */ }
  }
  let airTemp = null
  let atSol = null
  const cal = await latestSolDir(`${M20}/data_calibrated_env`).catch(() => null)
  for (let s = cal?.sol; cal && s > cal.sol - 4 && !airTemp; s--) {
    const pad = String(s).padStart(4, '0')
    try { airTemp = summarizeMedaAirTemp(await get(`${M20}/data_calibrated_env/${cal.block}/sol_${pad}/WE__${pad}___________CAL_ATS_________________P01.CSV`, 2)); atSol = s } catch { /* previous sol */ }
  }
  const sol = Math.max(psSol ?? 0, atSol ?? 0)
  if (!sol) throw new Error('no MEDA sol found')
  return { sol, pressure, airTemp, wind: null, pressureSol: psSol, airTempSol: atSol, files: 'MEDA DER_PS + CAL_ATS' }
}

async function curiosity() {
  const block = lastDir(await get(`${MSL}/`), /href="(SOL_\d+_\d+)\/"/g)
  const solDir = lastDir(await get(`${MSL}/${block}/`), /href="(SOL\d+)\/"/g)
  const sol = parseInt(solDir.slice(3), 10)
  const listing = await get(`${MSL}/${block}/${solDir}/`)
  const file = /href="(RME_\d+RMD\d+_+P\d\.TAB)"/.exec(listing)?.[1]
  if (!file) throw new Error('no REMS MODRDR file')
  const s = summarizeRemsTab(await get(`${MSL}/${block}/${solDir}/${file}`, 3))
  return { sol, pressure: s.pressure, airTemp: s.airTemp && { ...s.airTemp, lmstFrom: s.lmstFrom, lmstTo: s.lmstTo }, wind: s.wind && s.wind.n > 0 ? s.wind : null, files: 'REMS MODRDR (RMD)' }
}

export default async function handler(req, res) {
  const rover = req.query?.rover === 'curiosity' ? 'curiosity' : 'perseverance'
  try {
    const d = await (rover === 'curiosity' ? curiosity() : perseverance())
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    res.status(200).json({ ok: true, rover, ...d, date: solToDate(rover, d.sol).toISOString(), fetchedAt: new Date().toISOString(), source: 'NASA PDS Atmospheres node (atmos.nmsu.edu)' })
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=300')
    res.status(200).json({ ok: false, rover, error: String(e?.message || e).slice(0, 200) })
  }
}
