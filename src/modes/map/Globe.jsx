/** A small real globe of a world (scripts/build-map.py), or for one without a map, a round cut of its place's picture. */
export default function Globe({ world, size = 48 }) {
  const src = world.card ? `/watch/cards/${world.card}.webp` : `/home/globes/${world.id === 'saturn' ? 'saturn-rings' : world.id}.webp`
  return <span className={`gl ${world.id}`} style={{ width: size, height: size }} aria-hidden="true"><img src={src} alt="" loading="lazy" decoding="async" /></span>
}
