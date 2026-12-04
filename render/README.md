# Jupiter panorama renders

Offline, reproducible: Blender (Cycles) as a Python module, no GUI, no assets.

```
pip install bpy pillow numpy            # Blender 5.x as a module (Python 3.11-3.13)
python render/render.py --preset hero --res 1024x512 --samples 16 --out render/out/preview.png   # quick look
python render/render.py --preset hero --res 4096x2048 --samples 20 --out render/out/hero.png \
    --set near_half=90.0 --set vox_near=0.25 --set vox_far=1.2 --set step_rate=1.0                   # the hero
python render/grade.py render/out/hero.png out.png                                               # post grade
```

* `jupiter_scene.py` builds the scene from a config dict (`defaults()`); `hero_params.py` is the art-directed hero.
  Units are km, +Z up, image centre faces +Y, which the viewer expects (`u0 = 0.5`).
* Clouds are **world-space** procedural noise (Geometry > Position) baked into a voxel grid with a Geometry Nodes
  *Volume Cube* (a near fine grid, a far coarse one). Baking is ~4x faster than evaluating ~20 noise nodes per ray step.
* Deck: a polar-grid mesh dropped by r^2 / 2R (R = Jupiter's radius), belt/zone colours and edges from `src/modes/drift/jupiter.js`.
* Haze: a big sphere of thin, height-falling volume (aerial perspective). A *world* volume must not be used: it extends to infinity and blackens the sky.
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
