// Art direction for the Station view, in one place. Everything here is a plain number you can tweak.
// The cloud field is laid out in the view's own frame (azimuth measured from where the camera faces, distance in km,
// height as km above the 1-bar level), so a composition survives the slow turn that follows the Sun.
//
//   camera.horizon      where the horizon sits, as a fraction of the frame height from the top (0.42 = deck fills the lower 58 %)
//   camera.fov          vertical field of view, degrees
//   sun.screen          where the low Sun should sit in the frame (x, y as fractions from the top-left); it fades back to
//                       the plain horizon framing as the Sun climbs past sun.hold degrees
//   towers[]            { az, dist, h, w, anvil }  az: degrees right (+) or left (-) of the view axis, dist km, h top height km,
//                       w width km at the bulge, anvil: 0..1 how far the top spreads
//   deck                density of the broad cloud deck (0..1), its top height, how patchy it is
//   streaks             the sheared high cloud in the upper third: count, height, shear angle
//   veil                the mid-layer cloud the low Sun glows from behind (az offset from the Sun, thickness)
export const COMPOSITIONS = {
  // A: near towers frame the left and right edges, mid towers stand in the middle distance, deck runs to a golden horizon
  a: {
    name: 'Framed',
    camera: { horizon: 0.43, fov: 64 },
    sun: { screen: [0.60, 0.40], hold: 26 },
    towers: [
      { az: -17, dist: 54, h: 36, w: 17, anvil: 0.25 },
      { az: 16, dist: 62, h: 33, w: 19, anvil: 0.0 },
      { az: -6, dist: 190, h: 46, w: 26, anvil: 0.8 },
      { az: 8, dist: 240, h: 40, w: 24, anvil: 0.3 },
      { az: -28, dist: 210, h: 32, w: 13, anvil: 0.0 },
      { az: 5, dist: 420, h: 40, w: 24, anvil: 0.6 },
      { az: 24, dist: 380, h: 32, w: 17, anvil: 0.0 },
    ],
    deck: { density: 0.9, top: 13, patchy: 0.45 },
    streaks: { count: 70, height: 33, shear: 7 },
    veil: { az: -3, thickness: 1.0 },
    seed: 11,
  },
  // B: open: a broad low deck, a single big tower to one side, the Sun nearly centred
  b: {
    name: 'Open deck',
    camera: { horizon: 0.46, fov: 66 },
    sun: { screen: [0.50, 0.43], hold: 26 },
    towers: [
      { az: 13, dist: 64, h: 40, w: 20, anvil: 0.9 },
      { az: -20, dist: 150, h: 34, w: 16, anvil: 0.2 },
      { az: -2, dist: 380, h: 42, w: 24, anvil: 0.7 },
    ],
    deck: { density: 0.75, top: 12, patchy: 0.7 },
    streaks: { count: 50, height: 34, shear: 4 },
    veil: { az: 0, thickness: 0.7 },
    seed: 23,
  },
  // C: storm: more and taller towers, heavier high cloud, a darker feel
  c: {
    name: 'Storm shelf',
    camera: { horizon: 0.40, fov: 62 },
    sun: { screen: [0.66, 0.37], hold: 24 },
    towers: [
      { az: -18, dist: 58, h: 44, w: 18, anvil: 0.5 },
      { az: -2, dist: 130, h: 40, w: 15, anvil: 0.0 },
      { az: 12, dist: 74, h: 40, w: 16, anvil: 0.7 },
      { az: 52, dist: 160, h: 38, w: 14, anvil: 0.0 },
      { az: -52, dist: 160, h: 40, w: 15, anvil: 0.4 },
      { az: 12, dist: 250, h: 50, w: 20, anvil: 1.0 },
      { az: -22, dist: 330, h: 44, w: 19, anvil: 0.6 },
      { az: 40, dist: 480, h: 42, w: 24, anvil: 0.5 },
    ],
    deck: { density: 1.0, top: 14, patchy: 0.3 },
    streaks: { count: 95, height: 31, shear: 10 },
    veil: { az: 4, thickness: 1.2 },
    seed: 37,
  },
}
export const DEFAULT_COMPOSITION = 'a'
export const compositionFor = (k) => COMPOSITIONS[k] || COMPOSITIONS[DEFAULT_COMPOSITION]
