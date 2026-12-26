# Progress

## 2026-12-26: Light that comes from the sky you see (v0.32.1)
- Desert: baked again. Most of the light now comes from the Milky Way in the south-east, so buttes stand dark against it and the sand has lit and shaded sides; the land is darker and less pink than before.
- Northern lights: the aurora is the lamp. Turned from it, snow and trees are dimmer and bluer (they used to be lifted to the same brightness all round). The Moon brightens the sides that face it.
- Your sky: dusk glows only where the Sun went down (it was equally blue all round).
- Station: moonlit clouds have shape and shadow; the line at sunrise goes red, gold, white, blue (it was purple); the Milky Way fades near sunrise (it showed as brown smoke).
- The Moon, and Charon, are as bright at the edge as in the middle, as bare dusty worlds are. Gale and Jezero: the blue glow round the Sun belongs to a low Sun; by day it is nearly white (the shade behind the title still greys the top of Gale's sky).
- Checked and left: every other Watch place's ground is lit from the same side as its sky.
- Not done: no Moon shadows on the snow (the Moon moves, the ground picture does not). Not checked on a real iPhone. No independent review this time.

## 2026-12-26: The weakest new places, rebuilt (v0.32.0)
- New grounds: Io (sulfur plains and lava, patterned on Galileo's PIA02557, a true ballistic umbrella plume), Triton (drifts and hollows), the Mars rim (sand and broken rock), Titan (rounded pebbles, headlands from Cassini radar), Miranda (a wall that bends round you and runs on behind), the eclipse from the Moon (now east of Mare Crisium on LOLA and Kaguya heights), Lapland (pointed pines, softer shore). The desert is brighter by shader only.
- Data: `scripts/pano/fetch-usgs.py moon|titan`, sources in `docs/PLACES.md`.
- An independent reviewer, before -> after: Io 4 -> 7, Triton 5 -> 7, Mars rim 6 -> 8, Titan 5 -> 7.5, Miranda 6 -> 7.5, eclipse 6 -> 6.5, desert 6 -> 8, Lapland 7 -> 8. After its last look the plume's dark centre line went and the eclipse's red was matched all the way round; those two were not scored again.
- Still weak: the eclipse behind you has few shadows (the light is at your back), Io's near lava looks smooth, some Titan pebbles overlap, long dark cracks to the right on the Mars rim, Miranda's wall ends in a plain wedge behind you.
- Baking needs up to 13 GB: run one bake at a time and nothing heavy beside it. A glowing ground must have `emission_sampling = 'NONE'`, or every face becomes a lamp and the memory runs out.
- Not checked on a real iPhone.

## 2026-12-25: Moving around, and a visual pass (v0.31.0)
- Moving: the view follows the finger at once (`src/lib/motionFeel.js`: `follow`, `Flick`); the slow ease is only for turns the app makes itself. A flick glides, a finger that stopped first does not. In the standard mode scenes draw 60 pictures a second while the view moves and 30 at rest (`Boost` in `src/lib/perf/power.js`); a phone that cannot hold 60 goes back to an even 30. Labels move with the picture. Picture quality does not climb during a movement.
- Measured here with a steady drag (before, after): pictures 30 -> 60 a second; trailing the finger 46 -> 18 ms (Station), 77 -> 18 ms (Stand). Not measured on a real iPhone.
- Looks: header shade stays while the title does; "See daylight" has a background; a planet's name stands beside its disc; globe coordinates on their own line, labels keep clear of other pins (`src/modes/globe/labels.js`), the picker shows the world you are on; one haze edge on Venus, Titan, Mars and Saturn; names in Your sky no longer sit on the trees.
- Wrong before: Titan's map was half a turn out (its source starts at 0 deg) and its pins mirrored; Mercury's Caloris and Prokofiev were on the wrong side. Checked against Menrva, Selk, Ontario Lacus and the orange Caloris floor. Dark strips in the Titan, Mercury and Venus maps are filled (`scripts/bake-globe-base.py`).
- Left as is: Gale's pale-blue Sun glow (modelled), Mercury's blue tint, visible joins inside Titan's mosaic (in the source).

## 2026-12-25: Drift lab removed (v0.30.1)
- `/drift-lab`, its code, `public/lab/` (3 MB) and the packages only it used (`@takram/three-atmosphere`, `@takram/three-clouds`, `postprocessing`) are gone. The old address opens Home. Notes on the experiment stay below. The tester's `full` route type went with it: nothing else used it.

## 2026-12-25: Test everything (v0.30.0)
- `/perf` is now one button that tests every screen, Watch place and view, measured from pictures really drawn while the view is dragged. Can carry on after a crash. The old tests are under "Shorter and single tests". See `docs/PERF_LAB.md`.
- The tester found one real fault, fixed: leaving the Drift lab while it was still computing threw an error. The switch storm now waits for loading to settle before it compares graphics memory (it reported a false leak on slow machines).
- Decision: slow is judged against the power setting, not a fixed 24. Not run on a real iPhone; the first real numbers come from the owner's copied report.

## 2026-12-24: OVERNIGHT BUILD (the list to carry on from)
The brief: finish the weak scenes, make the phone a window, northern lights, 17 new places, Tonight, Night journey, Light's travel time, polish, then OVERNIGHT.md. Bar: every view built from a real photograph or real data, judged next to the Pleiades "Stay" view.
- [x] 1b Three weakest views: Jupiter (now real Juno photographs; the old painted one stays at `/view/jupiter-clouds`), Europa (ice reads as ice), Uranus and every other night side ("See daylight").
- [x] 1a Pleiades "Stand there" ground: a real photograph of ropy lava (Craters of the Moon, NASA Earth Observatory) with the plants removed, relit by the world's own low sun (`scripts/build-places.py` job `lava`). Eclipses on Europa and Io now show the ring of sunlight round Jupiter and offer daylight.
- [x] 2.1 Tilt to look (`src/lib/tilt.js`, one sensor for every viewer, rows in `src/ui/Ambient.jsx`). Works lying on your side; dragging adds to it; Recenter also re-centres the phone.
- [x] 2.2 Your sky, `/watch/sky` (also My sky beside the Pleiades): "Point at the sky" uses the compass corrected to true north (`src/lib/astro/declination.js`). `?find=jupiter` leads to one thing.
- [x] 2.3 Ambient mode (`src/lib/ambient.js`): in every scene's menu.
- [x] 2.4 Offline (`scripts/sw.template.js`, written to `/sw.js` at build time). Pages come from the network first, so updates still arrive. Playwright does not get the worker unless the address has `?sw`.
- [x] 4: 6 Orion, 7 Pillars, 8 Carina, 9 Horsehead, 11 Crab (`src/modes/watch/places/`). Done before Part 3 because their photographs were already here.
- [x] 4: 10 Andromeda, 15 Saturn from its shadow. After a separate reviewer's notes: Orion (black speck filled, glare down), Pillars (faintest stars quieter), Horsehead (grain out of the smooth gas), Crab (cleaner), the Pleiades lava world's sun and hills, the Moon in Your sky.
- [x] 5: 23 Tonight (`src/home/Tonight.jsx`, `src/lib/astro/tonight.js`), 24 Night journey (`/journey`, `src/modes/journey/`; its stops are only finished places), 25 Light's travel time (`src/lib/astro/light.js`, sources in `docs/LIGHT.md`).
- [x] 6 Polish. Every Watch scene can be checked at once: `node scripts/sweep.mjs <ids>` (views, tap-for-facts, music, info, errors). Done: star map `/map` (`src/modes/map/atlas.js` is the one list of where every place is; `scripts/build-map.py` makes the sky strip and globes), Worlds with real globes and every place on them, Watch on three shelves, US spelling. Cards, sweep of every new place and OVERNIGHT.md done. If you carry on (all optional): lapland left slope (remove the curved groove near az -69, clearer fox track, grain near the feet), mars-rim left boulder looks like it hovers, miranda lower wall soft, pluto front has one long shadow sliver, opening time of Io / Moon / Saturn's rings, and a real iPhone test of tilt, compass, offline, heat.
- [x] 3 Under the northern lights (`/watch/lapland`, Saltoluokta): full ground rendered and reviewed. Milky Way behind every night sky is now NASA's Deep Star Maps (`scripts/build-milkyway.py`).
- [x] 17 Comet 67P: open (`/watch/comet`), reviewed 8 in every view.
- [x] 22 Monument Valley at night: open (`/watch/desert`), reviewed 9 / 8.5 / 7.5.
- [x] 21 Tranquility Base: open (`/watch/apollo`), reviewed 8 / 8 / 7.5. Armstrong's photograph AS11-40-5927 is the front; the ground round it is imagined after the site's panoramas (`apollo.py`, `apollo_photo.py`).
- [x] 12 Io: open (`/watch/io-plume`), reviewed 8.5 / 7.5 / 8.
- [x] 14 Eclipse from the Moon: open (`/watch/moon-eclipse`), reviewed 8.5 / 8 / 7.5.
- [x] 13 Titan's shore: open (`/watch/titan-shore`), reviewed 8.5 / 8 / 7.5.
- [x] 19 Triton: open (`/watch/triton`), reviewed 8.5 / 7.5 / 8.
- [x] 20 Miranda: open (`/watch/miranda`), reviewed 8 / 7.5 / 7.5.
- [x] 18 Rim of Valles Marineris: open (`/watch/mars-rim`), reviewed 8 / 7.5 / 7.5.
- [x] 4: 16 Pluto (8 / right 7.5 / left 8.5). All 17 places are open.
How the grounds are made (`scripts/pano/`): `core.py` has `ground()` (land in rings round you), `range_()` (mountains with evenly spaced rows), `wall()` (a cliff with a grid of its own), `steep_rings()`, `spread()` (all cores), `crust()`, `blocks()`, `facets()` (sharp broken faces without joints: use it for small detail, small `blocks` draw a net like lizard skin). `finish.py` options: gain, `even` (lifts the dark directions), `relief` (stronger slopes). Mars: `mars-themis.py` and `mars-relief.py` make the real 100 m relief. A bake needs up to 13 GB, so nothing heavy beside it, and no mesh above about 25 million faces in all.
Decisions: tilt and compass were tested with simulated sensors, not on a real iPhone. Photo places use `src/modes/watch/places/PhotoPlace.js`, pictures baked by `scripts/build-places.py`, sources in `docs/PLACES.md`. Each place has its own music (`src/lib/audio/placeMoods.js`) and sound (`src/audio/placeSounds.js`), already written for all of the list.

## 2026-12-24: Audit, second pass
- Quality steps never go up while frames are few on purpose (`sceneFps() < getFpsCap()`): `Pace.tick(dt, want, climb)` for Watch, the same rule in `JupiterScene._adaptQuality`. They still go down.

## 2026-12-24 — The Pleiades from a real photograph, and much lighter (v0.22.0)
- Dust: the invented noise cloud and its streaks are gone. It is now a photograph (NASA, ESA and AURA/Caltech, Palomar), lined up with the star catalogue to about 1 arcsecond, its stars and lens glare taken out by `scripts/build-pleiades-nebula.py`. Past the photo's edge it fades into dark sky.
- Three layers of the photo at different depths slide as you look around; the info says the depth is artistic. 1,400 faint stars from the photo come back as crisp points (`faint.bin`); their distance is not known and labelled so.
- The bright stars have white-blue cores, a wide glow and fine spikes. Stand there: a faint band of dust light instead of the beam, and dark basalt instead of pale ground. My sky: by eye a small tight group; zoom (now 36x) brings the dust out.
- No more ray marching per frame. The sky is redrawn only when the view moves; the ground is a panorama worked out once in strips, then redone at full sharpness when the view rests.
- Software-rendered frame at 1056x2146, before / after, turning: Stay 3456 / 835 ms, My sky 404 / 372, Stand there 7802 / 750. Not measured on a real iPhone: speed, opening time, heat.

## 2026-12-23: Audit, cooler and lighter (v0.21.1)
- `src/lib/perf/power.js`: `useCover` (a sheet lies over the scene: 8 fps; sleep timer over: 0) and a rest rate (20 fps after a minute without a touch, not in the 60 mode). `sceneFps()` is the rate right now: anything that steps quality down on slow frames must compare with it, not with `getFpsCap()`.
- `src/lib/gl/contexts.js` holds the context bookkeeping without Three.js. The first screen must import that, never `gl/index.js`, or Three.js is back in the first download.
- API routes have one overall deadline each (mars-latest 24 s, iss 8 s). `vercel.json`: pictures are kept an hour, a missing file is a real 404.
- Watch texts are written in metric and shown through `L()`. `units.test.js` checks them.
- Findings in `AUDIT.md`, plain summary in `REPORT.md`, ideas in `IDEAS.md`. Not checked on a real iPhone.

## v0.21.0: Watch the Pleiades

- Views Stay, Stand there (imagined world at HD 23514), My sky, and a Journey button. Maths in `src/lib/astro/pleiades.js`, scene in `src/modes/watch/scenes/pleiades*.js`.
- Stars: `scripts/build-pleiades.py` from AT-HYG/HYG. The bright stars' depths are pulled to the cluster mean, because their raw distances are unreliable.
- Dust: `scripts/build-pleiades-nebula.py`. Artistic, not a photo. `public/watch/pleiades/nebula.webp` can be swapped for a photo-based map in the same projection.
- `Stage` option `layered`: stars are drawn at output size on a copy of the blended picture.

## 2026-12-23 — Streaming jets on Enceladus and a sharper Watch (v0.20.0)
- Enceladus: clumps and grains climb from the cracks, slow down and fade, each jet at its own pace. The flow has its own clock, the same in Real and Relaxed; the info says it is sped up.
- All Watch scenes: the picture is now 2.4x (2.5x after a calm stretch, 1.7x at the lowest), built up over several frames that each trace 1.3x (it was 1.6x drawn and shown, up to 2x). `engine/pace.js` decides the level: down after about a second of late frames, back up after 20 calm seconds, waiting longer after each climb that fails. A level change carries the picture over.
- Frame blending reads the old picture with a sharp filter and holds a world's edge still. A light sharpening that stays within its neighbours. Stars no longer overwrite the distance the blending relies on, which left small nicks in the clouds.
- Jupiter: the map (about 36 km a pixel) was the limit up close, so thin streaks along the cloud bands are added in the shader and labelled. No aurora work where there can be none.
- The info sheet says what resolution is held right now.
- Software-rendered cost is about the same as the old 1.6x, and well under its 2x. Not measured on a real iPhone: speed, heat, and the level it holds.

## 2026-12-23 — Jupiter eclipses you can see (v0.19.0)
- A moon in Jupiter's shadow is brightened to a dim coppery grey with its surface readable, each moon by its own amount. The picture says it is brightened. Faint stars (typical, not a chart) stand behind it.
- After 30 seconds of full shadow, time eases on (6 s, "Skipping ahead to ...") to 12 seconds before the first light returns, at Real or Relaxed speed. Tapping the other speed after that stays at the end.
- Frames in this view are mixed against the stars and the moon instead of the turning planet, which had smeared the surface.
- Checked with screenshots of Io, Europa, Ganymede and Callisto before, during and after. Not checked on a real iPhone.

## 2026-12-23 — Music for every world and its time of day (v0.18.0)
- Every route has the right world's music (`src/lib/audio/place.js`), including Stand, Station, Weather pages and Watch, which used to play Home's. Thirteen worlds, each with its own key, range, instruments (`notes.js`), texture and pace (`moods.js`).
- The Sun's height at the site you are looking at sets the time of day: sunrise climbs and brightens, day is fullest, sunset warms, slows and falls, night is dark, quiet and sparse. It slides between them and follows Preview time. Pages that are not about one world play Earth, by the Sun over the app's default place on Earth. Watch follows the light in the picture.
- Scene menus say "Music: Mars, sunset" and have a music volume of their own. While a world's own sound plays, the music steps back beneath it.
- Watch: the old single chord is gone; its Music button plays that world's music and is off until tapped. Your choice outside comes back when you leave.
- Checked by rendering and measuring levels, notes and crossfades. Not checked by ear, nor on a real iPhone.

## 2026-12-23 — Jupiter events you can see, lightning, Enceladus ice (v0.17.0)
- Home's Jupiter rows have "Take me there": the view opens 45 seconds before first touch. A shadow is seen coming over the sunrise line; an eclipse through a zoomed-in camera, with Jupiter's soft shadow crossing the moon's real map (`moonshadows.js` now uses Jupiter's flattened shape and counts the partial parts). Grazes nobody could see are not listed.
- Lightning on the night side comes every 10 to 20 s, always in the present view, in Jupiter up close and Jupiter Station (there also with Motion: Real). In Jupiter up close it is drawn larger than life and labelled so.
- Enceladus: the ground's height is worked out once into a texture, with rough and smooth tracts and a few big scarps instead of even ridges. About 40% less work per frame in a software renderer.
- Fixed: the "Tap for music" hint appeared under the finger on the first touch and took that tap.
- Not checked: a real iPhone.

## 2026-12-23 — Watch, stage 5: Happening now (v0.16.0)
- Home lists what is worth watching in the next day, in your local time: moon shadows on Jupiter, moons in eclipse, the space station's next sunrise, the next sunsets at Jezero and Gale, Earth's phase from the Moon (`src/home/Happening.jsx`, `lib/astro/happening.js`).
- Every row is computed on the phone and tested against the positions it comes from. When nothing qualifies, the row is left out. A station time from an old track says "estimate".
- "Take me there" opens the Mars place four minutes before that sunset (`?go=sunset`), marked "Preview, not live".
- Moons in Jupiter's shadow now go dark in the Jupiter scene.

## 2026-12-23 — Watch, stage 4: Jupiter up close, geysers of Enceladus (v0.15.0)
- `/watch/jupiter`: 14,000 km over the clouds. Cassini map PIA07782 with swirls grown along the map's own flow (`scripts/build-jupiter-tiles.py`, 8 MB of tiles, only those in view are loaded). Storms, Aurora, and Moon shadow, which jumps to the next real shadow when there is none and says when.
- `/watch/enceladus`: the jets stand on the real tiger stripes, traced on Cassini map PIA18435 (`scripts/build-enceladus.py`). "Beside Saturn" goes to the next time the Sun comes out from behind Saturn.
- Computed and tested: Jupiter's spin, Sun, moons, shadows (`bodyframe.js`, `moonshadows.js`), Enceladus' turn, Saturn and eclipses in its sky (`enceladus.js`).
- Not real, and labelled: the orbits, detail under about 125 km on Jupiter, aurora shape, lightning, each jet's shape. Not checked: a real iPhone.

## 2026-12-23 — Watch, stage 3: Earthrise (v0.14.0)
- `/watch/moon`: a 100 km orbit over NASA's LRO heights (474 m) and colour, ray marched with real shadows (`scenes/moonShader.js`, tiles from `scripts/build-moon-tiles.py`, lossless heights because lossy ones showed lines under a low Sun). About 29 MB in the app, only the tiles in view are loaded.
- Earth's phase, size, libration and rotation and the Sun's place are computed (`lib/astro/moonframe.js`, tested). The orbit runs east or west, whichever edge is better lit.
- "Today" or "Apollo 8, 1968", and "Next Earthrise", because around full Moon Earth is only a thin ring of light.
- Typical: craters under about 1 km, Earth's clouds. Not checked: a real iPhone.

## 2026-12-23 — Watch, stage 2: Saturn ring ride (v0.13.0)
- `/watch/saturn`: one continuous path from 15,000 km over the sunlit rings, down between single blocks of ice in the A ring, out on the dark side and back up through the C ring (`scenes/saturn.js`, `scenes/saturnShader.js`).
- Ring colours, gaps and ringlets are Cassini's natural-colour scan PIA11142, placed by known gap radii; band colours are PIA11141 (`scripts/build-saturn.py`). Opacity uses typical Cassini values.
- Computed: Sun height over the rings (south side lit now, about 9 degrees), both shadows, reflected and transmitted light. Below 6 km everything is typical, not observed, and the panel says so.
- Not drawn: moons. Not checked: a real iPhone.

## 2026-12-23 — Watch, stage 1: Earth from the space station (v0.12.0)
- New Watch section on Home, `/watch` (all scenes) and `/watch/iss`. Shared engine in `src/modes/watch/engine/`: HDR picture, glow, several frames averaged for smooth edges, a camera that drifts by itself until you drag, Recenter, picture size that adapts to the phone.
- Station position from NASA's published trajectory (`api/iss.js`, cached at the edge), else the copy the phone kept, else `public/data/iss-track.json` (refresh with `node scripts/update-iss-track.mjs`). The equator crossing matches the one NASA prints in the file (tested). Past the end of the file the orbit is integrated and labelled an estimate.
- Ground: NASA Blue Marble (December and July) and Black Marble 2016 as tiles; only the ones in view are in memory. Built by `scripts/build-earth-tiles.py`. Place names: Natural Earth (`scripts/build-place-grid.py`).
- Computed: atmosphere, sunrise and sunset colours, sea glint, Moon phase. Not live, and labelled: clouds, lightning, aurora.
- Not checked: a real iPhone.

## 2026-12-23 — Sound rebuilt, one soundscape per world (v0.10.0)
- `src/audio/worlds.js` holds each world as numbers, `scapes.js` turns them into sound, `engine.js` plays them. All synthesized. What is measured, modeled or artistic: `docs/SOUND_SCIENCE.md`.
- Every Stand here scene, Mars and the Station has Sound on/off and a volume slider in its menu, and says in its info panel what you hear and why. Airless worlds have an optional suit hum, remembered separately.
- Mars follows the wind speed on the readout. On Jupiter and Saturn thunder follows its flash by distance / speed of sound.
- Fixed: Jupiter's sound ran outside the engine, so volume, the sleep timer and Sound off did not reach it and it could play on after leaving. Noise loops clicked where they joined. Drift float's wind crept higher with every gust. Leaving a scene cut the sound instead of fading it.
- Checked in headless Chromium: levels, no clipping, silence after leaving. Not checked: a real iPhone, its speaker or its silent switch.

## 2026-12-23 — Movement, lightning, Preview time (v0.9.0)
- Clouds on Jupiter, Saturn, Uranus and Neptune move: layers drift at different speeds, towers rise, churn and fray, wisps stream past (`station/flow.js`). Each part follows two overlapping paths that change every cycle, so it does not loop or jump (checked frame by frame). Venus and Titan haze, Mars dust and Io's plume drift too.
- "Motion: Real / Lively" in every scene that moves and in More (`lib/motion.js`). Lively is the default; a device set to reduced motion starts on Real. The info panels say it is sped up. The true speed is an estimate.
- Lightning on Jupiter and Saturn lights the cloud from inside, every 10 to 20 s at night, about 9 in 10 inside your view, weaker by day (`station/lightning.js`). None on Uranus or Neptune: only radio signals were ever detected. The panels say what is a guess.
- "Preview time" slider for every world, with Sunrise, Day, Sunset, Night and Back to live (`ui/PreviewTime.jsx`, `lib/astro/dayplan.js`, tested).
- Fixed: after a stall while loading, a scene could swing to a wild angle for a moment.
- Not checked: a real iPhone. The moving clouds cost more to draw (in a software renderer: Jupiter +17%, Saturn +70%).

## 2026-12-23 — Scene fixes (v0.8.0)
- Every "Stand here" scene, Mars and the Station open with the horizon near mid-screen (Io a little lower, so Jupiter fits above it).
- Winds are never negative: "447 mph westward". Venus and Titan pressures also say "x times Earth's".
- "Loading [world]…" covers a scene until everything in it is ready, and says so if it could not load.
- Saturn and Neptune night clouds lifted.

## 2026-12-22 — Saturn, Uranus, Neptune (v0.7.0)
- `/stand/saturn`, `/stand/uranus`, `/stand/neptune`: the same viewer with cloud tops in place of ground (`stand/clouds.js`): Jupiter's baked cloud shapes mirrored, reshaped, re-lit and re-coloured, plus generated high streaks. Neptune's move fastest.
- Saturn's rings are not drawn: from 78° N they are below the horizon (the limit for the outer A ring is about 64°). The info panel says so.
- Titan and Triton at positions worked out from their IAU rotation (tested). Uranus's moons are left out: no positions for them.
- "Stand here" now on all eleven worlds, in Worlds and Weather.
- Not checked: a real iPhone; `perf:ci`, `test:dock`, storm, heat (skipped on request).

## 2026-12-22 — Stand on six worlds (v0.6.0)
- `/stand/:world` (`src/modes/stand/`): Tranquility Base, Caloris Basin, Venera 13, Huygens, Loki Patera, Conamara Chaos. The Mars sky and ground engine with each world's land, light, shaders. Loaded only when opened; the graphics context is released on leaving (checked).
- `src/lib/astro/worldsky.js`: Sun, planets, stars, Earth from the Moon, Jupiter and sibling moons from Io and Europa, eclipses, for any site. Tested against Apollo 11's landing Sun, tidal locking and Earth's rotation.
- "Stand here" on each world in Worlds and on each Weather page that has a scene.
- Fixed: the Huygens site had the wrong sign of longitude (it is 167.7° E); Titan's Sun is now computed, not approximate.
- Not checked: a real iPhone.

## 2026-12-22 — Mars and Jupiter polish (v0.5.0)
- Mars: two finer ground layers close to the camera, more makes and colors of rock (cobbles, shards, pitted stones), and dust that hangs low so far hills fade from the foot up.
- Jupiter: far cloud towers pale and melt into haze at their base while near ones keep dark shadows; softer, frayed cloud edges; clouds drift about twice as fast and their billows slowly climb.
- Both: you can look all the way up to straight overhead.

## 2026-12-22 — Labels, title, Mars night (v0.4.3)
- Sky labels flip to the other side of their dot, or hide, instead of crossing the title, time, buttons or 3D / Photo switch (`pinPlace.js`, tested). Same for the Station's hotspots.
- Stronger top gradient and text shadow behind the title and time; Mars night ground a little brighter.

## 2026-12-22 — Mars dusk (v0.4.2)
- The ground no longer goes darker at dusk than at midnight, and the horizon keeps its glow after sunset (a stand-in for light scattered many times in dust).

## 2026-12-22 — Station cloud loading (v0.4.1)
- Cloud pictures retry up to three times, then the Station says so instead of staying black. They and the Mars panorama are no longer `no-store`, so repeat visits do not download them again.

## 2026-12-22 — Mars and Jupiter graphics (v0.4.0)
- Station: the painting is gone. Clouds are generated and baked into full-circle panoramas (`scripts/station-sky`), lit live by the real Sun; real moons and stars in their true places. Free look with no snap-back, Recenter button. The older `?look=`, `?clouds=`, `?comp=`, `?colors=` and `?zoom=` options and their code are removed.
- Mars: `src/modes/view/mars/` builds Jezero and Gale in 3D: polar terrain, about 10,000 instanced rocks and slabs, two Sun shadow maps, hills. Jezero's skyline comes from NASA's photo. Mount Sharp moved from south-west to south-east, where it is.
- Jezero has a 3D / Photo switch (PIA24264, same heading). Test-time slider only with `?debug`; the conditions strip wraps.
- Pixel ratio on Mars went from 1.35 to 2.
- What is real, generated or chosen by eye: `docs/COLOR_SCIENCE.md`. Tests: `mars.test.js`, `look.test.js`, `accurate.test.js`.
- Not checked: a real iPhone (look, speed, heat, memory), `perf:ci` / `test:dock` / storm (skipped on request).

## 2026-12-22 — Physically based colours (v0.3.0)
- Station default is now "Accurate": computed sky (`src/lib/astro/skycolor.js`, tested), Cassini cloud colours, blackbody Sun at true size, textured moons, captioned exposure-adapted night. "Painted" in Station options keeps the old look. Reasoning, sources and licence: `docs/COLOR_SCIENCE.md`.
- New assets: `public/station/cloud.webp` (cloud / sky mask), `moon-{io,europa,ganymede}.webp`.
- Other worlds: Home Mars and Station cards, Globe Venus, Titan and Mercury colours.
- Screens: `docs/screens/station/accurate-{day,golden,sunset,night}.png` (`polish-*.png` are the Painted look).
- Not checked: a real iPhone, the Fit view in Accurate, the changed Home cards and globes by eye (they load without errors).

## 2026-12-22 — Station polish, painted look (v0.2.3)
- Time of day from the real Sun elevation (`src/modes/station/grade.js`, tested): day gold, golden-hour orange and rose, sunset magenta and purple, blue-violet night. Edge light on clouds, smooth cross-fades.
- The painted dark disc, point Sun and two painted moons are repainted out of the asset (`scripts/prep-station-photo.py`). The shader draws a soft Sun whose height follows the real elevation, and Io / Europa / Ganymede when up and sunlit (real height and phase; enlarged, left-right squeezed into the frame).
- Night: cloud tops lifted, soft lightning from inside the clouds. The painted bolt sprites are no longer drawn (`bolts.webp` unused).
- Sharper: light sharpen, fine cloud grain (`?grain=0` off; off in battery saver), shorter flow cross-fade. About 0.08 ms a frame for the grain on an M1 Mac; not measured on a phone.
- Camera no longer sweeps; drag and Fill/Fit unchanged. Conditions strip wraps. Lighter top scrim.
- Screens: `docs/screens/station/polish-{day,golden,sunset,night}.png`. Painting licence: `docs/station/PAINTING_LICENSE.md`.
- Not checked: a real iPhone, the Fit view, `perf:ci` / `test:dock` / storm (skipped on request).

## 2026-12-18 — A Weather page for every world (v0.2.2)
- `/weather/:world` (moon, mercury, venus, mars, jupiter, saturn, titan, io, europa, uranus, neptune): back to Weather, dock stays. Unknown worlds redirect to `/weather`. Mars has a Jezero / Gale switch (`?site=gale`).
- `src/lib/conditions/sites.js`: one named place per world (east longitude, -180..180, like the Globe). `solar.js`: Sun direction, local solar time and next sunrise/sunset on every world (Uranus/Neptune via IAU axes, Io/Europa from their real orbits, Titan approximate). `guesses.js`: the ESTIMATED "More educated guesses", each with how we guess.
- Page: place name and coordinates, live local solar time, a small round map (Globe base maps, orthographic on the site, real day/night), Show on globe (`/globe/<world>?lat=&lon=`), the conditions list with inline how-we-know lines, then the estimates.
- Weather list rows: world, place, one number, tag, chevron. The old bottom sheet is gone from Weather: it rendered inside `.screen` (position: fixed, so its own stacking context), so the dock (z 60 in `.shell`) painted over the sheet's bottom whatever the sheet's z-index.
- Venus local solar time ran backwards (retrograde spin); fixed in `venus.js`.
- Tests: `sites.test.js`, `solar.test.js`, `routes.test.js` (weather routes).

## 2026-12-18 — US units by default (v0.2.1)
- `src/lib/units.js` is the one place that formats values: formatTemp, formatWind, formatDistance, formatAltitude, formatPressure, formatSpeed, formatGravity, formatReading (Conditions rows) and localizeText (prose in data files). Data stays SI.
- Default system is US (°F, mph, miles, feet below 1 mile; heights in feet below 5 miles). Spreads convert by ×1.8 only. Mars Pa stays Pa, with psi in the detail line. Gravity shows m/s² and % of Earth's.
- More > Settings: Units: US / Metric, stored as `drift.units` in localStorage.
- Station hotspot notes moved to `src/modes/station/spots.js`.
- Tests: `src/lib/units.test.js` (formatters + a scan that fails on hard-coded °C / km / m/s / km/h / Pa in .jsx files).

## 2026-12-18 — Dock gap on iPhone (v0.2.0)
- Installed app: the layout viewport is 62pt short of the 956pt screen and env(safe-area-inset-*) can read 0, so the fixed dock stopped above the home bar with dark space under it and the title sat under the status bar. Now: `--app-h` from screen.height, safe-area fallbacks, all full-screen boxes `top:0; height: var(--app-h)`.
- Now screen added the bottom inset twice (scroll padding + box ending at the dock); removed.
- Dock = 56px + safe-bottom, once. Screens pad the top by safe-top + 12px.
- `?debug` shows env/used insets, innerHeight, visualViewport, screen, app-h and the dock's edges as lines.
- Tests: `src/lib/viewport.test.js`; `npm run test:dock` (needs Playwright browsers; prints SKIP without them).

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

## Right Now mode (branch `now-mode`)
- **Library** `src/lib/astro/` (astronomy-engine, all local, no API keys). Reusable by other modes:
  `distanceFromEarth`, `lightTime`, `moonPhase`, `marsLocalTime` / `marsSol` (Jezero, Gale), `whatsUpTonight`,
  `voyagerDistance`, `getObserverLocation` (falls back to Long Island, NY). 18 vitest tests (`npm test`).
- **Screen** `src/modes/now/NowScreen.jsx` (single component, no routing): Mars clock (ticks each second) and sol
  counts for Perseverance/Curiosity, Moon phase disc, Jupiter distance + light time, Voyager 1 (and 2) distance,
  tonight's planets with a small sky-direction map. Every card has a tap-to-expand "Why?". Distances refresh each minute.
- **Wiring:** main had no Home/routing yet, so I added a small ✦ button to the Jupiter top bar (opens `NowScreen` in an
  overlay, lazy-loaded; "Jupiter" button closes it). `?now` opens it directly. When the Home/routing work lands, replace
  the overlay with a `/now` route and a Home entry; `NowScreen` itself needs no change.
- **How the numbers were checked** (tests in `src/lib/astro/astro.test.js`):
  - Mars time: Curiosity touchdown = 15:03 LMST at 2012-08-06 05:17:57 UTC (NASA PDS MSL catalog); Perseverance
    touchdown = 15:53 LMST (NASA press kit, 3:53 p.m.). Sol 0 = landing sol, sols turn over at local mean midnight.
    Sol milestones match NASA: Perseverance sol 1000 began 12 Dec 2023 and sol 1500 = 9 May 2025; Curiosity sol 1000 =
    30/31 May 2015, sol 3980 = 17 Oct 2023 (NASA), sol 4000 = 6 Nov 2023, sol 5000 = 30 Aug 2026.
  - Voyager: NASA says Voyager 1 hit one light-day (25.902 billion km) on 2026-11-18 10:16:07 UTC; the model reproduces
    that, plus JPL Horizons figures (relayed by third-party sites) for both probes. Good to about 0.1 %; always shown as ≈.
    Directions were fitted to those distances (Ophiuchus / Pavo, as NASA describes).
  - Moon: next full moon 24 Dec 2026 01:28 UTC. Jupiter at the Jan 2026 opposition ≈ 4.2 AU.
  - JPL Horizons itself was unreachable from this sandbox, so no live Horizons comparison for today's planet distances;
    astronomy-engine's planet positions are accurate to a fraction of an arcminute.
- **Note for View mode:** if it computes Mars time itself, it could switch to `marsLocalTime` from `src/lib/astro` later.
- **Weak spots:** Voyager figures are estimates from third-party relays of JPL data plus NASA's one-light-day point; the
  Moon disc is drawn for northern-hemisphere orientation; the tonight list uses civil-twilight dark (Sun below −6°)
  and the device time zone, not the observer's; location is asked once on open.

## 2026-12-03 — Modes restructure (partial; Mars imagery blocked)
Done: Drift moved to `src/modes/drift/` (unchanged look; small ‹ Home button added), tiny path
router (`src/lib/router.js`), routes `/`, `/view/:placeId`, `/drift` (debug URLs still work),
`vercel.json` SPA rewrite, text-only Home, `PanoramaViewer.js` (cylindrical map, edge-colour
fill above/below, drag/pinch/tilt, eased), `src/lib/mars.js` (Mars24 local time, Earth–Mars
distance; checked against the 2003 and 2025 oppositions), `src/data/places/mars.js` skeleton.
Blocked: NASA hosts are not reachable from the build container, and Wikimedia Commons
(public-domain copies, e.g. "Mastcam-Z's First 360-Degree Panorama", NASA/JPL-Caltech/ASU/MSSS)
began returning HTTP 429. No panoramas shipped yet; View mode is a placeholder.

### Home + routing merged (Right Now wired in)
- Merged the router/Home restructure (`claude/bold-planck-59r4aa`) into main; the app now starts at Home (`/`).
  Routes: `/` Home, `/drift` Jupiter, `/view/:id` View mode, `/now` Right Now.
- Right Now: new Home card + `src/modes/now/NowMode.jsx` (route wrapper with a Home button). The temporary ✦ top-bar
  button/overlay from the earlier wiring was dropped with the old App.jsx.
- Fixed Home cards overflowing the right edge (`box-sizing`).
- View mode computes Mars time in `src/lib/mars.js`; it could switch to `src/lib/astro` later (left alone).

## 2026-12-03 — Cleanup + Jupiter fix (Mars imagery still blocked)
- Mars maths now lives only in `src/lib/astro`; duplicate `src/lib/mars.js` deleted. Place data
  refers to `MARS_SITES` instead of repeating coordinates. `npm test` passes (18).
- Drift station 0: near deck no longer smeared. Added soft roundish cloud detail resolved
  wherever pixels are small, and reduced the x-stretch of the streak noise.
- Drift station 3: water layer has stronger ridged/billowy structure plus dim glowing rifts.
- Mars panoramas NOT added. Reachable: upload.wikimedia.org, commons.wikimedia.org (but the
  original file download returns HTTP 429 persistently). Unreachable (proxy 403/000):
  photojournal.jpl.nasa.gov, science.nasa.gov, mars.nasa.gov, assets.science.nasa.gov.
- Stale remote branches could not be deleted from here (git push --delete and the GitHub
  refs API are refused by the proxy): claude/jupiter-polish-vercel-hiqm6y, claude/bold-planck-59r4aa, now-mode.

## 2026-12-03 — Real-time sky engine, View UI, Home, Drift on real time
Done:
- `src/lib/astro/site.js`: sun/Earth/stars/sunrise-sunset for any site from IAU spin axes;
  `clock.js` (`?at=` override); stars from Hipparcos-derived d3-celestial (BSD-3) rather than
  the Yale BSC (the BSC host was not reachable; the Hipparcos list is public data). 19 new tests
  (37 total). Mars sun time matches an independent Mars24 implementation to <1 s; Mars's pole
  RA/Dec checked to the IAU values and sits ~10° from Deneb.
- View mode now shows the real computed sky (twilight gradient with the blue sunset glow around
  the Sun, true-size Sun disc, stars, Earth as a bluish point) over bare ground; pull-up sheet
  (Now / Look for / About), LIVE/TYPICAL/ESTIMATED tags, time slider ±1 local day + Back to live.
- Home: full-bleed cards with live lines, Jupiter frame; Right Now + Drift near the top.
- Drift: sun follows real Jupiter time at a GRS-latitude spot (`?at=` and `?sun=` both work).
- Screens: `docs/screens/realtime-grid.png`.
Not done / blocked (NASA hosts unreachable; Wikimedia 429):
- Mars panoramas, headings, sky masks, photo grading, photo hotspots, credits, wind audio.
  Mars Home cards are colour fields, not photos; View shows "Photo panorama pending".
- Stale remote branches could not be deleted (proxy refuses).
Known weak: day sky is a flat butterscotch gradient; ground is procedural, not terrain; Earth
brightness uses a Lambert-sphere model (estimated); View clock shows mean solar time while the
sky uses true sun position (both shown in the sheet); Jupiter's sun uses one east-west arc angle.

## Drift: volumetric cumulus (Flight-Simulator-style depth)
Layer 3 (2.6–9 km) is now a short ray-marched cumulus slab (8 steps, sun-tap self-shadow, early-out on clear sky, distance fade) instead of a flat sheet; it also casts shadows on the banded deck. Only one layer is volumetric so phones stay cheap; adaptive pixel ratio still applies. Weak: faint dither pattern when flying inside the slab (station 1); no cloud shadows on layers other than the deck.

## Drift: realistic belt/zone structure
Deck bands now follow Jupiter's real layout (planetographic degrees, belts/zones with unequal widths: broad bright Equatorial Zone ±7°, dark NEB/SEB, thinner temperate belts) instead of evenly repeating sine stripes. Added: jet-driven wavy, Kelvin-Helmholtz-style ragged edges; per-latitude zonal shear of the streaks; blue-grey festoons slanting off the NEB's southern edge; dark barges in the NEB and a white oval in the southern temperate zone, placed irregularly. Weak: Great Red Spot is still placed by hand (not tied to the -22° latitude), and the deck is mostly hidden behind the cumulus slab at stations 0-1, so the pattern shows best through gaps and from below.

## Drift: real cloud depth (volumetric pass)
**What changed**
- New half-res (tier-scaled 0.3-0.5) volumetric cloud pass, MRT target (colour+alpha, mean depth). IGN-jittered ray start that changes every frame, temporal accumulation (reprojection by camera rotation, camera height, and the field's own drift; history weight 0.92), depth-aware 2x2 upsample in the main pass. Sun, UI, grain and god rays stay full-res.
- Two-rate ray march (coarse strides in clear air, ~0.4 km strides in/just past cloud), up to 40 steps (tier 0) down to 18 (tier 3).
- Lighting: Beer-Lambert march toward the Sun (3-5 taps) + a dimmer multiple-scatter term, dual-lobe Henyey-Greenstein phase (silver linings toward the Sun), powder term, sky-coloured ambient from above and a warm bounce from the deck below, occluded by an upward tap and by height in the cloud. Clouds shade each other along the Sun direction (long at low sun).
- Structure: one weather map drives low cumulus fields (tops ~8 km), clustered convective towers (up to ~22 km above the base) and four "hero" masses that are always 8-18 km from the start point and drift past slowly (80 m/s). A clearing keeps the camera out of cloud.
- Deck shadows now come from a small baked top-down shadow map (192x192, +-48 km, refreshed every 3rd frame) rather than per-pixel marching; low sun stretches them (see docs/screens/depth-grid.png).
- Aerial perspective inside the cloud pass: distance fades toward haze, strips saturation, softens detail (LOD). Sun is a small sharp disc (drawn ~2x its true 0.1 deg so it stays visible) with a separate bloom; god rays via a radial march through the cloud alpha at low sun.
- Station 3: a second volume (water clouds, -60..-29 km): dark columns lit by the hot deep from below (occluded by cloud beneath each lump), cool dim light from above, and lightning from inside (30-70 km away now when you are down there, so the light spreads through the columns). The camera sits above most tops.
- Adaptive quality: tiers first (fewer steps, smaller buffer), pixel ratio only after that; recovery after two good windows. `?perf` shows frame ms, GPU ms where the browser offers a timer, tier, buffer size. `?perf&sync` times each pass by blocking on a 1px readback.
- Curious text: pop-up clouds (JunoCam, NASA/JPL PIA24041) added to the ammonia-deck hotspot; the heights quoted in code come from an EGU 2024 abstract and are not shown as fact in the UI.

**Frame time** (honest): there is no phone or real GPU in this environment. Headless swiftshader runs on the CPU and caps near 10 fps, so absolute numbers mean nothing for an iPhone. Relative numbers (swiftshader, tier 1, 390x844): cloud pass ~45 ms at station 0, ~130 ms at station 3 / near towers; main pass fell from ~300 ms to ~180 ms after moving deck shadows into the baked map. Tier cost scales roughly with buffer area x steps (tier 3 ~ 0.45x tier 1 cloud pass). The adaptive system is the safety net; **please check `?perf` on a real phone and tell me the numbers.**

**Judged against the 6 diagnosis points** (docs/screens/depth-grid.png, before above after):
1. Light/shadow contrast: yes now. Lit tops vs shaded sides and bellies, long deck shadows at low sun.
2. Vertical scale: yes at stations 1-2. Towers rise far above the cumulus; from station 0 (50 km) they read more as lumps than spires.
3. Near field: yes. Masses 8-18 km away, some half out of frame; turning 90 degrees shows a different scene (parallax).
4. Haze: near crisp/warm, far soft. Modest; the overall frame is still warm and low-contrast at the horizon.
5. Sun: small, sharp, separate bloom.
6. Station 3: dark columns with warm underglow and flash light. Better, but near columns are smooth blocks.

**Still weak:** towers are pillar-like (too uniform in width, no anvils/overhangs); silhouettes against the sky shimmer slightly from jitter noise (temporal); near water columns lack fine detail; no cloud shadows on the cumulus-to-wisp layers; god rays are subtle; two of the three polish rounds went into noise/step-size fixes rather than shapes.

### Pixelation fix
Cause: the cloud pass ran at 0.3-0.5 scale with a 2x2 upsample (visible texel blocks on cloud edges), the pixel-ratio floor was 0.6 (soft/blocky whole frame on slow phones), and the deck's lump detail smeared into hard horizontal blocks at grazing angles. Now: tiers are 0.75/0.62/0.52/0.44 scale, the upsample is a smooth 3x3 tent with depth weighting, pixel ratio no longer drops below 0.85 (steps and cloud resolution are shed first), and deck lump detail fades out at grazing angles. Cost: the cloud pass is ~2x the pixels of before at tier 0-1, so the adaptive tiers matter more; check `?perf` on a real phone.


## Drift Lab: takram clouds experiment (`/drift-lab`)

A side-by-side test of `@takram/three-clouds` 0.7.6 + `@takram/three-atmosphere` 0.19.1 (+ pmndrs `postprocessing`) against the hand-written ray-marcher in `/drift`. `/drift` is untouched apart from the station 3 night fix below. Code: `src/modes/lab/`. Debug URL params: `?sun=<deg> ?alt=<km> ?yaw ?pitch ?quality=low|low+|medium|high ?perf ?freeze`. A "Lab" link sits at the bottom of Home.

**Library limitations that matter for a non-Earth setup** (README "Limitations" + what we hit):
- Max 4 cloud layers (one weather-texture channel each). We use 3: low cumulus, towers, wisps.
- It assumes Earth. `cameraHeight` is measured against the WGS84 ellipsoid, no matter which sphere/atmosphere you pass. A planet radius other than 6,378,137 m makes the camera "sink" under the clouds and every layer is skipped (we got a fully empty cloud buffer). Fix: keep R = 6,378,137 m (the atmosphere is re-run with that bottom radius).
- Atmosphere is re-runnable: `AtmosphereParameters` (sun irradiance, Rayleigh/Mie/absorption, scale heights) feeds `PrecomputedTexturesGenerator`, so a Jupiter-like atmosphere is real physics, not a recolour. The precompute is ~1 s on a phone-class GPU, but **~85 s on this container's CPU rasteriser**; the lab holds the render loop until it finishes (the generator works in `requestIdleCallback` slices that a busy rAF loop starves).
- Temporal upscaling is "basic and prone to ghosting" (library README); visible as noise/shimmer on thin clouds.
- The STBN blue-noise texture is not shipped in the npm package; we download it from the repo (pinned commit) into `public/lab/`.

**Hacks needed to get a picture**
1. R = 6,378,137 m (see above).
2. The cloud shader's beer-shadow-map lookup returns NaN once the sun is below roughly 17° elevation, poisoning every pixel it touches (and the temporal history): black deck. We patch the lookup out of the cloud fragment shader at startup (`sampleShadowOpticalDepth` returns 0). Clouds still self-shadow through the secondary march to the sun. Not attached to aerial perspective: the cloud shadow cascade also rendered white on the deck, so cloud shadows on the deck are off.
3. Sun is ~27x dimmer (solar irradiance x 1/27.04), so a custom exposure effect (x26) sits before tone mapping (AgX).
4. The banded deck is not a library feature: we reuse the belt/zone shading GLSL from `src/modes/drift/scene/jupiterShader.js` (sliced by marker) on a curved polar-grid mesh that outputs albedo; the library's aerial perspective then lights it.
5. Custom procedural weather texture (`weather.js`): r = broad cumulus, g = clustered towers with clear gaps, b = thin wisps.
6. A library bug: disabling ground bounce while powder is on still sets the `GROUND_BOUNCE` define (`CloudsMaterial.ts` checks `nextPowder`). Harmless here.

**Performance**: temporal upscaling on, quality presets low / low+ / medium / high picked from measured frame time (`?perf` overlay shows ms, tier, pixel ratio, cloud scale, LUT time; `?quality=` pins a tier). No real GPU here: all numbers in screenshots (about 10 fps at 0.75 pixel ratio, cloud scale 0.6) are CPU rasteriser numbers, only good for composition and colour.

**Station 3 night fix in `/drift`**: the lightning flash terms (`lightning()` in `shaderCommon.js`, the flash term in the water-cloud march, and the deck glow in `jupiterShader.js`) were wide, near-white and unbounded, so a close strike clipped the whole deck to a grey-white wash. They are now tight, blue-violet and soft-saturated: the scene is dark with a pocket of lit cloud around each strike.

**Comparison**: `docs/screens/lab-vs-current.png` (lab on the left, current /drift on the right; day = sun 10°, sunset = sun 1°, look 0° and 180°).

**Verdict (honest)**: the library *can* be bent to Jupiter (real atmosphere re-precompute, custom weather, three layers, banded deck under it, real sun, temporal upscaling) but at the end of this pass **the current `/drift` still looks better**. The lab has the right structure (cumulus floor, clustered towers with clear air between them, thin wisps, indigo-to-tan sky, a believable sunset) but it is dim, grey and flat on the sun side, the clouds read as soft grainy blobs rather than cream towers, and it needs ~85 s of LUT time on a CPU rasteriser (~1 s on a real GPU, untested here). `/drift` has bolder, brighter, more sculpted towers. Not enough to replace `/drift`; kept at `/drift-lab` for now. Things worth trying next on a real device: exposure/sun colour retune, a denser/brighter tower layer, re-enabling shadows once the low-sun NaN is understood, and judging smoothness on a phone GPU (CPU screenshots cannot show that).

## Jupiter pre-rendered View (direction change): Blender pipeline + `/view/jupiter`
**Pipeline** (`render/`, see `render/README.md`): `pip install bpy` (Blender 5.3 as a module) works here. `jupiter_scene.py` builds everything from a config dict; `render.py` renders one image; `grade.py` is a light post grade; `batch.py` is the full batch (not run). Cycles + adaptive sampling + OpenImageDenoise, CPU.
Findings that mattered: (1) world-space noise (as briefed) gives real 3D cumulus; (2) a *world* volume for haze blackens the sky (infinite path), so haze is a big sphere volume with height-falling density; (3) the deck is a polar-grid mesh dropped by r²/2R (a UV sphere of Jupiter's radius is far too coarse); (4) procedural noise per ray step was the cost: baking the density into a voxel grid with a Geometry Nodes *Volume Cube* (near fine grid + far coarse grid) made renders ~3.6x faster; volume step-rate had no measurable effect on time; (5) in the Mix node, `inputs['A']` is the float socket, use the RGBA indices.
**Render time on this machine** (4 vCPU, 15 GB, no GPU): 1024x512 @14 spp ≈ 2.7 min; 640x320 @16 ≈ 2 min; **hero 4096x2048 @20 spp, 0.25 km near voxels ≈ 70 min** (4,209 s), ~3.5 GB RAM. Before baking, a 1024x512 @16 preview took ~12.6 min.
**Hero** (`docs/screens/render-iterations/07-hero-final-graded.png`, iterations 01-06 beside it). Honest verdict vs JunoCam PIA24041 / flight-sim golden hour: **not there yet, maybe 50 % of the way.** What works: indigo-to-warm-haze sky, low sun with long cloud shadows, 3D billowy cumulus with lit and shadowed sides, towers standing above the field, thin high wisps, cream tops with violet shadows. What doesn't: the image is soft (0.25 km voxels + denoiser at 20 spp; near clouds look smoky rather than crisp, no fine erosion), the cloud floor is a milky near-white blanket (too uniform, not enough clear gaps, so the banded belt/zone deck is almost never seen), far towers read as flat-topped stumps, shadows are grey-violet more than warm brown, the sun glow and wisps show radial streaks. Next: sharper detail (finer near grid / second near grid), real gaps showing the deck, more tone separation, more spp, on a GPU.
**App**: `/view/jupiter` (`JupiterView.jsx`, `src/data/places/jupiter.js`): PanoramaViewer full sphere (new `uPole` uniform for full-sphere images), calm "Descending…" loader + 2.2 s fade-in, 4096 / 2048 WebP picked by max texture size + `deviceMemory` (`?res=2048|4096` forces), lightning = additive glow bursts at 5 fixed spots below, thunder from the Drift `Ambience` (sound button), readout (altitude / air TYPICAL, Sun LIVE), About + credit, tilt, `?noflash`, `?yaw=&pitch=`. Home Jupiter card now opens it, with a crop of the hero; a small link keeps `/drift` and `/drift-lab` reachable. Screens: `docs/screens/jupiter-view/` (home + 3 look directions, `scripts/shoot-jupiter-view.mjs`). Not done: the optional drifting wisp layer; lightning spots were placed by eye, not tied to cloud gaps; image WebP sizes are small (54 KB / 127 KB) because the render is soft.
**Batch plan** (`render/batch.py`: 4 stations x 4 times of day + 5 night lightning passes at half samples): on this CPU about 16 x 70 min + 5 x 35 min ≈ **21 hours**, so not started here. On a home PC with an NVIDIA RTX (OptiX) Cycles is typically ~10-20x faster than 4 CPU cores for this kind of scene, so roughly **1.5-3 hours** (estimate, not measured; the voxel bake is CPU and ~1 min per image; ~4 GB VRAM). Stations 0/2/3 and the day/sunset/night presets are untested first guesses: preview each at 1024x512 before the long run. Exact commands in `render/README.md`.

## Jupiter hero, sharpness pass (Dec 2026)
**What changed** (all in `render/`): (1) four nested baked density grids, finest 0.08 km out to 16 km, then 0.2 / 0.5 / 1.6 km (was 0.25 / 1.2), cached as VDB so a bake (~7 min, ~3 GB RAM peak, well under the 12 GB cap) is paid once per cloud field, not per image/crop; (2) steep density edges (smoothstep 0.10-0.22 instead of 0.05-0.42) plus edge-only erosion noise (0.9 / 0.42 / 0.16 km octaves, the finer ones only in the finer grids); (3) the **flat-topped stumps were a bug**: the tower height term was clamped, so columns ran on to the grid top and were cut off flat. Now unclamped, with unevenly tapering billowing crowns and a few anvils; (4) real clear gaps (coverage threshold at the noise median); the belt/zone deck is now ~13 km below the camera (it was 42 km, i.e. buried in haze), tiled so stripes appear wherever a gap is, darker (it is the deeper layer), with dark rust belts; (5) the radial streaks came from the high wisp sheet: stretched noise on a plane converges to vanishing points in a panorama. Wisps are now isotropic and fade with distance; (6) the biggest noise fix: the Sun disc caused bright fireflies in the volume that the denoiser smeared into mush. Indirect clamp 3, volume guiding, OIDN HIGH + accurate prefilter. Compare crops in `docs/screens/render-iterations/` (`cb_*`/`cd_*` were scratch; see `compare-sharpness.png`); (7) haze is a homogeneous Rayleigh slab (analytic, ~25 % faster than the old height-profile sphere); (8) grade: S-curve + warm amber shadows + cream highlights + unsharp (art direction, not physics; `--neutral` skips it); (9) export WebP q100 for 4096 (0.8 MB) and lossless for 2048 (1.5 MB); the old files were q80 of a blurred image (127 KB). Viewer start FOV 78 (was 70), pinch zoom unchanged.
**Render time** on this machine (4 vCPU, no GPU): **hero 4096x2048 @ 24 spp, adaptive 0.04 = 7,947 s (2 h 12 min)**, after a one-time 7 min bake. Full-scale 410x205 border crops take 1-1.5 min, 1280x640 previews ~13 min. Raising to 48-64 spp (as asked) would be 4.5-6 h here; I stopped at 24 because the clamp / guiding fix gave more than extra samples did.
**Honest score vs the references (JunoCam PIA24041, golden-hour flight-sim clouds): before ~50 %, now ~65 %.** Sharpness is the big gain (see `compare-sharpness.png`, same crop at 100 %: the old one is smeared, the new one has crisp rims, cauliflower crowns, silver edges and real structure). Towers have round tops and anvils, and there is a real clear gap with deck stripes. What is still weak: the cloud bodies are dark grey-brown and a bit dirty (multiple-scattering energy is lost at 5 bounces plus the clamp, and the grade pushes the dark tones warm); the deck is mostly pale beige with only a little rust; sunlit tops are cream but the overall frame is low-saturation next to JunoCam's contrast; the foreground mass on the left is big and heavy; deck bands are compressed ~500x (2.5 km per degree of latitude) so they can be seen at all, which is artistic not real; the 100 % crop still shows some denoiser waxiness in the dark interiors. A real fix for those needs more bounces and samples (a GPU), and a lighter, more varied cloud-body albedo.
**Batch estimate with the new settings:** 16 images x ~2.2 h + 5 night flash passes at half samples ≈ **~41 h on this CPU**; the cloud bake is shared by all (camera/time-of-day changes don't need a re-bake), so it is paid once. On an NVIDIA RTX with OptiX, Cycles is typically 10-20x faster than 4 cores for volumes like this, so **roughly 2-4 h** (an estimate: I have no GPU here). Stations 0, 2, 3 and the day / sunset / night exposures in `render/batch.py` are still untested first guesses.

## Visual redesign (app shell)
Done: tokens + fonts, night mode, Home (hero "best view now", generated Mars art, coming-soon discs, More), View screens (scrim, SVG icons, auto-fading chrome, glass sheet with Here / Sky now / Why it looks like this, Mars photo note), Right Now (mono numbers, "Why this number" rows), Drift/Lab overlays tokenised, PWA icon + iOS splash + theme-color, hidden `/style`. Screens in `docs/screens/redesign/` (`before-after.png`, `night-mode.png`). Scenes, astro math and Jupiter render untouched.
Known gaps: no Android-size iOS splash set (only 390x844@3x); Jupiter portrait framing unchanged; night veil is a multiply overlay, not per-scene grading.


## Alive: Phase 1, living sky (SkyViewer)
**Done**
- **Twinkle**: per-star random phase attribute, two-frequency sine scintillation in the vertex shader (alpha + a hint of size), x2.2 near the horizon, gentle overall (16 %). `prefers-reduced-motion` drops it to 18 %. `uTwTime` is its own clock so the sleep timer can slow it (`setCalm`).
- **Persistent buffers**: `setTime` now only writes into the existing `BufferAttribute`s (`needsUpdate`); no geometry or material is rebuilt. Stars are a fixed catalogue-ordered list (all stars to mag 4.8), so indices are stable.
- **Earth alpha bug**: the old `* 0.0` term disabled a daylight fade. Decision: every star, planet, moon and Earth now goes through one `visibility(mag, limitingMagnitude(sunAlt))`: the faintest visible magnitude falls from 6.4 (Sun below -18) to about -3.2 (full day), so faint things vanish first, Earth (about -2.5) is gone by day but shows at dusk, Venus can survive into the day. (Phase 3 replaces the Sun-altitude proxy with the sky's own luminance.)
- **Milky Way**: built in galactic coordinates in the background shader (disc, bulge, patchy fbm structure, the Great Rift dark lane, unresolved-star grain, warm centre / cool arms, brighter toward Sagittarius). Orientation: `galacticRowsAtSite` rotates the Hipparcos galactic axes through the same IAU `RotationAxis` path as `starsAtSite` and hands the shader a horizon->galactic matrix; it fades with the Sun via the limiting magnitude and with haze near the horizon.
- **Bright stars**: the 15 brightest catalogue stars get subtle 4-point diffraction spikes and a soft bloom (separate point layer), tinted by the existing B-V colours. Planets and Earth get bloom only.
- **Planets**: Venus, Jupiter, Saturn from Mars via astronomy-engine `HelioVector`; magnitudes from Mallama & Hilton (2018) (Saturn with ring tilt). Checked against astronomy-engine's own Earth-side magnitudes in the tests (within 0.6). Labelled in the view (quiet labels always, ring + full label in "look for" mode); listed in the sheet.
- **Phobos and Deimos** (`src/lib/astro/skyobjects.js`): circular, slightly inclined orbits in Mars's equatorial frame, topocentric (parallax matters: Phobos is only ~6,000 km up), real size, albedo-based magnitude (Phobos about -9 at best), real phase from the Sun-moon-observer angle drawn as a lit disc with the terminator on the Sun's side, Mars-shadow eclipses. Rise/set direction and rates are physical: Phobos rises in the west, sets in the east, every ~11.1 h (2-3 times a sol); Deimos rises in the east and stays up ~2.7 days. They are recomputed every frame so they move smoothly.
- **Phobos/Deimos transits**: when a moon overlaps the Sun's disc it is drawn as a dark disc in front of it and a "crossing the Sun" pill appears. `findTransits()` scans for them (analytic fast path, then re-checked with the exact model); a Mars year scans in a couple of seconds.
- **Tests**: `skyobjects.test.js` (Phobos/Deimos rise/set direction and synodic periods, distances/sizes, transit finder, planet magnitudes, Milky Way: Sirius/Antares/Vega/Deneb land at their published galactic l,b within 0.3 degrees; the galactic centre sits 17.7 degrees from Antares as the catalogue says) and `sky.test.js` (limiting magnitude). 49 tests total.
- Screens: `docs/screens/alive/p1-*.png` (Milky Way, Phobos in the sky and zoomed with phase, Phobos crossing the Sun). Debug URL params for the Mars view: `?yaw=&pitch=&fov=` plus the existing `?at=`. Helpers: `scripts/shoot-alive.mjs`, `scripts/find-moments.mjs`.

**Honest limits**
- **Moon positions are modelled, not ephemeris-exact.** No ephemeris is available offline (JPL Horizons was unreachable here), so each moon's phase at J2000 is arbitrary, eccentricity and orbit precession are ignored. The geometry, speed and direction are right; *when* Phobos is where is not. Everything involving them is tagged MODELLED in the UI. A transit shown is a transit of this model, not a prediction of a real one.
- The Milky Way is procedural, shaped from what the real one looks like, not a survey image. Orientation and the galactic centre position are real, the clumps are not.
- The star "spikes" are an art choice (real bright stars on a camera sensor, not to the eye).


## Alive: Phase 2, sound + sleep timer
**Done**
- **Engine** (`src/audio/engine.js`, `synth.js`, `scapes.js`): Web Audio only, no sample files. A named soundscape plays through fade gain -> sleep gain -> limiter (hard-knee compressor, ratio 20, 3 ms attack) -> speakers. Every level change is a slow `setTargetAtTime` glide, so nothing pops; stop() fades out then suspends the context. Noise is generated in code (brown / pink, crossfaded loop seams).
- **Mars** (`MarsScape`): low stereo brown-noise bed + a quiet airy hiss, both driven by the Sun's altitude through `marsSoundState()` (tested): by day the wind is higher, brighter and gustier (headless level: about 3.6x the night level), at night it calms and a faint tonal drone (open A / E chord, slowly beating detuned pairs) rises under it. Dusk glides over several seconds. The bed "breathes" through a multiplier stage so it can never go negative.
- **Jupiter** (`JupiterScape`): the existing Drift `Ambience` (drone, wind, thunder through a generated room) hosted in the shared engine (it now accepts `{ctx, out, makePanner}`; `/drift` still builds its own context and is unchanged), plus panned gusts. Thunder is fired from the live lightning flashes and arrives from the flash's direction.
- **HRTF**: thunder (direct part; the reverb tail stays diffuse) and gusts are `PannerNode`s with `panningModel = 'HRTF'` at fixed world positions. The `AudioListener` follows the view each frame (forward/up glide with a 40 ms time constant), so a gust from the west stays in the west as you turn. The direction maths (compass direction -> Web Audio frame, and Panorama viewer frame -> Web Audio frame) is unit-tested.
- **Consent**: sound stays off until a tap. First touch shows a calm "Tap for sound" pill that fades by itself in 7 s (only if no choice is stored); tapping it starts the sound. The sound button toggles it. The choice is remembered in `localStorage` (`drift.sound`, try/catch); if it was "on", the first tap anywhere resumes it (browsers need that gesture).
- **Sleep timer** (moon-with-z button in the View chrome, `sleep.jsx`): 15 / 30 / 60 min. During the last four minutes: the sound glides down (sleep gain), a black veil rises to 93 % (eased with a smoothstep, so zero slope at both ends; max change per 250 ms tick is under 1 %), the twinkle slows (`setCalm`: speed -80 %, amplitude -70 %). At the end the sound stops (not stored as a user choice); a tap wakes the screen again. Debug: `?sleepspeed=60` runs a minute per second; I ran it headless and sampled the veil: monotonic, no steps (`docs/screens/alive/p2-sleep-*.png`).
- Tests: `src/audio/audio.test.js` (direction mapping, Mars wind/drone vs Sun altitude incl. smoothness, sleep fade curve). A headless Chromium run started both soundscapes (context running, no console errors, sensible RMS levels).

**Honest limits**
- No ears here: levels and spatial placement are checked by numbers (RMS, unit-tested geometry), not listened to. The sounds are a synthesis of what Mars wind recordings are like (low rumble), not a recording. Real Perseverance microphone clips could be layered later.
- HRTF needs headphones to be convincing; on speakers it is just stereo-ish.
- The Jupiter drone/wind bed itself is the old Drift synth, unchanged apart from hosting.
- iOS: audio can only begin from a tap, and the context is suspended when the screen locks; the sleep timer keeps counting but the sound will have stopped by then.


## Alive: Phase 3, Mars sky and horizon
**Done**
- **Sky** (`src/modes/view/marsSky.js`, hand-written, no library): single scattering through a spherical Mars with an exponential dust layer (scale height 13 km, optical depth 0.55), the planet's shadow, a Sun-transmittance table and a 24-step view ray. Dust phase function per colour band (forward-scattering blue, so the Sun gets a real blue glow at sunrise/sunset while the day sky is butterscotch). Parameters were solved numerically against known Mars sky colours (blue-dominant within ~23 degrees of the Sun, wide-angle G/R 0.5, B/R 0.2). The result is a 96x64 LUT re-baked in JS when the Sun moves 0.02 degrees, uploaded as a half-float texture.
- Sun altitude drives: sky colour, haze, exposure (partial adaptation, so dusk is a real dimming), star/planet/moon fade (limiting magnitude from the sky's own luminance), Milky Way visibility, and ground light (direct + ambient) and the Sun's disc tint.
- **Horizon** (`skyShaders.js`, `fgFrag`): four fbm ridgeline layers at 3/9/24/70 km; haze follows the dust's extinction over each layer's distance and takes the sky's own colour at that elevation, so far ridges melt into it. Place-specific hints in `src/data/places/mars.js` (Jezero: delta/rim bumps; Gale: Mount Sharp, terraced, to the south-west). Procedural ground with rocks and three noise octaves, plus slow drifting dust near the horizon. Stars are drawn before the foreground, so they stay behind the horizon.
- Tests: `marsSky.test.js` (day R>G>B, blue glow at sunset, night floor, limiting magnitude monotonic, tone map). 64 tests.
- Screens: `p3-day`, `p3-sunset` (blue glow), `p3-twilight`, `p3-gale` (Mount Sharp), `p3-night-mw`.

**Honest limits**
- The horizon is a tasteful stand-in, not terrain. Ridge heights are exaggerated about 1.7x (true ones are a few pixels on a phone). Real photo panoramas should replace it.
- Single scattering only; multiple scattering is folded into the fitted parameters. The sky is plausible and physically shaped, not a radiative-transfer reference. No dust-storm control yet (`DUST.tau0` is the knob).
- The glow's core is deliberately whitened and the whole sky is slightly desaturated, which is a display choice.
- Ground colour is an art-directed albedo; it is not matched to rover photos.

## Phase 4 (not done)
Tap-a-star card and next-event strip are NOT built; see "Future phases" in BRIEF.md.


## Polish 1: Mars sunset glow
- Before: `docs/screens/alive/p3-sunset.png` (huge violet-blue blob). After: `docs/screens/polish/sunset.png`, `twilight.png`, `day.png`.
- Cause: fitting the dust parameters made the blue lobe wide (blue out to ~23 degrees) and the slant-path extinction tinted the whole low sky blue.
- Fix (`marsSky.js`): brightness still comes from the scattering model (tightened a little so it falls off like real Mars skies); the *hue* is now blended from tan/grey-brown to a pale cyan-blue by angular distance from the Sun (`DUST.haloDeg`, 6 degrees = half-way, so the halo reads ~10-15 degrees across). Slant-path colour split is pulled toward grey (`effShare`), blue forward lobe narrowed.
- Compared by description with NASA's Gale sunset (PIA19400): small pale blue halo hugging the Sun, tan sky, dark zenith. Not pixel-matched; I have no access to the image here.
- Limit: the hue blend is art direction on top of physics, and the tan plume above the Sun is still a little brighter and pinker than the real photos. Venus/Earth labels are real positions; Venus does sit near the glow at dusk on this date.


## Polish 3: curiosity extras (done; committed before the Jupiter re-render finished)
- **Tap card**: tap any visible star, planet, Earth, moon or the Sun in the View sky (`SkyViewer.pick`, 30 px radius, brighter things win ties; tap-vs-drag is 9 px / 450 ms) -> a glass card with name, what it is, distance and "light left X ago" in mono rows. Tap empty sky or the card to close. The label pins open the same card. Screens: `docs/screens/polish/card-planet.png`, `card-star.png`.
- **Next up** in the sheet: sunrise, sunset, Earthrise/set (scanned + bisected), next Phobos transit (120-sol scan, modelled) and conjunctions between Venus, Jupiter, Saturn and Earth as seen from Mars (< 4 degrees, next 700 days), each with a live mono countdown (`events.js`, tests in `events.test.js`). Screen: `sheet-next-up.png`.
- Honest limits: star distances are a hand-typed table of rounded literature values for ~60 bright stars (others show "not listed"); Phobos transits are the modelled moon, so a shown transit is not a prediction of a real one; conjunctions are geometric closest approach seen from Mars (no horizon/daylight check); countdowns are in Earth hours.
- Ideas for the discovery journal, daily postcard and PWA notifications are in BRIEF.md under "Future phases" (not built).

## Performance test + first heat fixes
- **/perf** (Home > More > Performance test): six real-scene tests (Drift idle 5 min, Drift looking around 5, Drift deep + lightning 5, Jupiter still 3, Mars night 3, Home idle 2), each runnable alone or all in sequence. Each test is a fresh page load of the real route with a small timer + Stop pill; the screen is kept awake with the Wake Lock API. Per test: avg fps, 1% low, p50/p95 frame ms, GPU ms (EXT_disjoint_timer_query where present; not on iOS Safari), long frames (>50 ms), fps per 30 s slice, tier / pixel-ratio / cloud-buffer changes with timestamps; battery % and warmth 1-5 before and after; device info (UA, screen, DPR, WebGL renderer, max texture, Low Power Mode guess from the animation-frame rate). Results table, "Copy report" (plain text), Share, history in localStorage. A throttling verdict (fps falling >20% over a run) offers Battery saver.
- Headless end-to-end run: `node scripts/perf-e2e.mjs 14` (example in `docs/perf/example-report.txt`; software GL, so absolute fps are meaningless there).
- Heat fixes: see the numbers in `docs/perf/heat-fixes.md`.


## Polish 2: Jupiter hero (NOT finished)
- Tooling only, no new image shipped. `render/grade.py --mood [--mask alpha.png]` recolours the sky (indigo -> lavender -> tan) and warms/lifts cloud shadows; `render/jupiter_scene.py` gained `film_transparent` so a cheap alpha render (`--set film_transparent=True`, ~3 min at 1280x640) can cut the sky out. On a 1280x640 test this fixed the grey smoke and Earth-blue sky by grading alone.
- Remaining: a full 4096 raw re-render (~1.5 h here), grade with the mask, export 4096 + 2048 WebP, update the Home crop and `docs/screens/render-iterations/compare-v3.png`. Raw renders were not kept, so it must be re-rendered.

**Polish 2 update (no more rendering, per the request).** Tried regrading the *shipped* 4096 hero (`grade.py --mood --soft --refine --mask <1280 alpha>`) instead of a fresh render. At 1280 it gives an indigo sky and warmer clouds, but at 100% it fails: the alpha mask is low-res, so cloud edges get a glowing halo, and snapping it to the image leaves lavender blotches inside cloud edges; the clouds are also re-graded 8-bit, so they come out crunchy grey-brown. **Nothing was exported; the hero in `public/places/jupiter/` and the Home crop are unchanged.** The good result needs the raw render + a full-res alpha pass (a few hours of CPU); that is the only way to get v1's mood with v2's sharpness. `--soft` and `--refine` are kept in `render/grade.py` for that.

## Perf test, first phone report (iPhone, Drift idle, 5 min, 1e0722e)
- avg 24.2 fps vs the 30 fps cap, 1% low 12.7, p50 40 ms, 913 of 7264 frames >50 ms; fps per 30 s flat (21-27): **no thermal throttling in 5 minutes**.
- Cloud tier hunted t1→t0→t1→t2→t1→t2; each change rebuilds the buffers (a hitch). Fix: step down fast (avg > 1.2x target; drops pixel ratio to 1.0 before tier 3), step up only after 4 good windows and a lockout that doubles each time we had to step down (45 s, 90 s … 10 min).
- The phone cannot do 30 fps at tier 1-2, so the scene is GPU-bound. The report now includes "GPU by pass" (clouds vs main sky+particles, one synced sample per ~90 frames; iOS has no GPU timer query) to say where the time goes. Also fixed a bogus last slice in "fps per 30s".

## Perf test, second phone report (3571c6a)
- Drift a/b/c: **stable 30 fps** (1% low 21-25, 3-12 long frames per 5 min), tier hunting gone, no throttling, warmth 1-2, battery -1% per test. But the ladder climbed to tier 0 / 1.5x and sat there: pass samples at station 1 were clouds 14.5 ms + main 13.3 ms of a 33 ms budget (~85% GPU busy, the cause of heat); station 3 only 4.5 + 9.3 ms.
- Fix: default ceiling is now tier 1 and pixel ratio 1.25 (1.5 / tier 0 only in Smooth 60). Expected: clouds about 2.4x cheaper, main pass about 0.7x.
- Bug in the report: overlay loops (pins, flashes, hotspots, listener) were recorded as frames, doubling counts (Mars slices said 60 fps) and hiding whether the Jupiter still view idles. Now only scene loops record. d/e numbers from that report are not reliable.

## Live Jupiter v2 (clouds that read as clouds)
Commits: (a) baked 3D noise textures, same look, cheaper march; (b+c) puff-stack shapes (round cumulus, rounded towers 1:1-1:2, anvils, camera clearing, wisps), indigo-to-tan sky, 3-octave multiple scattering + Beer-Powder + dual-lobe HG, warm bounce/sky ambient, lumpy ceiling from below at station 2 (flat streak layer hidden there); (d) blue-noise jitter + neighbourhood clamp of temporal history; Home: Jupiter card to /drift + "Still view" link.
Perf (headless software GL, `node scripts/perf-live.mjs`, tier 1, ms; only ratios mean anything): cloudMs before 73 / 325 / 62 / 148 (stations 0-3); after 457 / 302 / 165 / 126. mainMs before 146/176/120/104, after ~145/~200/112/102. Station 1-3 equal or cheaper; **station 0 is ~6x costlier than before** (the old field was nearly empty seen from above, the new one has real coverage). Mitigations applied (fewer far light steps/octaves, early exit, 26 steps above 30 km) only took it from 539 to 457. Texture memory ~10 MB. 30 fps cap / idle / battery saver untouched. No owner /perf report was pasted, so no phone numbers.
Still weak: station 0 (from above: soft, hazy flat mass, smooth egg-shaped distant towers, perf); cloud tops show speckle when few frames have accumulated; station 1 is far more cloud-like but much less contrasty/purple-shadowed than the Blender hero (`compare-hero.png`); night is very dark; station 2 ceiling is mottled rather than clearly lumpy. No cloud reads as a pillar anymore.

## Drift cloud regression fixes (live clouds v2.1)
Owner's iPhone screenshot of station 0 showed salt-grain on the deck, floating egg blobs, a streaked/stair-stepped horizon, unreadable title and a black band at the bottom. Fixed, one commit each (before/after at 393x852 DPR 3, stations 0-3: `docs/screens/cloud-fix/`):
- **Grain**: edge erosion cut from 0.34 to 0.14, applied only at true edges and gone beyond ~40 km; shape noise now mostly 4 km / 2 km billows (1 km octave 0.18 -> 0.08); softer density threshold.
- **Eggs**: towers and tower clusters now sit on a cumulus skirt (deck density is raised around them) and use more noise in their density, so they merge into the deck with lumpy tops instead of smooth ovals.
- **Horizon**: far cloud field fades from 80 km and takes full aerial perspective; the main pass melts the layer stack into the sky's horizon colour near the limb (no stair-steps).
- **Black bar**: canvas is `position: fixed` at 100vw x 100lvh; the renderer reads its size from layout / visualViewport, not `innerHeight`.
- **UI**: top and bottom scrims (fade in with the UI), text at text-1 with a double shadow, title on its own line under the buttons, safe-area padding.
Still weak: the distant flat deck bands at station 1 still show faint horizontal streaking (main pass layers, not the volumetric field); puff edges are bubbly at DPR 3 before many frames accumulate. Headless swiftshader only: not yet confirmed on the phone.

## Globe (`/globe/:body`)
Built this session, merged in per-world groups. See BRIEF.md "UPDATE (Globe)" for the data sources and zoom limits.
- Verified from the sandbox (host allow-listed for this session): Trek capabilities XML, tile fetches with `Access-Control-Allow-Origin: *`, layer names and zoom ranges for Mars, Moon, Mercury, Venus, Io, Europa, Titan; headless DPR 3 screenshots of all nine worlds in `docs/screens/globe/` (Mars and Moon: whole globe, mid-zoom, close-in, terminator, pin card, facts sheet, tour caption).
- Not verifiable here: real-phone performance and heat (headless only: idle = 0 frames, drag/settle a handful of frames), touch gestures (pinch, twist, two-finger tilt were written to the pointer-event spec but only mouse drag, wheel, double-click and taps were exercised), iOS toolbar behaviour, tile throughput on a phone network.
- Known weak: tiles pop in as squares when the network is slow (loading order is centre-first, coarse level first); relief is shading only; Venus has no relief; Io/Europa/Titan lighting is illustrative; Saturn is a placeholder (Jupiter uses the real Cassini PIA07782 map, flipped vertically in the bundled file to match the sphere UVs); ambient sound exists on Mars only (Mars wind scape).

### Globe: real terrain (Mars, Moon)
- Vertex displacement from the same elevation tiles that drive the shading (`displace: true` + `dem.zeroGray` in worlds.js). Height = (gray − zeroGray) × rangeKm / radius × Relief slider (true scale at ×1). Patch meshes are 32×32 per tile; the bundled sphere is 360×180 and sinks ~1.2 km × slider under the fine tiles so the two never cross. Camera focus follows a coarse 1024×512 CPU height grid so it stays above peaks.
- Limits: elevation tiles stop at z5 (about 1.3 km/px on Mars, 0.24 km/px nominal on the Moon) while imagery goes to z7/z8, so fine detail is still shading. 8-bit elevation steps (~115 m Mars, ~78 m Moon) can terrace at high slider values. Faint steps are visible at tile borders on the far horizon. No terrain shadows. Not tested on a real phone (vertex texture fetch + 65k-vertex sphere).
- Mercury is displaced too (USGS/MESSENGER DEM z0-5, zeroGray 0.54 from the roughly -5.4 to +4.5 km range). Its elevation tiles are ~0.9 km/px at z5 versus colour to z7, so close-up detail is shading.

### Globe: Jupiter cloud decks (fake 3D, replaces the old "cloud tops" note)
- Base: Cassini ISS map PIA07782 (NASA/JPL/SSI, Dec 2000). A Juno/Cassini/Hubble mosaic with a checked public-domain licence was not found, so this stays the base. Height map `public/globe/jupiter-height.webp` is baked by `scripts/bake-jupiter-height.py` from the map's luminance and saturation (bright and pale = high), lightly blurred, with an added GRS dome and collar and low hazy poles.
- Shaders in `src/modes/globe/jupiterLayers.js`: bump lighting from the height map under the real Sun; 6-tap soft self-shadow marched toward the Sun (strongest near the terminator); bluish-dark polar haze; limb darkening; swirl detail noise below L<0.5 (invented, not measured); 3 transparent shells at +0.22%, +0.52%, +0.95% radius whose cloud masks slide at slightly different speeds per latitude band; two haze shells (scale-height glow + thin bright line). The shells' motion advances only while frames are drawn, so idle stays at 0 redraws and the churn is visible during orbit, flights and inertia only.
- Zoom limit: closest L=0.4 (about 28,000 km above the cloud tops). The map is ~107 km/px, so the Great Red Spot is already magnified ~5x there; closer than that it would be mush. "Dive in" appears below L=0.9 and opens `/drift?station=1&autostart&yaw=...` (station index 1, the ammonia deck); near the spot the yaw faces Drift's fixed GRS direction, elsewhere it turns with longitude. The location is only a hint.
- Memory: colour map 4096x2048 with mipmaps ~44.7 MB + height 2048x1024 (no mips) ~8.4 MB = ~53 MB, inside the ~60 MB budget; shells share both textures.
- Not verified: real-phone fps/heat (about 4 extra full-sphere draws plus 6+3 height taps per pixel on the base), Drift hotspot visibility after the dive.

- Jupiter close-ups (update): closest zoom is now L=0.03 (about 2,100 km above the cloud tops, was 28,000 km). Below L=0.7 the base shader fades in invented cloud structure: warped 3D fbm (no seam, no pole pinch; octaves fade out under ~2 px so it never shimmers) that drives colour (cream tops, brown troughs), a screen-space bump normal, and the soft shadow march (step shrinks with pixel size, so puffs cast shadows). Shells also break into fine puffs and thicken up close. All invented; the About sheet says so. Cost: roughly 7 noise evaluations per pixel (each 3 octaves plus warp) only when closer than L=0.7; not measured on a phone.
- Jupiter close-ups, HD pass: the invented cloud noise now uses 5 octaves (was 3) with a stricter anti-aliasing fade (octaves vanish under ~2.5 px cells) and a gentler weight decay, so it stays crisp without shimmer. Tried and dropped: a 64³ noise volume (cheaper per octave, but visible repetition and a sand/wood-grain look).
- Jupiter close-ups at 3x: inside L<0.35 the globe draws at up to 3x pixel density (2x elsewhere, power saver still caps it), and steps itself down by 20% (to a floor of 1.5x) if frames average slower than ~42 ms during motion. Optimisations: the surface slope now comes from screen-space derivatives (1 noise evaluation instead of 3), the shadow march uses a shared warp and 4 taps when close, night-side pixels skip the fine detail, and the cloud shells discard empty fragments and no longer sample the colour map. Software-GL benchmark of the same close view at 2x: 640 ms before, 400 ms after (about 38% less); relative only, not a phone measurement.

## Music (generative ambient score)
Built and merged. See BRIEF.md "UPDATE (Music)" for the design. Verified here: 113 tests (theory: every chord and bell in key, no bell a semitone against the chord, progressions never repeat; crossfade plan; mood routing; balance maths), `npm run build`, headless Chromium with a real AudioContext (hint, tap, remembered choice, long-press panel, mood switch on navigation without restart, suspend when hidden / resume, fully suspended after off).
- Offline 60 s renders per mood, `docs/audio/*.png` + `report.json` (peak, RMS after the fade-in): Home -9.6 / -19.0 dBFS, Mars -10.2 / -17.5, Moon -10.5 / -20.3, Jupiter -9.7 / -18.0, Venus -9.6 / -18.4, Saturn -10.2 / -18.7. All peaks are well under -3 dBFS; no window under -60 dBFS in any mood (the pads never fall silent; the gaps are between bells); biggest change between neighbouring 100 ms windows after the fade-in is 2 dB. A render that switches Home to Moon at 25 s and starts a sleep fade at 45 s shows no dip or jump at the switch (-18.4, -20.0, -20.9 dB) and fades to -42 dB.
- CPU (software, relative): rendering 30 s of Jupiter music took 2.8 s in an OfflineAudioContext (about 9% of one core of this sandbox, reverb is two thirds of that), 1.7 s in battery saver (5.5%), 1.2 s with the reverb removed. `AudioContext.renderCapacity` is not available in this headless Chromium, so real audio-thread load on a phone is not measured.
- Not verifiable here: how it sounds on AirPods/phone speakers (loudness was set with a limiter and a -9.5 dBFS ceiling but judged by numbers only), iOS behaviour when the screen locks, battery drain over an hour, and whether the long-press panel is discoverable (a double-tap and right-click also open it).

## Live Jupiter globe (real-time rotation, moons, lightning, aurora)

Code: `src/lib/astro/jovian.js` (+ `jovian.test.js`), `src/modes/globe/jupiterLive.js`, `jupiterLayers.js`, `GlobeScene.js`, `GlobeMode.jsx`. Screens: `docs/screens/globe/live-*.png` (393x852, DPR 3).

**Real:** System III rotation (9h55m29.7s) from the real clock (`?at=` works); Galilean moon positions (astronomy-engine JupiterMoons); moon shadow and transit geometry; next Io/Europa transit or shadow-transit countdown; Io/Europa/Ganymede/Callisto sizes.
**Modelled / approximate:** differential rotation (equatorial band System I, slower at high latitude, smooth blend, mild shear); Great Red Spot longitude (System II 66 deg on 2024-12-13, +21 deg/yr; System III-II offset 147.6 deg at that epoch, from JGRS / Great Red Spot Transits 2025 sheet and Simon et al. 2024; labelled approximate); lightning positions (Juno: clustered near the poles; flashes are random, seeded storm regions); auroras (shape, tilt ~10 deg, colours follow Hubble false-colour; Io footprint is at Io's real position, its brightness is invented). The cloud map is the Dec 2000 Cassini photo, shifted so the GRS sits at its current longitude.

**Power:** Live is on by default only for Jupiter. Drawing runs only while Live is on and the page is visible (30 fps cap, DPR cap 2, adaptive DPR, saver mode drops to <=3 flashes, no clusters, no aurora curtains). Live off = 0 redraws; hidden page = loop stopped. New perf test `g` "Globe Jupiter live" (`/globe/jupiter?live=1&speed=60`) added; the globe now records frames into the probe.

**Perf numbers (headless Chromium, SwiftShader software GL, DPR 3 requested, 393x852; not a phone GPU, so absolute fps is not meaningful):**
| case | redraws | frame time |
|---|---|---|
| Jupiter globe before (HEAD) idle | 0 fps | n/a |
| after, `?live=0` idle | 0 fps | JS render submit ~0.4 ms |
| after, Live on | 1.4 fps in software GL (rate limited by SwiftShader, adaptive DPR holds 2.0) | JS render submit ~0.7 ms |
Per-frame astro update (clock advance + sun + moons + shadows): ~0.09-0.12 ms. On a real device the 30 fps cap applies. A full 3 min /perf run on a phone is still needed for heat/battery numbers.

**Known limits:** verified only in headless software GL; lightning screenshot uses held debug flashes because real flashes are short and the headless frame rate is ~1 fps; GRS longitude depends on the S-III/S-II offset assumption and drifts, check against a current transit table; the map is a 2000 photo, so storms from other dates are not shown.

## Globe: fluffy Jupiter cloud tops (volume slab)
Problem (owner's phone, `docs/screens/globe/jupiter-3d-close-dpr3.png`): zoomed in, Jupiter looked like a streaky painted sheet, nothing had height. Fix, in `src/modes/globe/jupiterFluff.js` (Drift's cloud shaders untouched; only its noise generators are imported):
- A thin raymarched slab (R 1.0003 to 1.0014, about 77 km) above the deck, fading in between 4,000 and 2,500 km altitude. Density from band coverage (map brightness: zones dense and cream, belts sparse and tan, plus large clusters and clearings) x dome-height profile from the baked Perlin-Worley/Worley volume x edge erosion from the detail volume; isotropic; slow differential wind by latitude. 7 to 16 steps (more at grazing angles), blue-noise jitter, 2 Sun taps per lit sample (dual-lobe phase for silver linings, powder term), deck shadows from a few more taps toward the Sun (long at the terminator).
- Rendered at reduced resolution into a target and composited premultiplied between the base and the old shells, with a small 5-tap smoothing to hide the jitter grain. Old streak detail in the base shader is off once the slab is in; shells fade to 12 %; the east-west stretch in the old detail and the shells is gone (isotropic).
- Zoom limit lowered from L=0.03 to L=0.012 (about 840 km). Dive in is unchanged.
- Perf: Globe frames and a simulated drag are now recorded; new `/perf` test "Globe Jupiter close" (id h; the other Globe test, "live", is g). Debug: `?sunlon=`, `window.__globe.fluffOff`, `.fluffTier`, `.sunOverride`.
- Polish rounds (screens in `docs/screens/globe-fluff/`, 393x852 DPR 3): (1) first volume: round blobs, too small and sparse, read as popcorn; (2) bigger lobes (tile 320 km), taller slab, more coverage, stronger contrast; (3) deeper light taps for relief, smoothing in the composite against grain, finer erosion; (4) large-scale clusters and clearings, belts tan and sparse; coverage retuned after it came out too dense; (5) base detail fully off under the slab (cost), perf tiers. A shader compile bug (`patch` is a reserved word in GLSL) cost one round.
- Headless perf (software GL, `node scripts/perf-globe-fluff.mjs`, 393x852 DPR 3, median of 4 frames, ms, noisy: only rough ratios): zone old 844-899, saver 1033-1235, normal 1150-1232, Smooth 60 1671-1761; grazing tilt old 661-934, saver 785-1005, normal 1043-1123, Smooth 60 1471-1710. So the volume costs roughly the same as the old pass at saver, about 1.2-1.4x at normal, about 2x at Smooth 60. (An earlier tuning round measured normal at 4.6-6x of old at DPR 1 before the step, resolution and tap cuts; those numbers are superseded.) Software numbers say little about an iPhone GPU.
- Still weak, honestly: (a) it reads as cumulus from every angle, but at the closest zoom the puffs are big soft lumps, a bit clay-like, and blue-noise stipple is visible at the puff edges (the 5-tap smoothing only hides it); (b) colour is one warm cream-to-tan family, with less contrast between sunlit tops and creases than a real cloud photo; (c) all puffs are about the same size (clusters vary coverage, not scale); there are no towers or anvils; (d) the horizon in grazing views fades by distance, with no real aerial perspective; (e) deck shadows are 2 to 6 taps, so very long terminator shadows are a little noisy; (f) not tested on a real iPhone (fps, heat, WebGL3D texture generation hitch of the one-time noise bake under 8,400 km); (g) at the terminator the deck beneath goes nearly black, as the old look did.

- Merged with the live Jupiter globe work: the slab shares the base material's band-shear and moon-shadow uniforms, so it slides with the map (differential rotation) and carries the Galilean moons' shadows; lightning and auroras are not drawn on the slab (they sit above or below it).

## Conditions (weather/climate card)
Done in separate commits: research doc, engine + tests, UI card, Mars sky link, real Mars data. Screens in `docs/screens/conditions/` (393x852 DPR 3, `node scripts/shoot-conditions.mjs`).
- Real data works: the deployed `/api/mars-latest` returns Perseverance sol 1979 (pressure 672-705 Pa, air 195-253 K) and Curiosity sol 4967 (740-818 Pa, 200-269 K) from atmos.nmsu.edu. The archive has no CORS (hence the route) and a cold function call takes 38-60 s (then CDN-cached, 0.3 s), so the app reads a committed snapshot first and upgrades in the background.
- No recent real wind for either rover (Perseverance has no wind file; REMS wind is -999 at sol 4967) and no dust opacity in the archive: wind and dust stay TYPICAL.
- TYPICAL curves were calibrated against these real files (pressure was ~8% high in the first draft).
- Weak: Saturn/Ice-giant wind profiles are rough (L confidence); Titan Sun position is illustrative; the dust haze change in the sky is subtle; the weekly snapshot refresh is manual (no scheduled job); Station UI is a card plus a one-line strip only.
## Station (`/station/jupiter`): lit-puff clouds
- Kept: route, fixed camera, real solar position, moons/eclipses, readouts sheet with LIVE/TYPICAL/ESTIMATED tags, hotspots, sound, sleep timer, night mode, perf tests `j` (Station idle) and `k` (Station night with lightning), unit tests (local solar time, moon eclipse detection).
- Swapped only the cloud renderer: volumetric march + temporal accumulation -> lit puffs (`puffField.js` layout, `puffBake.js` atlas, `puffShader.js` shading). Old path stays behind `?clouds=raymarch`.
- Composition lives in `composition.js`; three variants rendered: `docs/screens/station/composition-{a,b,c}.jpg`.
- Real vs invented: positions of the Sun, moons, local time, wind shear sign/size, atmosphere scale are real. Cloud shapes, tower placement, the drifting motion (a slow back-and-forth, NOT the real 100 m/s winds), the golden sky grade, moonlight level at night (brightened so a night scene is readable) and flash positions are invented/art-directed.
- Eclipses of the Sun by a moon are extremely rare at 7.5°N (next in the searchable window: Europa, partial, 2027-02-06); the eclipse screenshot uses `?lat=0` (debug latitude) on 2026-12-20 ~19:16Z.
- Weak spots: silhouettes show slight stair-stepping on the baked sprites; the veil in front of the Sun is still a bit soft/outlined; lightning at night is lit per puff, not in the volume; no shadow of towers on the deck.
- Perf (headless Chromium, SwiftShader software GL, 393x852 @ DPR 3, 15 s live loop; a software renderer, so only the ratios mean anything, phones will be far faster): puff day idle 0.6 fps at internal scale 0.90 (~4x the pixels), puff night + lightning 0.6 fps at 0.90; raymarch (before) day idle 0.8 fps at scale 0.45. I.e. roughly 3-4x cheaper per pixel, no history buffers (RT memory ~11 MB instead of ~16 MB), 2,083 puffs, one 5 MB atlas baked once. Texture memory estimate ~11 MB noise + 5 MB atlas + ~11 MB targets = ~27 MB (< 40 MB). Frame cap 30 fps, 15 fps once calm; the hidden-page stop and battery-saver tier (fewer puffs, 0.7 scale) are unchanged. Real-device numbers still need a phone run of tests `j` and `k` on /perf.

## Perf lab (`/perf`)
- Built in 9 commits: registry, instruments/metrics, visual detectors, plan runner (heat soak + tier A/B), results UI and the one-button run, report/JSON/share, headless CI, docs. See `docs/PERF_LAB.md`. 221 unit tests (metric math, percentiles, detectors, verdicts, run diff, plan/time math, report builder).
- Every scene has a test: Home, Drift stations 0-3 (day, night), Drift lab, Jupiter / Jezero / Gale views, Now, Globe for 9 bodies (Jupiter live + close), Station day/night, Conditions card. Existing tests (a-k) keep their ids and behaviour and still run from "Single tests" with the old battery/warmth flow.
- Found by building it: my first instrument crashed `/view/jezero` ("Invalid value used as weak map key": `addEventListener` called with no `this`); fixed and made all counting try/catch. Station does not always release its WebGL context when you leave and return (live contexts 2 -> 3 on one CI run; GC-timing dependent, so the leak check allows +1). Tap targets below 44 px and low contrast labels exist on several screens (amber, listed in `docs/perf/latest.md`).
- CI (`npm run perf:ci`) runs on SwiftShader at DPR 3, so frame times are tiny-fps and only comparable run to run; baseline in `docs/perf/baseline.json`. Weak: Wake Lock, thermal and battery cannot be exercised headless; heat soak and A/B were run only with short CI timings; heat risk is a proxy, not a temperature; a scene that never calls `probe.frameBegin` gets no frame stats (still checked for errors and layout).

## Perf lab fixes after the first real-iPhone run (build 79c936c, 440x894 @3x)
Headless numbers are SwiftShader (software GL): only before/after ratios and counts mean anything, never absolute fps. No scene was restyled.
1. **Station leak.** Before: leave and re-enter twice grew Texture 15→19, Buffer 21→25, Framebuffer 11→14 and kept 3 WebGL contexts. Cause: `StationScene` had no `dispose()` (the renderer, both history targets, noise/blue/atlas textures, 5 materials, 3 geometries, the pointer listeners and the resize listener were never released). Now one renderer, everything disposed, `forceContextLoss()` on teardown (also added to the Drift lab). Puff mode no longer allocates the two accumulation history targets it never reads. After: Station idle and night leak checks pass (CI leak suite green), and the leak suite now also covers Globe Jupiter live, Globe Mars and Moon, Home, Now, Conditions and Station night (before: Drift, Station idle, Jezero, Globe Mars only).
2. **/drift-lab black.** It was really black, not a detector bug: the lab's Sun defaults to the real Sun at Jupiter's site (about -128°, night), and the picture is black until the atmosphere precompute finishes (110 s on the software renderer; shows "computing atmosphere…"). With `?sun=30` it renders normally once ready (screen checked). The test now uses `sun=30` and waits for `window.__lab.ready` (up to 75 s, then measures anyway and flags "never ready") before the measuring window, so the blank-canvas check reads a real frame. Skipped in headless CI (`skipCi`): the software renderer blocked the page for over 100 s on that precompute, which the lab reported as a hang. Not changed: the lab's own look and default Sun.
3. **Tap targets.** `.v-grab` (was 28 high), time-scrub sliders (28), Globe `.gl-toggle`/`.gl-speed` (36), `.gl-earth`, `.gl-event`, Relief slider (16), Home `.pc-still` (30), Station `.st-more` (36) now have 44 px hit areas through invisible `::after` slop (range inputs grow their box and use negative margins). Visuals unchanged; row gaps nudged 8→9 px so neighbouring slop does not overlap. The lab's layout check now counts that slop (`hitRect`). After: no tap-target warnings in CI (latest.md: all 43 checks green, no amber).
4. **Tier ladder.** New real "Low" mode (`power=low`, selectable on Home): 24 fps cap, pixel ratio capped at 1.15, Drift starts and stays on tier 2 (fewer ray steps), Station renders at 0.75 scale with 0.75x puffs. Heat-risk estimate (fps x pixels) relative to Medium: Medium 100, Low about 0.65-0.7 of it, versus 46 vs 46 before when Low was just 30 fps at the same size. Default on an iPhone is unchanged: Medium (30 fps; Drift tier 1 at pixel ratio 1.25 adapting down; Station scale 1.0). High (60 fps) is opt-in only; nothing switches to it, so never automatic on battery. Mars views and the Jupiter still view: pixel cap 1.75→1.35 (770x1564 → ~594x1207 on that phone, 40% fewer pixels); the lab now flags a 1% low under 20 fps there (needs a real phone to confirm the 14-16 fps lows are gone).
5. **Lab.** (a) Every Globe test runs a scripted slow drag, tilt and zoom (idle was 4 fps); Live Jupiter runs at 600x. (b) On-demand scenes report "on-demand", draws and ms per draw; Home at 0 fps passes; new static Globe test `globe-mars-still`. (c) The recorder is frozen before the end-of-test readbacks; Station's calm 15 fps is tagged with `probe.idle()` and left out of frame times and the 1% low. (d) Texture budget amber above 60 MB; Globe Mars/Moon/Mercury were ~75-78 MB, now about 19-20 MB at the default distance (about 53 MB zoomed all the way in): DEM maps 4096x2048 → 2048x1024 (relief shading matches to within 1.7/255 mean at the closest zoom, small softening on crater edges only), and the 4096 colour maps are only loaded when zoomed in (L < 3.4, no mip chain), with a 2048 + mips twin from far away (same mip level the GPU picked there anyway). Jupiter close-up ~62 MB → about 51 (the two big maps went from 53 to 42 MB; measured by counting texture uploads in headless Chromium). (e) Heat soaks now run on Drift idle, Station idle and Globe Jupiter live (10 min each in "Heat", 5 min in "Everything").
6. Not fixed or not verifiable here: real-phone fps, temperature and texture memory (only the lab's estimate); whether the Mars/Jupiter-view 1% low reaches 20 fps on the iPhone; Drift idle's headless frame time moves ±35% between identical runs, so the 25% regression gate is noisy for it. Two CI false reds were fixed on the way: leak checks now wait for the texture count to settle and run without the scripted drag (which loads different map tiles each visit), and the Mars Gale grain limit went 4→6 because the deliberate ±0.6% sky grain reads higher in a 32x32 thumbnail at the lowered pixel cap (4.3-5.1).

## Station: painted look (`?look=photo`)
Instead of reworking the lit puffs, the owner supplied a painting (`art/station-photo-src.jpg`, 2576x1032) and asked for it to be made live. New look, off by default: open `/station/jupiter?look=photo` (remembered in localStorage; `?look=puffs` goes back; there is also a "Look" chip in the Readouts sheet). The puff scene, its code and the perf tests are untouched.
- `scripts/prep-station-photo.py` builds `public/station/photo.webp` (painting with the painted bolts painted out), `aux.webp` (R depth, G cloud-motion strength, B tower mask, from local texture detail and height) and `bolts.webp` (the bolts alone, shown only during a flash).
- `photoShader.js`: one full-screen pass. Sky and cloud streams slide along the painting's own streaks (two-phase flow warp, 22 s cycle); towers and deck only billow (noise warp); near layers shift against far ones with a slow sway; the view drifts slowly across the painting and a drag pans it; the painted Sun breathes; a high Sun cools the picture, night grades it down to a readable blue-grey; storm flashes light the deck from within (painting structure shows) and bring back the painted bolts when the left end is in view. Real sky data (Sun, moons, readouts, thunder sound, sleep dim, eclipse dimming) still drives the scene.
- A phone portrait window shows only about 18% of the painting's width at full height (about 2.5x upscale at DPR 3), so it feels like panning across a wide vista; it is soft, not sharp. Texture memory about 13 MB (no mips), one draw per frame, no puffs, no noise bake: far cheaper than the puff look.
- Not done: layers are masks, not real cut-outs (the painting has no hidden pixels), so parallax is kept small; the painted Sun is the painting's, not the real Sun disc; the day/golden/sunset moments look the same apart from a cool tint at high Sun. The earlier puff-look polish list (soft puffs, slabs, outlines, night histogram) was not started.
- Screens: `docs/screens/station/photo-{day,sunset,night,nightflash,nightflash-left}.jpg` (393x852 DPR 3).
- Update: the painted look is now the default Station look (it was opt-in and the owner still saw the puffs). `?look=puffs` switches back and is remembered; the Perf Lab's Station tests now measure the painted look unless that is set.
- Fix: leaving Station (Back) with Sound on crashed React and left a dark, dead screen: `JupiterScape.dispose()` called `Ambience.dispose()`, which did not exist, so the whole tree unmounted. `Ambience` now has `dispose()` (stops gusts, closes its AudioContext) and the scape never lets a sound error block leaving. Reproduced headless (sound on, then Home), fixed, and re-checked with and without the painted look. This bug was older than the painted look and also applied to any page using the Jupiter sound.
- Whole picture: the painted look now starts showing the whole painting (it fits the width; the dark space above and below is the painting's edge colour, blurred and faded). Double-tap the picture (or the Readouts "Zoom" chip) to cycle whole, middle, fill-the-height; zoomed in, drag pans and the view drifts slowly. `?zoom=0..1` sets it for screenshots. The painting's own bottom rows hold a green border, which is never shown. Screens: `docs/screens/station/photo-zoom-*.jpg`.

- Station (painted look): removed the bottom "Readouts" pill and closed-sheet peek; Readouts now opens from a list button in the top bar. Standalone iOS PWA canvas sized from `screen.height` (`--st-h`) so the picture reaches the physical bottom; the painting's green border rows are never sampled.

## Reliability + layout pass (updates, black screens, layout)
* **Updates**: `/version.json` (sha, short, built) is emitted at build (vite plugin) and served no-store. `src/lib/version.js` checks on start, visibilitychange, pageshow, focus and every 60 s; calm screens reload by themselves, scenes show an "New version ready, tap to update" pill, Home reloads on the next navigation; sessionStorage guard (max 2 auto reloads/min). Home > More shows `Build <sha>, <date>` + "Check for updates". Manifest `display` is now `standalone`. **Process rule is at the top of BRIEF.md**: after pushing, poll /version.json until the sha matches, then say "live" with the stamp.
* **Black screens** (root causes): no error boundary (any throw unmounted the tree), stale lazy chunks after a deploy, several GL contexts alive during fast switching (old build: up to 5 live contexts and uncaught TypeErrors in a 150-switch storm), Drift never disposed its AudioContext, PanoramaViewer touched a disposed renderer after a late image load. Now: `ErrorBoundary` around runner/page/music (auto-retry, then Home), `lazyRetry` (2 retries then one guarded reload), `src/lib/gl` (one live context, waits for `webglcontextlost`, 3 attempts, restore => rebuild) and App mounts the next screen only after the previous one is unmounted and its context is gone (latest target wins).
* **Tests**: `node scripts/switch-storm.mjs` (storm + stale chunk + GL failure), one-tap storm in /perf, part of `npm run perf:ci`; `node scripts/layout-audit.mjs` (4 viewports, all screens). See docs/PERF_LAB.md and docs/LAYOUT.md.
* **Layout**: another session landed the Dock/AppShell/TopBar system on main while this work was in progress; this pass kept it and added the audit (`scripts/layout-audit.mjs`, 4 viewports, overlaps / cut-off / overflow / taps) plus the fixes it found (segmented-control taps 40 -> 44 px, view sheet handle shrinking inside flex). Before/after screens in `docs/screens/layout/`.
* **Station painted look**: fills the screen by default (the other session's cover mode), now with a very slow ease back and forth across about 45% of the painting starting at the Sun (about 3 min each way, drag still looks around); double-tap toggles Fill <-> Fit. `?debug` text overlay joined to the Dock session's overlay.
* WebKit could not be installed here (download host blocked); the audit script supports `--browser=webkit` for where it can.
