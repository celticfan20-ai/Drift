# Drift — master brief

> **PROCESS RULE (every session): "pushed" is not "live".** After pushing to main, poll `https://drift-five-bay.vercel.app/version.json` (or the Vercel MCP `list_deployments`) until its `sha` starts with your commit. Only then say "live" and give the owner the build stamp to look for (Home > More shows "Build <sha>, <date>"). If the deploy fails, say so with the error. The installed iPhone app updates itself from that file (auto-reload on calm screens, a "New version ready" pill inside scenes).

## What this is
An app of places in space you can visit, running on **real time**. Pick a world and
you are standing (or floating) there, under the sky it really has at this moment:
Jezero at midnight shows the real stars, in their real positions for Mars's spin axis,
and Earth if it is actually above the horizon. It is calm first, curious second.

## UPDATE (v2): live Drift (`/drift`) is the main Jupiter experience
Home's Jupiter card opens `/drift`; `/view/jupiter` is the secondary "Still view" (small link on the card). Live clouds use baked 3D noise (`scene/noiseTex.js`: shape 128³, detail 32³, weather 128²×16, ~10 MB) and puff-stack shapes: round cumulus (3-8 km), rare rounded towers leaning downwind (aspect ≤1:2) with 1-2 anvils, clearing around the camera. Station 2 shows a lumpy cloud ceiling. Screens in `docs/screens/live-v2/`.

## Jupiter: pre-rendered View + live overlays (direction change, Dec 2026)
Real-time volumetric clouds on a phone hit a ceiling (see `docs/screens/lab-vs-current.png`). Jupiter is
now **pre-rendered offline in Blender (Cycles) as 360° equirectangular panoramas** (`render/`, reproducible
from Python, `pip install bpy`) and shown in the same `PanoramaViewer` as Mars at `/view/jupiter`
(`src/modes/view/JupiterView.jsx`, data `src/data/places/jupiter.js`, images `public/places/jupiter/`,
4096 / 2048 WebP picked by device). Live elements go on top: lightning flashes at fixed spots far below
(additive glow) with distant thunder from the Drift audio code, real Jupiter sun time and the readout
(altitude / pressure / temperature / wind), About + credit ("Rendered visualization based on Juno and
Galileo data", not a photo). The real-time `/drift` (and `/drift-lab`) stay as the fallback / wind-down mode
until the batch of stations x times of day exists. Light is physically based (Rayleigh sky + Sun disc, Sun at 1/27 with the exposure adapted, Rayleigh haze); cloud shapes are artistic. Clouds are baked into nested voxel grids (cached VDB) with sharp edges + erosion; judge sharpness on full-scale border crops. Hero: 4096 q100 WebP + lossless 2048, start FOV 78. Plan for the batch: `render/README.md`.

## Modes
- **View** (main): a still, user-driven look around a place. Not a video. Movement stays
  minimal. Photo panoramas (NASA) plus a computed real-time sky. Routes `/view/:placeId`.
- **Drift** (wind-down): the Jupiter-clouds experience (`/drift`): slow motion, generated
  sound, controls that fade. Its sun now runs on real Jupiter time at a fixed spot at the
  Great Red Spot's latitude. Debug URLs: `?autostart`, `?station=0..3`, `?sun=<deg>`
  (overrides the real sun), `?learn`, `?noflash`.
- **Right Now** (`/now`): live distances, Mars clock, Moon phase, Voyager, tonight's sky.
- **Home** (`/`): full-bleed cards, each with a live line ("Jezero Crater · 5:13 AM · Twilight").

## Real-time engine (`src/lib/astro`)
- `site.js`: `sunAtSite`, `sunEvents` (next sunrise/sunset, local clock + user's clock),
  `earthFromSite`, `starsAtSite`, `northPoleOf`. Orientation of each world comes from the
  IAU rotation elements (astronomy-engine `RotationAxis`); Sun/Earth from its VSOP87
  vectors; Mars clock from the existing Mars24 code. Sites: Jezero, Gale, a Jupiter GRS-latitude spot.
- `stars.data.js`: ~1,265 stars brighter than mag 4.8 (Hipparcos-derived, via the
  d3-celestial npm package, BSD-3; built by `scripts/build-stars.mjs`).
- `clock.js`: one app clock. `?at=2026-12-03T23:00:00Z` starts it at that moment and lets it
  run; the View time slider offsets it ±1 local day.
- Tests (`npm test`) cross-check Mars sun time against an independent Mars24 implementation
  (agreement < 1 s of clock time over sampled moments), noon sun altitude against Mars24
  declination, Earth at the 2025 opposition, and "Mars's pole is near Deneb, not Polaris".
- **Labelling rule:** every number is tagged LIVE (computed now), TYPICAL (long-term
  average), ESTIMATED (modelled, e.g. Earth's brightness), or LAST REPORTED (past
  measurement). A typical value is never shown as live.

## Layout (View)
Full-screen view; top-left place + local time + state word (Day / Golden hour / Twilight /
Night); a pull-up sheet with **Now / Look for / About**; a slim time slider (Live ±1 local
day) with a "Back to live" chip; "i" pulses the Sun and Earth pins.

## Places
Mars: Jezero Crater (Perseverance), Gale Crater (Curiosity). Coming: Moon, Venus, Titan,
Saturn. Jupiter lives in Drift mode. A place = `src/data/places/<world>.js` + images in
`public/places/<world>/` + a site in `src/lib/astro/site.js`.

## Tech notes
React + Vite + Three.js, path router (`src/lib/router.js`, `vercel.json` SPA rewrite).
Drift's look is a fullscreen layered shader plus ONE volumetric pass: the clouds (cumulus fields, tall
convective towers, hero masses near the camera; below -22 km the dark water-cloud columns) are ray-marched
at reduced resolution with temporal accumulation and a depth-aware upsample (`scene/cloudShader.js`,
`scene/shaderCommon.js`). Phones are the target: adaptive quality walks 4 tiers (buffer scale, steps) before
lowering pixel ratio. Debug: `?perf` (overlay), `?perf&sync`, `?tier=0..3`, `?yaw=<deg>`, `?flashhold`. `PanoramaViewer.js` maps wide rover mosaics cylindrically with
per-column edge colour fill; `SkyViewer.js` draws the computed sky.

## Phases
- **A (in progress):** restructure + Mars View. Done: routes, real-time engine + tests, sky,
  sheet, slider, Home, Drift on real time. **Blocked:** the NASA panoramas (PIA24264 Jezero,
  PIA24643 Gale), their compass headings and sky masks, hotspots in the photos, wind audio.
- **B:** Moon View with Apollo panoramas (Apollo Lunar Surface Journal) and an accurate Earth
  in the sky (Earth hangs nearly fixed; libration moves it slightly).
- **C (in progress):** Jupiter View from pre-rendered Blender panoramas (hero golden-hour image done; 4 stations x 4 times of day = batch to run on a GPU PC, see `render/README.md`).
- **D:** Venus, Titan, Saturn.
- **E:** Daily postcard.

## Design system ("an observatory at night")

- **Tokens**: `src/styles/tokens.css` (imported once from `src/main.jsx`) holds fonts, type scale, colours, glass, spacing (4/8), radius (8/16/24), shadow/glow and motion (200/400/800 ms, one easing). No hardcoded fonts/colours in the shell; scenes are untouched.
- **Fonts** (self-hosted, `@fontsource`): Instrument Serif (display, place names, section titles), Geist 400/500 (UI/body), Geist Mono (live numbers, tabular).
- **Colour**: ink `#07080c`; text `#f1e9da` / `#aba59c` / `#8a867e` (all AA); per-place accents (Jupiter `#e0a96d`, Mars `#c8673f`, Moon, Venus, Titan, Saturn) used only for small details via `--accent`.
- **Night mode**: `src/ui/theme.jsx`; auto after 9 pm local, toggle overrides, `localStorage` (`drift.night`, `drift.night.strength`). Retints UI tokens and multiplies a warm veil over scenes (strength adjustable in Home → More).
- **Shared UI**: `src/ui/Icons.jsx` (one SVG set), `src/ui/Chrome.jsx` (glass 44px buttons, auto-fading chrome, sheet handle, Section/Readout). `/style` shows every token.
- Mars card art is generated from the real Sun altitude/azimuth (`src/home/PlaceArt.jsx`).

## Alive (View, Mars)
- Sky: `src/modes/view/SkyViewer.js` + `marsSky.js` (dust-scattering LUT driven by Sun altitude) + `skyShaders.js` (background, Milky Way, ridge/ground foreground). Objects: `src/lib/astro/skyobjects.js` (planets, Phobos/Deimos modelled with arbitrary epoch, galactic frame, transit finder).
- Sound: `src/audio/` (Web Audio synth, no samples; scapes for Mars and Jupiter; HRTF; off until tapped; `drift.sound` in localStorage). Sleep timer: `src/audio/sleep.jsx`, moon button in the View chrome.
- Debug URL params: `?at=`, `?yaw=&pitch=&fov=`, `?audiodebug`, `?sleepspeed=N`.

- Tap a star, planet, Earth, moon or the Sun: `SkyViewer.pick(x,y)` -> glass card (`describeObject` in `src/lib/astro/objectinfo.js`: what it is, distance, "light left X ago"). Tap empty sky to close. Star distances come from a small rounded table of ~60 bright named stars; others show no distance.
- Sheet > "Next up": sunrise/sunset, Earthrise/set, next Phobos transit (modelled) and conjunctions seen from Mars (`src/lib/astro/events.js`), live mono countdowns.

## Future phases (ideas, not built)
- **Discovery journal**: a quiet log of what you have seen (first Phobos transit, first Milky Way night, first blue sunset), stored locally, one line each.
- **Daily postcard**: one still per day from a place at its local time, shareable image with the sky as it is now.
- **PWA notifications**: opt-in nudges for real events (Mars sunset at your chosen place, a transit, a conjunction); needs a service worker and push opt-in.
- **Sunset nudge (PWA notifications)**: opt-in, per place: "Sunset at Jezero in 10 minutes", "Phobos crosses the Sun tonight", "Venus and Saturn 0.7 degrees apart". Needs a service worker, a notification permission asked only after the user has used the app a few times, and local scheduling from `events.js` (no server needed for computed events; a push server only if we want it when the app is closed).

## Performance and battery
- **Frame loop**: every WebGL scene and overlay loop runs through `startLoop` in `src/lib/perf/power.js`: capped to the power mode (default **30 fps**; "Smooth 60"; **Battery saver** 20 fps + lighter clouds), fully stopped while the page is hidden / the screen is locked, resumed cleanly. Audio contexts are suspended the same way.
- **Settings** (Home > More > Frame rate): Saver / 30 / 60, stored in `localStorage` (`drift.power`); `?power=` overrides for tests.
- **Drift clouds**: when you are not touching anything and no lightning is flashing, the cloud pass runs every 2nd frame (every 3rd after 15 s) and the last result is reused; touch, a descent, tilt or a flash brings back every frame.
- **Render resolution**: 3D canvases are capped at about 1.5x (Drift) / 1.75x (views) device pixels (1.1x in saver); the UI around them stays sharp. The Jupiter still view only draws when something changes.
- **One scene at a time**: scenes are disposed on leaving a route and release their GL context (`forceContextLoss`).
- **Perf lab** (`/perf`, Home > More): an in-app test lab, see `docs/PERF_LAB.md`. A test registry (`registerPerfTest`, `src/lib/perf/registry.js`, tests in `src/lib/perf/tests/*.js`), suites (Test everything, Quick, Full, Heat soak, Smoke, leak check, tier A/B), metrics, visual detectors, run history (last 10, diff vs previous), copy/JSON/share report, and a headless `npm run perf:ci` with a baseline. Every scene has at least one test. The lab costs nothing when closed (the runner renders nothing; `probe.rec` is null). Legacy single tests with battery/warmth readings are still under "Single tests".

## UPDATE (Globe): `/globe` and `/globe/:body`
A Google-Earth-style explorer for other worlds (`src/modes/globe/`): orbit a real-time lit globe, zoom until the data runs out, tap a landmark to fly there (and "Be there" for Jezero, Gale, Jupiter). Worlds, in order: Mars, Moon, Venus, Mercury, Io, Europa, Titan, Jupiter, Saturn. Home's "Coming soon" row became the "Globe" row (tappable discs); Right Now links to Mars, Moon and Jupiter.
- **Data**: map tiles stream from NASA Trek WMTS in the user's browser (CORS `*` verified); nothing but a 4096x2048 WebP base per world is bundled (`public/globe/`, made by `scripts/bake-globe-base.py`). Real: Mars (Viking MDIM 2.1 colour z0-7 + MOLA elevation z0-5), Moon (LRO WAC z0-8 + LOLA elevation z0-5), Mercury (MESSENGER enhanced colour z0-7 + USGS DEM z0-5), Venus (Magellan radar z0-5, false colour, no relief), Io (Galileo/Voyager colour z0-4), Europa (Voyager/Galileo z0-5, B/W with a faint tint), Titan (Cassini ISS z0-3, B/W tinted orange). Jupiter (Cassini ISS cylindrical map PIA07782 with an invented 3D look: luminance-derived height, bump lighting from the real Sun, soft self-shadows, sliding cloud-layer shells, limb haze, "Dive in" to /drift; NASA/JPL/SSI, Dec 2000, 3601x1801 resampled to 4096x2048 with the empty polar rows filled; single bundled texture, no tiles, ~0.3 px/km limit). **Placeholder**: Saturn cloud tops are a labelled procedural texture (no global Saturn cylindrical map found on NASA hosts); run `scripts/fetch-globe-textures.mjs saturn <url>` to install a real one.
- **Rendering**: tile quadtree of sphere patches, two LOD layers over the bundled base, 380 ms crossfade, LRU texture cache (60 MB), relief shading from elevation tiles (no vertex displacement; exaggeration slider x1-x5), real Sun direction (`geo.js`, IAU rotation elements via astronomy-engine; Io/Europa/Titan use illustrative lighting, labelled), per-world atmosphere rim, rings with shadows (Saturn), star field + Milky Way rotated into each world's frame. On-demand rendering (0 frames when idle), 30 fps cap, DPR <= 2, disposed on leaving the route.
- **Zoom limits** (about one texel per pixel at the finest tile): Mars ~475 km altitude at 852 px tall, Moon ~100 km, others in between; world minimum is computed from the finest tile level.
- Tests: `src/modes/globe/geo.test.js` (tile index, bounds, URLs, pin placement, LOD, sun direction vs the astro engine).

## UPDATE (Music): generative ambient score for the whole app
A calm, beatless score generated live with Web Audio (no samples, no files, no licences). Code: `src/lib/audio/` (`theory.js` scales/chords/bells/crossfade maths, `moods.js` the six moods + route map, `music.js` the engine, `musicStore.js` shared instance + preferences, `tracks.js` optional real-track hook); UI: `src/ui/MusicButton.jsx` (top bar of Home, Globe, Views, Drift, Now) and `src/ui/MusicHost.jsx` (mounted once in `App.jsx`).
- **Two independent layers.** Music (this) and Sound (the existing wind/nature scapes) each have their own volume; the button toggles the music, the existing speaker button still toggles the sound. Long-press (or right-click, or double-tap) the music button for the panel: Music volume, Sound volume, and a balance slider (centre = both at their own level, ends = music only or sound only). Choices are kept in localStorage (`drift.music`, `drift.music.vol`, `drift.sound.vol`, `drift.mix.balance`, all in try/catch).
- **Autoplay.** Browsers need a tap. First visit: the first touch shows "Tap for music and sound" (fades by itself after 7 s); tapping it starts the music (6 s fade-in) and the screen's own sound. Later visits: if the music was on, the first tap/touch anywhere starts it. One shared engine runs across route changes; moods crossfade over 6.5 s, the music never restarts.
- **Moods** (route to mood in `moods.js`): Home/Now = warm, open Lydian (D), wide reverb. Mars globe and Mars views = low, dusty Dorian with sus chords and 26-55 s gaps between bells. Moon (also Mercury and Europa) = very quiet, very sparse high bells (18-38 s apart), Ionian. Jupiter globe, View and Drift = deep A-minor (Aeolian), 4 slow pad voices, big sub-drone, and distant low brass-like swells (filtered sawtooth pair that opens as it swells). Venus (and Io) = dense, hazy, dark-filtered mixolydian drones. Saturn and Titan = airy, glassy, ringing: high pad register, brighter filter, more bell echoes.
- **Engine.** Per chord: 3-5 voices (sine + triangle, small random detune), attack 4-8 s, release 6-10 s, through a slowly drifting low-pass (about 31 s LFO) and a subtle chorus; chords come from the mode itself (stacked scale thirds, only chords with a perfect fifth), so every note is in key, and change every 40-90 s with overlapping envelopes. Bells are a soft sine plus two harmonics, never above ~4 kHz, picked from the scale, never a semitone against what is sounding, 7+ s apart. A sub-drone (A/B voices) follows the chord root. Reverb is a ConvolverNode on a synthesized noise-decay impulse (6.2 s, 3.5 s in saver); a 0.47 s feedback delay adds the long echoes. Master: compressor, limiter, fade, sleep gain, volume (squared taper), trim. Voices are capped at 12 (bells and swells are skipped if full). Every parameter change is `setTargetAtTime`, never a jump. The seed is per session (random), the engine is deterministic for a seed.
- **Power.** Page hidden or screen locked: fast fade, then `AudioContext.suspend()` (zero CPU), resume with a fade. Stopping parks the context after the fade. Battery saver: 3 voices, single oscillators, no chorus, no feedback delay, 3.5 s reverb. `latencyHint: 'playback'`. No GPU work and no per-frame JS: a 1 s timer schedules events 4 s ahead.
- **Sleep timer.** The View screens' timer (and Drift's guided descent) fade the music with it, darken the filter, stretch bell gaps up to 3.5x and stop it quietly at the end (the remembered on/off choice is kept; waking restarts it).
- **Real tracks (off).** `tracks.js`: set `enabled: true`, put licensed or CC0 files in `public/music/` and list them per mood. `mode: 'mix'` plays them under the generative score, `'replace'` only the tracks (they loop and crossfade between moods). Ship only audio you have rights to.
- **Checks.** `docs/audio/<mood>.png` = spectrogram of a 60 s OfflineAudioContext render per mood (seed 20240607), `docs/audio/report.json` the numbers; `ui-*.png` are the UI screenshots. Unit tests in `src/lib/audio/music.test.js`.
- **Known limits.** iOS pauses web audio when the screen locks or Safari is backgrounded (nothing can prevent that; it resumes with a fade on return). A silent-mode switch on iPhones mutes Web Audio in some versions. The music has its own AudioContext (separate from the sound engine's, so stopping the wind never touches it). Taste (mix, how the bells feel) can only be judged by ear.

## Live Jupiter globe (added)
Jupiter's globe (`/globe/jupiter`) runs on the real clock by default: rotation (System III, band shear in the cloud shader), GRS pin at its approximate longitude, the four Galilean moons with shadows/transits and a "Next event" line, modelled night-side lightning, and auroras with an Io footprint. Controls: Live toggle, 1x/60x/600x/3600x, Earth view (telephoto), moon fact cards. Rendering is on-demand only while Live is on and the page is visible. See PROGRESS.md for what is real versus modelled.

## UPDATE (Globe): Jupiter close-up clouds are a real volume (`jupiterFluff.js`)
Below about 4,000 km altitude (fully in at 2,500 km) the Globe's Jupiter draws a thin raymarched cloud slab (about 77 km thick, on the Cassini deck) instead of relying on painted noise: rounded cumulus-like puffs with real height, bright tops, dark creases, silhouettes at grazing angles, parallax, puffs shadowing each other and the deck along the real Sun (long at the terminator). Density = band coverage from the map's brightness (zones dense and cream, belts sparse and tan) x rounded Worley-lobe height profile x edge erosion, from Drift's baked 3D noise (`makeNoiseTextures` / `makeBlueNoise` imported from `src/modes/drift/scene/noiseTex.js`, not edited; created lazily under 8,400 km, ~11 MB). It renders at reduced resolution into a target (about 1.15 pixels per CSS pixel, not the 3x main buffer) and is composited premultiplied between the base and the old shells. The old invented streak detail in the base shader switches off completely once the slab is in; the old shells fade to 12 %. Tiers follow the power mode (saver: 10 steps, 1 Sun tap, 0.8 px/px; normal: 16 steps, 2 taps, 1.15; Smooth 60: 22 steps, 3 taps, 1.6). Closest zoom is now L=0.012 (about 840 km). Idle still draws nothing (the slab only renders inside `_render`). Debug: `?sunlon=<deg>` fixes the Sun east of the camera; `window.__globe.fluffOff / fluffTier / sunOverride`. `/perf` test "g" (Globe Jupiter close) records it with a simulated drag and tilt. Screens and the old/new comparison: `docs/screens/globe-fluff/`; scripts `shoot-globe-fluff.mjs`, `perf-globe-fluff.mjs`.

## UPDATE (Conditions): a calm weather/climate card for every place
`src/lib/conditions/` (pure, unit-tested) + `src/ui/ConditionsCard.jsx`. Every number has a tag: **LIVE** (calculated from the real clock: local solar time, Sun elevation, season/Ls), **LATEST** (a real rover measurement with its date), **TYPICAL** (climatology for season and hour), **ESTIMATED** (model guess). Never an estimate shown as a measurement.
- Engine: `conditions(body, site, date)` for mars, venus, jupiter, saturn, titan, moon, mercury, uranus, neptune (+ io/europa surface). Mars Ls is `marsLs()` in `src/lib/astro/mars.js` (Mars24; checked against PDS-logged Ls). Research and confidence per fact: `docs/conditions/RESEARCH.md`.
- UI: card at the top of the View (Mars) sheet, the Globe facts sheet (any world, at the open pin or view centre), and the Station sheet; compact strip in the Globe pin card and under the Station title. Computed on open and every 60 s, no per-frame work. Tags are colour + glyph + label (night mode is red-light safe and distinguishable without colour).
- Mars sky: `SkyViewer.setClimate()` follows dust optical depth (sky haze) and wind / dust-devil chance (drifting horizon dust). TYPICAL unless real wind is loaded.
- Real Mars data: `api/mars-latest.js` (Vercel function, NASA PDS Atmospheres node, MEDA for Perseverance, REMS for Curiosity), `public/data/mars-latest-*.json` (committed snapshot, instant, refresh with `node scripts/update-mars-snapshot.mjs`), `roverData.js` (browser loader, cache 6 h, fail soft). NASA publishes in batches 3 to 5 months after the fact: **not live**.
## UPDATE (Station): `/station` and `/station/:id`
A fixed viewpoint inside Jupiter's atmosphere (first site `neb-ez`: 7.5°N, ~20 km altitude, ~7 km above the ammonia cloud tops). The camera never moves; the sky and clouds do. Real data: local solar time from System III, the real Sun, the four Galilean moons (phases, topocentric positions, eclipses of the Sun), Jupiter's real zonal-wind shear, scale height and pressure. Sites live in `src/modes/station/sites.js` (more are listed as "Coming").
**Clouds are baked panoramas** (v0.4.0): `scripts/station-sky` ray-marches a procedural cloud field once, offline, into `public/station/sky` (two full-circle layers, light from five directions, cover, distance); `skyPanorama.js` loads them and `skyShader.js` lights them from the real Sun in one full-screen draw. Free look (`look.js`): all the way round, -30 to +80, stays where you leave it, Recenter in the top bar. Rebake: `node scripts/station-sky/bake.mjs <dir>` (needs playwright-core), then `python3 scripts/station-sky/pack.py <dir>`. Research and sources: `docs/station/RESEARCH.md`. Screens: `docs/screens/station/`.

## Perf lab (`/perf`, `docs/PERF_LAB.md`)
- **Registry** `src/lib/perf/registry.js`: `registerPerfTest({ id, name, route, params, sec, group, quick, heavy, leak, pan, night, budget, setup, run, teardown })`; `src/lib/perf/tests/builtin.js` has every scene (Home, Drift stations 0-3 day/night, Drift lab, Jupiter/Jezero/Gale views, Now, Globe for 9 bodies, Station day/night, Conditions card).
- **Runner** `src/modes/perf/Runner.jsx` picks `PlanRunner.jsx` (suite steps, `drift.lab.plan` in localStorage; each step is a fresh page load; warm-up, `setup` hook, thumbnails 2 s before the end, visual checks, leak check by leaving and re-entering twice, Stop keeps a partial report) or `LegacyRunner.jsx` (the old single test flow, unchanged). Pure logic in `src/lib/perf/plan.js` (suites, verdicts, soak drop, heat-risk proxy, run diff).
- **Instruments** `src/lib/perf/instrument.js` (JS errors, console error/warn, WebGL context/shader/object counts, texture MB estimate, global listener count, slow/failed requests, performance.memory), `detectors.js` (blank canvas, full viewport, grain, WCAG AA, layout/tap targets/safe areas, NaN readouts, leak check), `stats.js` (percentiles, 1%/0.1% lows, hitches, sparkline), `labReport.js` (plain-text and JSON report, failures first).
- **Verdicts**: red = JS error / blank / not full-screen / bad readout / leak / shader error / context lost / avg < 60% of budget; amber = under budget, hitches, warnings, small tap targets, low contrast, failed/slow requests; green otherwise. Budgets: 24 fps avg, 1% low >= 15 (stills: `{fps:0}`).
- **CI** `scripts/perf-ci.mjs` (`npm run perf:ci`): Smoke + Quick + Leak at 393x852 @3x on SwiftShader; writes `docs/perf/latest.{json,md}`; fails on new console errors, blank canvas, black bar, NaN readout, leaks, shader errors, or mean frame time +25% vs `docs/perf/baseline.json` (which also lists `known` failures). SwiftShader timings are relative only.
- `?autorun=everything|quick|full|heat|smoke|leak` starts a suite (`&ci=1` short timings). Screens: `docs/screens/perf-lab/` (`scripts/shoot-perflab.mjs`).
