# Jupiter panorama renders

Offline, reproducible: Blender (Cycles) as a Python module, no GUI, no assets.

```
pip install bpy pillow numpy            # Blender 5.x as a module (Python 3.11-3.13)
python render/render.py --preset hero --res 1024x512 --samples 16 --set vox_scale=5 --out render/out/preview.png   # composition preview (coarse voxels, ~1 min bake)
python render/render.py --preset hero --res 4096x2048 --border 0.47,0.27,0.57,0.37 --samples 24 --out render/out/crop.png   # FULL-SCALE crop: judge sharpness here (100% = a phone's pixels)
python render/render.py --preset hero --res 4096x2048 --samples 24 --out render/out/hero.png                               # the hero
python render/grade.py render/out/hero.png out.png                                                                         # art grade (--neutral = sharpen only)
```
The first full-resolution render **bakes the cloud density once (~7 min, ~3 GB RAM) into `render/cache/<hash>/g*.vdb`**;
every later render with the same cloud settings (other camera heights, times of day, crops) reuses it.

* `jupiter_scene.py` builds the scene from a config dict (`defaults()`); `hero_params.py` is the art-directed hero.
  Units are km, +Z up, image centre faces +Y, which the viewer expects (`u0 = 0.5`).
* Clouds are **world-space** procedural noise (Geometry > Position) baked with a Geometry Nodes *Volume Cube* into four nested
  grids (16 km @ 0.08 km, 50 km @ 0.2, 140 km @ 0.5, 450 km @ 1.6) that blend into each other, cached as VDB. Steep density edges + edge-only erosion noise give crisp rims; towers use an unclamped height profile (a clamped one ran to the grid top and cut off flat) with billowing crowns and a few anvils.
* Deck: a polar-grid mesh dropped by r^2 / 2R (R = Jupiter's radius), belt/zone colours and edges from `src/modes/drift/jupiter.js`.
* Haze: a homogeneous Rayleigh slab from below the deck up to the camera's level (analytic = fast). The sky node already holds the air above the camera; a *world* volume must not be used: it extends to infinity and blackens the sky.
* Variance: indirect clamp 3 + volume guiding + OIDN (HIGH, accurate prefilter). Unclamped, bright fireflies from the Sun disc made the denoiser smear everything.
* **Lighting is physically based** (`physical=True`): Blender's multiple-scattering sky model gives the Rayleigh sky and the
  sun disc (0.1 deg), with no ozone; sunlight is scaled by 1/27 (5.2 AU) and the exposure compensates like an adapted eye;
  a Rayleigh haze volume (tau 0.12 per bar, scale height 27 km, lambda^-4 colours) gives aerial perspective; the deck is lit
  only by the Sun and sky (no glow or fake bounce). `physical=False` keeps the older art-directed rig (see `hero_params` history).
  Caveats: Earth-like Rayleigh air column used for the sky, no methane absorption, no stratospheric haze model (a small aerosol term), generic cloud scattering (g = 0.75).
* Cycles + adaptive sampling + OpenImageDenoise.

## The full batch (4 stations x 4 times of day + 5 night lightning passes)

```
python render/batch.py                       # CPU, skips finished images, resumable
python render/batch.py --device OPTIX        # NVIDIA RTX (or CUDA / HIP for AMD / METAL for Apple)
python render/batch.py --only 1:golden       # one image
```
It writes raw PNGs to `render/out/` and graded 4096 + 2048 WebP files to `public/places/jupiter/`
(`st<station>-<tod>-4096.webp`). Commit those and the app can crossfade between them. Time estimate: see PROGRESS.md.
Stations 0, 2, 3 and the day / sunset / night presets in `batch.py` are first guesses: only the hero (station 1, golden hour)
has been looked at, so render each once at `--res 1024x512` and adjust the presets before committing to the long run.
