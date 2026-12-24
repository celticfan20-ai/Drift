/** A small real globe of a world (scripts/build-map.py), or for one without a map, a round cut of its place's picture. */
export default function Globe({ world, size = 48 }) {
  return (
    <span className={`gl ${world.id}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src={world.card ? `/watch/cards/${world.card}.webp` : `/home/globes/${world.id}.webp`} alt="" loading="lazy" decoding="async" />
      {world.id === 'saturn' && <svg viewBox="0 0 100 100"><path d="M10 58 A44 9 -14 0 0 92 40" /></svg>}
    </span>
  )
}
