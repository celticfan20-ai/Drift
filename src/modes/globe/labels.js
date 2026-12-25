// Which side of its pin each label goes. Right by default, left past the middle of the screen; the other side
// when that would run into a neighbour's pin or label. A label keeps its side until it has to move, so it never flickers.
const GAP = 12, TALL = 16
const box = (p, flip) => (flip ? [p.x - GAP - p.w, p.x - GAP] : [p.x + GAP, p.x + GAP + p.w])
const hits = ([a, b], y, o, placed) => {
  if (Math.abs(o.y - y) >= TALL) return false
  if (o.x + 9 > a && o.x - 9 < b) return true
  if (!placed || !o.w) return false
  const [c, d] = box(o, o.flip)
  return c < b && d > a
}

/** pins: [{x, y, w (label width, 0 = hidden), flip (side now)}]. Sets flip on each. */
export function placeLabels(pins, W) {
  pins.forEach((p, i) => {
    if (!p.w) { p.flip = p.x > W * 0.58; return }
    const cost = (f) => {
      const b = box(p, f)
      let c = b[0] < 4 || b[1] > W - 4 ? 3 : 0
      pins.forEach((o, j) => { if (j !== i && hits(b, p.y, o, j < i)) c += 2 })
      return c + (f !== p.x > W * 0.58 ? 0.5 : 0) + (f !== p.flip ? 0.6 : 0)
    }
    p.flip = cost(true) < cost(false)
  })
}
