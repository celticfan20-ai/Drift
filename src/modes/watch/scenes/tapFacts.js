// Tap for facts in the scenes that are drawn whole: a tap becomes a direction, and the scene's own numbers say what lies that way.
import { norm, dot, sub, add, mul, clamp } from '../engine/look.js'
const D = Math.PI / 180, LIGHT_SUN = { iss: 'Up here there is no air to scatter its light, so the Sun is white in a black sky. It rises and sets about 16 times a day.', moon: 'Pure white in a black sky, because there is no air to scatter its light. One lunar day, from sunrise to sunrise, takes about a month.', jupiter: 'Five times farther than from Earth: a fifth as wide, and about 27 times fainter.', saturn: 'Almost ten times farther than from Earth: a tenth as wide, and about 90 times fainter. Still far brighter than a full Moon.' }
export const sunCard = (where) => ({ name: 'The Sun', fact: LIGHT_SUN[where] })
/** Distance along a ray (from p, unit direction d) to a ball at the origin, or null. squash: how much a flattened world is stretched along z to make it a ball. */
export function hitBall(p, d, r, squash = 1) {
  const q = [p[0], p[1], p[2] * squash], e = [d[0], d[1], d[2] * squash], a = dot(e, e), b = dot(q, e), k = b * b - a * (dot(q, q) - r * r); if (k < 0) return null
  const t = (-b - Math.sqrt(k)) / a; return t > 0 ? t : null
}
export const apart = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) / D
/** Shortest distance between a ray and a short line from b along unit g. */
export function rayGap(p, d, b, g, len) { let best = 1e9; for (let i = 0; i <= 6; i++) { const v = sub(add(b, mul(g, len * i / 6)), p), t = Math.max(0, dot(v, d)); best = Math.min(best, Math.hypot(...sub(v, mul(d, t)))) } return best }
/** Gives a scene tap-for-facts: what(direction, slack in degrees for a fingertip) returns { name, fact } or null. The same thing tapped twice puts the card away. */
export function tapFacts(scene, what) {
  const s = scene.stage, say = scene.readout.bind(scene)
  s.onTap = (e) => {
    const u = scene.u; if (!u || !scene.ready) return
    const b = s.renderer.domElement.getBoundingClientRect(), T = u.uTan.value, x = ((e.clientX - b.left) / b.width * 2 - 1) * T.x, y = (1 - (e.clientY - b.top) / b.height * 2) * T.y, [r, up, f] = ['uR', 'uU', 'uF'].map((k) => u[k].value.toArray())
    const c = what(norm(add(f, add(mul(r, x), mul(up, y)))), Math.atan(T.x) / D * 2 * 26 / b.width) || null
    scene.card = c && c.name !== scene.card?.name ? c : null; scene.changed?.()
  }
  scene.readout = () => { const o = say(); return o && { ...o, card: scene.card } }
}
