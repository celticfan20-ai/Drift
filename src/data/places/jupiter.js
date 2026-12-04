// Jupiter View: a pre-rendered 360° panorama (Blender/Cycles, see render/) shown in the
// same PanoramaViewer as Mars. It is a rendered visualization, not a photograph.
import { STATIONS } from '../../modes/drift/jupiter.js'

export const JUPITER_PLACE = {
  id: 'jupiter',
  world: 'jupiter',
  name: 'Jupiter',
  line: 'Among the ammonia clouds',
  site: 'jupiter', // src/lib/astro SITES: the Great Red Spot's latitude
  station: STATIONS[1], // the hero render hangs at the "ammonia" station, a few km above the cumulus tops
  // 360° x 180° equirectangular, image centre = heading 0, north up
  files: { 4096: '/places/jupiter/hero-4096.webp', 2048: '/places/jupiter/hero-2048.webp' },
  imageAspectInv: 0.5,
  horizonV: 0.5,
  fullSphere: true,
  u0: 0.5,
  startYaw: 12,
  startPitch: 6,
  startFov: 70,
  zenith: [0.03, 0.04, 0.2],
  nadir: [0.5, 0.4, 0.38],
  // Fixed spots (image u,v) far below, in gaps in the cloud, where lightning flashes
  lightning: [
    { u: 0.31, v: 0.78 },
    { u: 0.52, v: 0.84 },
    { u: 0.72, v: 0.76 },
    { u: 0.90, v: 0.82 },
    { u: 0.12, v: 0.8 },
  ],
  about:
    'A rendered visualization of the cloud tops, based on Juno and Galileo data: a low field of ammonia-ice cumulus, a few tall storm towers standing above it, thin ice haze overhead, and the banded belt and zone deck far below. The light is computed from physics (a Rayleigh-scattering sky, a Sun 1/27 as bright as on Earth with the exposure adapted, warm low-Sun light, blue shadows), but Jupiter’s real clouds are only partly known, so the exact shapes are artistic. The Sun is about a fifth as wide as from Earth.',
  credit: 'Rendered visualization based on Juno and Galileo data (NASA/JPL-Caltech, NASA/ARC). Not a photograph.',
}
