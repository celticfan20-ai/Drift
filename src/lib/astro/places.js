// The name of what is below a point on Earth, from a half-degree grid made from Natural Earth (public domain).
let grid = null
export async function loadPlaces(signal) {
  if (grid) return grid
  const r = await fetch('/data/places.json', { signal }); if (!r.ok) throw new Error('no place names')
  return (grid = await r.json())
}
const at = (row, x) => { for (let i = 0; i < row.length; i += 2) { x -= row[i + 1]; if (x < 0) return row[i] } return 0 }
/** { name, region } or null: "the South Pacific", "Brazil" + "the Amazon Basin". */
export function placeAt(g, lat, lon) {
  if (!g) return null
  const x = Math.min(g.w - 1, Math.max(0, Math.floor((((lon + 540) % 360) / 360) * g.w))), y = Math.min(g.h - 1, Math.max(0, Math.floor((90 - lat) / 180 * g.h)))
  const name = g.names[at(g.main[y], x)], region = g.names[at(g.region[y], x)]
  return name || region ? { name: name || region, region: name && region ? region : '' } : null
}
