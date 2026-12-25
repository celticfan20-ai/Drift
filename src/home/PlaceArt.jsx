/** A real view of the place from inside the app, in daylight, dimmed to how high the Sun stands there now, but never so dark that you cannot see it. */
export default function PlaceArt({ site, sun }) {
  const t = Math.max(0, Math.min(1, (sun.alt + 10) / 30)), light = 0.46 + 0.54 * t * t * (3 - 2 * t)
  return <img className="art" src={`/home/mars-${site}.webp`} alt="" decoding="async" style={{ objectFit: 'cover', filter: `brightness(${light.toFixed(2)}) saturate(${(0.45 + 0.55 * light).toFixed(2)})` }} />
}
