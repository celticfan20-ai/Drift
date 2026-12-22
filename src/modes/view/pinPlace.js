// Keeps sky labels (Saturn, Earth, moons, the Station's hotspots) clear of the title, time, buttons and switch.
const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t

/**
 * Where a pin's text can go: 'right' of its dot, 'left' of it, or null when neither is free (hide the pin).
 * p: dot, CSS px. size: { w, h } of the text. gap: dot centre to text. dot: radius of the dot. blocks: rects { l, t, r, b }.
 */
export function placeLabel(p, { w, h }, { gap, dot, width, blocks }) {
  const free = (r) => !blocks.some((b) => hit(r, b))
  if (!free({ l: p.x - dot, r: p.x + dot, t: p.y - dot, b: p.y + dot })) return null
  const t = p.y - h / 2 - 2, b = p.y + h / 2 + 2
  if (p.x + gap + w <= width - 4 && free({ l: p.x, r: p.x + gap + w, t, b })) return 'right'
  if (p.x - gap - w >= 4 && free({ l: p.x - gap - w, r: p.x, t, b })) return 'left'
  return null
}

const PAD = 6
/** Moves pins each frame. Sizes are read from the page only a few times a second. */
export function createPinPlacer(root) {
  let at = -1e9, blocks = [], sizes = new WeakMap()
  // taken: labels already placed this frame (none may cover another). clear: extra gap for something with a visible size.
  return (el, p, taken = [], clear = 0) => {
    const now = performance.now()
    if (now - at > 200) {
      at = now; sizes = new WeakMap()
      blocks = [...root.querySelectorAll('.tb button, .tb-mid > *, .st-cap')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height)
        .map((r) => ({ l: r.left - PAD, r: r.right + PAD, t: r.top - PAD, b: r.bottom + PAD }))
    }
    let side = null
    if (p) {
      let s = sizes.get(el)
      if (!s) { const q = el.querySelector('.v-pin-label'); s = { w: q.offsetWidth, h: q.offsetHeight, big: el.classList.contains('show') || !el.classList.contains('tag') }; sizes.set(el, s) }
      const gap = (s.big ? 18 : 10) + clear
      side = placeLabel(p, s, { gap, dot: s.big ? 14 : 3, width: root.clientWidth, blocks: taken.length ? blocks.concat(taken) : blocks })
      if (side) taken.push({ l: side === 'left' ? p.x - gap - s.w : p.x - 2, r: side === 'left' ? p.x + 2 : p.x + gap + s.w, t: p.y - s.h / 2, b: p.y + s.h / 2 })
    }
    if (side) { el.style.transform = `translate(${p.x}px, ${p.y}px)`; el.classList.toggle('flip', side === 'left') }
    // a label in the way goes at once; one that simply set or left the view fades
    el.style.visibility = p && !side ? 'hidden' : ''
    el.style.opacity = side ? 1 : 0
    el.style.pointerEvents = side ? 'auto' : 'none'
  }
}
