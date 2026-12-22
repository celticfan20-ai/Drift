// How NASA's Jezero panorama (public/panoramas/jezero.jpg, PIA24264) maps onto the sky. Pure numbers, tested.
export const PHOTO = {
  url: '/panoramas/jezero.jpg',
  w: 2576,
  h: 683,
  horizonRow: 57, // row of the level horizon
  // Compass bearing of the photo's middle column. NASA does not print one with the image; this comes from the photo itself:
  // the brightest sky (column 895) is the afternoon Sun at about 255 degrees, and the delta scarp then falls north-west,
  // where it really is. Good to about 15 degrees.
  centerAz: 310,
  credit: 'NASA photo, Feb 2021. Credit NASA/JPL-Caltech/MSSS/ASU',
}
export const PX_PER_DEG = PHOTO.w / 360 // the strip is a full circle and equal-angle, so this holds up and down too
const wrap = (d) => ((d % 360) + 360) % 360
/** Photo position (0..1 across, 0..1 down) of a direction. v outside 0..1 is beyond the strip. */
export const photoUV = (az, el) => ({
  u: wrap(az - PHOTO.centerAz + 180) / 360,
  v: (PHOTO.horizonRow - el * PX_PER_DEG) / PHOTO.h,
})
/** Compass bearing of a photo column (0..1). */
export const photoAz = (u) => wrap(PHOTO.centerAz - 180 + u * 360)
