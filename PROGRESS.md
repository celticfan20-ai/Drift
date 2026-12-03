# Progress

## 2026-12-03 — Phase 1 first pass (built in a Claude cloud session)
- Project scaffolded: React + Vite + Three.js, home-screen manifest + icons.
- Jupiter scene running: 4 depth stations, layered clouds, Great Red Spot,
  lightning, a real-time sunset, stars, drag + tilt look.
- Generated ambient sound with thunder.
- Curious mode: readout + 5 hotspots (Sun, Lightning storm, Great Red Spot,
  layer below, sky/layer above). Captions show on arrival at each station.
- Checked with headless screenshots of every station at day, sunset and night.
  Sunset and night look good. Daytime is pale and the ammonia/water stations
  are flat; see Phase 2 in BRIEF.md.

## Next
Start Phase 2 in BRIEF.md (make Jupiter stunning).

## 2026-12-03 — Phase 2 (make Jupiter stunning), 4 polish rounds
Screens: `docs/screens/before-grid.png` and `after-grid.png` (rows = day / sunset / night,
columns = stations 0–3; per-shot files in `docs/screens/before/` and `after/`). "Before"
shots include the UI overlay; "after" shots hide it and use `?noflash` so lightning
doesn't wash out a frame.

### What changed
- **Sky/day:** sky is now deep blue overhead fading to warm haze at the horizon. The old
  washed-out look came from bright, desaturated colours going through ACES *and* a gamma
  curve, so sky/haze values were lowered, deck sun-light scaled down, and a little
  contrast/saturation grade added at the end.
- **Deck (layer 4):** belt/zone profile built from several sines (uneven stripe widths),
  domain-warped, with extra warp at band edges for festoon/swirl shapes. Stripes fade to
  broad bands with distance (sub-pixel guard). Rust/ochre belts vs cream zones, dark
  "barges" on band edges. Stripes now run toward the horizon at station 0.
- **Station 1:** new layer 3 of billowy, sunlit cloud tops at +4.2 km (only when you are
  within ~30 km of it, so it doesn't clutter the high view), plus bigger, brighter wisps
  at +12 / +22 km that drift at different speeds for parallax. The deck gets lumpy up close.
- **Station 3:** warm-brown "deep glow" that grows with depth (heat from below), water
  clouds rebuilt as dark ridged towers with higher-frequency detail, lightning glow in the
  direction of the storm, and lightning bursts about 3x as frequent and longer at depth.
- **Curvature:** layers drop by t²/2R with R = 70,000 km (`layerT` in the shader), which
  lowers the limb ~1° at 50 km. Rays past the limb still meet the layer far away.
- **Sun glow:** wide bloom, a glow hugging the horizon, and crepuscular rays fanning from
  the sun, strongest at sunset and fading with depth.
- **Sound:** drone is now a detuned low chord with a slow filter swell; wind pitch,
  strength and gustiness follow depth (random gusts, more frequent and harder deeper down);
  thunder arrives later, muffled, as slow rolls through a generated reverb.
- Debug: `?noflash` disables random lightning (for screenshots).

### Still weak
- Station 0 mid-distance deck is mottled cream blobs rather than clean stripes; the near
  field reads well, the far field needs another pass.
- Up-close stripes show zig-zag festoons that are a bit too regular.
- Stations 2–3 ceilings (deck underside) show wedge-shaped stripe edges converging overhead.
- Night at stations 0–1 is clean but flat and bluish; station 3 night stays fairly bright
  because the deep glow is independent of the sun.
- Not tested on a real phone GPU: the deck shader now has more noise lookups than before
  (adaptive pixel ratio should compensate, but check frame rate on device).
- Sound is untested by ear (written blind; no audio device here).

## 2026-12-03 — Modes restructure (partial; Mars imagery blocked)
Done: Drift moved to `src/modes/drift/` (unchanged look; small ‹ Home button added), tiny path
router (`src/lib/router.js`), routes `/`, `/view/:placeId`, `/drift` (debug URLs still work),
`vercel.json` SPA rewrite, text-only Home, `PanoramaViewer.js` (cylindrical map, edge-colour
fill above/below, drag/pinch/tilt, eased), `src/lib/mars.js` (Mars24 local time, Earth–Mars
distance; checked against the 2003 and 2025 oppositions), `src/data/places/mars.js` skeleton.
Blocked: NASA hosts are not reachable from the build container, and Wikimedia Commons
(public-domain copies, e.g. "Mastcam-Z's First 360-Degree Panorama", NASA/JPL-Caltech/ASU/MSSS)
began returning HTTP 429. No panoramas shipped yet; View mode is a placeholder.
