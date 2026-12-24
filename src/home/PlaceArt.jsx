/** A real view of the place from inside the app, in daylight, darkened to how high the Sun stands there now. */
export default function PlaceArt({ site, sun }) {
  const t = Math.max(0, Math.min(1, (sun.alt + 10) / 30)), light = 0.2 + 0.8 * t * t * (3 - 2 * t)
  return <img className="art" src={`/home/mars-${site}.webp`} alt="" decoding="async" style={{ objectFit: 'cover', filter: `brightness(${light.toFixed(2)}) saturate(${(0.45 + 0.55 * light).toFixed(2)})` }} />
}
