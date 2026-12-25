// Reading and packing NASA's station track. Kept apart from iss.js because /api/iss uses it on the server, where astronomy-engine
// does not load (its ES build crashes the function): nothing here may import a package.

/** The NASA text file (CCSDS OEM) -> { created, rows: [[ms, x, y, z, vx, vy, vz], …] } in km and km/s, J2000 frame. */
export function parseOem(text) {
  if (!/OBJECT_NAME\s*=\s*ISS/.test(text) || !/REF_FRAME\s*=\s*EME2000/.test(text)) throw new Error('not an ISS J2000 ephemeris')
  const created = /CREATION_DATE\s*=\s*(\S+)/.exec(text)?.[1]
  const rows = []
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/)
    if (p.length < 7 || !/^\d{4}-\d\d-\d\dT/.test(p[0])) continue
    const r = [Date.parse(p[0].slice(0, 23) + 'Z'), ...p.slice(1, 7).map(Number)]
    if (r.every(Number.isFinite) && Math.abs(Math.hypot(r[1], r[2], r[3]) - 6790) < 200) rows.push(r)
  }
  if (rows.length < 10) throw new Error('no track in the file')
  rows.sort((a, b) => a[0] - b[0])
  return { created: created ? new Date(created.slice(0, 23) + 'Z').toISOString() : null, rows }
}

/** Small JSON: metres and mm/s as integers, times as seconds from t0. Keeps at most one point every `step` seconds. */
export function packTrack({ created, rows }, from = -Infinity, to = Infinity, step = 230) {
  const keep = []; let last = -Infinity
  for (const r of rows) if (r[0] >= from && r[0] <= to && r[0] - last >= step * 1000) { keep.push(r); last = r[0] }
  const t0 = keep[0][0]
  return { created, t0, rows: keep.map((r) => [Math.round((r[0] - t0) / 1000), ...r.slice(1, 4).map((v) => Math.round(v * 1000)), ...r.slice(4).map((v) => Math.round(v * 1e6))]) }
}
export const unpackTrack = (p) => ({ created: p.created, rows: p.rows.map((r) => [p.t0 + r[0] * 1000, r[1] / 1000, r[2] / 1000, r[3] / 1000, r[4] / 1e6, r[5] / 1e6, r[6] / 1e6]) })
