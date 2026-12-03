# Drift — master brief

## What this is
A night-time escape app. You pick a world, and you are *there*: floating in
Jupiter's clouds, in Venus's golden haze, over Titan's lakes. It should be calm
first and curious second. It is not a sky map (that's Sky Guide); it is a place
to go.

Two moods live in one app:
- **Drift:** the default. Slow motion, ambient sound, controls that fade away
  after 5 seconds. You look around by dragging or tilting the phone.
- **Curious:** the "i" button. A live readout (altitude, pressure, temperature,
  wind, gravity, when the sun sets) plus pulsing hotspots you can tap to learn
  what you're looking at. It never interrupts the mood unless you ask.

**The app never fades out or puts itself to sleep.** It stays as long as you do.

## Tech
- React + Vite, Three.js. Web app saved to the home screen (manifest + Apple meta).
- **The look is a fullscreen "2.5D" shader** (`src/scene/jupiterShader.js`): the
  view ray hits a stack of horizontal cloud layers, each shaded with noise,
  lit by a moving sun and by lightning, and fogged by distance. Each layer
  drifts at its own speed, which gives the parallax depth. This is deliberate:
  full volumetric raymarching would look better on a desktop GPU but choke
  phones. Phones are the target.
- **Adaptive quality:** pixel ratio drops automatically if frames are slow.
- **Sound is generated** with Web Audio (`src/audio/ambience.js`): a drone, wind,
  and thunder timed to each lightning burst. It gets darker the deeper you go.
- All science text and numbers live in `src/data/jupiter.js`. **Every fact must
  be checkable.** If unsure, soften the wording ("thought to be", "likely")
  rather than invent.

## Debug URLs
- `?autostart` skips the intro.
- `?station=0..3` sets the starting depth.
- `?sun=<deg>`: 10 = late afternoon (default), 1 = sunset, -30 = night.
- `?learn` opens with curious mode on.

## Phases
Each phase is independently testable. Commit, merge to `main` and push when
checks pass; don't stop and wait for review. Keep `PROGRESS.md` updated.

### Phase 1 — Jupiter drift (DONE, first pass)
Four depth stations (+50, +7, −10, −35 km), banded ammonia deck, wisps, haze,
ammonium hydrosulfide and water layers, the Great Red Spot past the southern
horizon, lightning bursts, a sun that sets in real Jupiter time (~16 min after
opening), stars at night, drag/tilt look, generated sound, curious readout and
hotspots, station captions.

### Phase 2 — Make Jupiter stunning (NEXT)
This is the most important phase. Do 3–4 rounds of: screenshot every station
at day, sunset and night (`?autostart&station=N&sun=D`), compare with real
Juno/JunoCam imagery, fix, and repeat.
1. **Daytime is too pale and washed out** at `station=0&sun=10`. The sky should
   read deep blue overhead, fading to warm haze at the horizon. The deck needs
   much more contrast: crisp cream zones against rust belts, plus visible
   festoons and swirls along band edges.
2. **The deck has no visible banding at +50 km.** The bands should read as
   stripes running toward the horizon. Tune `lat` frequency/warp in layer 3.
3. **At `station=1` (ammonia) the scene is flat beige.** Add puffy, lit cloud
   tops right below you and wisps passing close overhead. This should be the
   prettiest station.
4. **`station=3` (water) is almost black between flashes.** Add a dim brown
   glow, towering darker cloud shapes, and more frequent lightning here.
5. Fake planet curvature: drop far layers by t²/2R so the horizon bends a little.
6. Soft god-rays/glow when the sun is near the horizon.
7. Sound polish: a richer drone, wind gusts tied to depth, and thunder that
   feels far away.

### Phase 3 — Real NASA sound + the dive
- Layer in real NASA sonifications (e.g. Juno's Jupiter radio emissions) as
  optional audio files in `/public/audio`. Credit them on an About screen.
- "Dive deeper": a slow guided descent through all four stations with short
  narrated captions.

### Phase 4 — More worlds
World picker on the intro screen. Each world is its own data file + shader
preset, all built on the same layer engine:
- **Venus:** ~55 km up, where temperature and pressure are near Earth's.
  Endless golden haze. The sun rises in the west (Venus spins backwards).
- **Saturn:** hovering above the rings as their shadows slowly move.
- **Titan:** orange haze, slow methane rain, dark lakes below.
- **Mars at dusk:** the blue sunset.

### Phase 5 — Daily postcard
A "postcard from…" card each day (like Nordhem's daily check-in) with one
place and one fact.
