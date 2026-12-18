# Perf lab

`/perf` is an in-app test lab. It finds bugs and performance/heat problems on the phone it runs on and produces one report you can paste. It costs nothing when closed: the runner renders nothing and installs no timers, listeners or hooks unless a plan is running.

## Running it

| Button | What it does | Time |
|---|---|---|
| **Test everything** | Smoke (3 s a route) → Full (10 s a scene) → leak checks → 5 min heat soaks on the heaviest scene, Station idle and the live Jupiter globe → tier A/B (4 × 60 s) | ~20-25 min |
| Quick | the tests flagged `quick: true`, 8 s each | ~3 min |
| Full | every registered test, 20 s each, plus leak checks | ~12+ min |
| Heat | soaks of 5 / 10 / 15 min on a scene you choose, or by default three: Drift idle (the heaviest), Station idle and Globe Jupiter live | 10 min each |
| Tier A/B | the heaviest scene at high (60 fps, opt-in only) / medium (30, the default) / low (24 fps, lower resolution and fewer steps) / battery saver (20), 60 s each | ~5 min |
| Smoke | every distinct route, 5 s each, only errors + visual failures matter | ~4 min |

Before a run the lab asks you to **leave the phone alone, unplugged** and keeps the screen awake (Wake Lock). The pill in the corner shows step, time left and **Stop**; a stopped run still gives a report. `?autorun=everything|quick|full|heat|smoke` starts a suite without the confirmation (add `&ci=1` for the short CI timings).

Every test is a **fresh page load** of its route (clean GPU and memory), a warm-up (3 s; 1-2 s in smoke) and then a fixed measuring window. State lives in `localStorage`: `drift.lab.plan` (the run in progress / last finished) and `drift.lab.runs` (last 10 runs, with commit, device and per-test numbers, used for the "Jupiter float: 31 -> 24 fps, worse" diff).

## Reading the report

The report starts with a one-line count (red/amber/ok), build commit, iOS, Safari vs installed app, GPU and battery. Then:

1. **Failures and warnings**, worst first, each with the reason in plain words.
2. **Heat soak**: fps in minute 1 vs the last minute and the % drop (over 20% is flagged THROTTLING), an fps-per-5-s sparkline, tier changes, GPU ms if the timer extension exists.
3. **Tier A/B**: fps, 1% low and a *heat risk estimate* per tier. The estimate is draws per second × canvas pixels, relative to the hottest tier. It is a proxy for sustained GPU work, not a temperature.
4. **Changes since the last run** of the same suite (>10% fps change).
5. **All checks**: `fps avg / 1% low / 0.1% low / p50 / p95 / p99 ms / long frames >50 ms / hitches >100 ms`, draws per second, a sparkline of worst frame time, and render info (pixel ratio, canvas size, tier).
6. **Details for failures**: visual check lines, JS errors with counts, shader errors, failed/slow requests, WebGL object counts and texture estimate.

Traffic lights (budget per test, default 24 fps avg and 1% low ≥ 15; stills use `budget: { fps: 0, low1: 0 }` and are judged on errors and visuals):

* **red**: any JS error or unhandled rejection, any visual FAIL, WebGL context lost, shader compile/link error, avg fps under 60% of budget.
* **amber**: avg or 1% low under budget, more than 2 hitches, console warnings, failed or slow (>1.5 s) requests, page reloaded mid-test.
* **green**: none of the above.

### Visual checks (after every test)

Blank canvas (32×32 readback: near-uniform or black), canvas not covering the viewport (black bars), grain/flicker (consecutive-frame difference on still scenes, number reported), text legibility (WCAG AA against sampled background), layout (horizontal overflow, tap targets under 44 px, UI under the notch / home bar), NaN / undefined / Infinity / empty readouts, and the leak check (leave and re-enter twice; textures, buffers, programs, framebuffers, listeners, live WebGL contexts and estimated texture MB must not grow).

A WebGL canvas can only be read right after it renders. Still scenes (which draw only on change) are nudged with a `resize` event so they draw a few frames while the lab reads them; a scene that does not redraw gets "skipped", never a false fail.

## Adding a test

One call, anywhere that is bundled. Files in `src/lib/perf/tests/*.js` are loaded automatically (`import.meta.glob`):

```js
import { registerPerfTest } from '../registry.js'

registerPerfTest({
  id: 'my-scene',            // unique, used in URLs and results
  name: 'My scene',          // shown in the report
  route: '/my-scene',        // page that is loaded (a real navigation)
  params: 'foo=1&bar',       // optional query string; ?perftest=<id> is added for you
  sec: 20,                   // default measuring window (suites override it)
  group: 'misc',             // home | drift | view | globe | station | now ...
  quick: true,               // include in the Quick suite
  heavy: 3,                  // 0-5; the highest non-panning one is used for heat soak and A/B
  leak: true,                // run the leave-and-return leak check in Full
  pan: false,                // slow simulated drag during the test
  night: false,              // use a moment when the Sun is far below Jezero's horizon (?at=)
  budget: { fps: 24, low1: 15 }, // { fps: 0, low1: 0 } for scenes that draw only on change
  what: 'One line for the screen.',
  setup(ctx) { ctx.click('button[aria-label="Open details"]') }, // ~1.5 s into measuring (open a sheet, etc.)
  run(ctx) {},               // every 250 ms while measuring (ctx.elapsed, ctx.rec)
  teardown() {},             // before the page is left
})
```

Scenes feed the recorder through `probe` (`src/lib/perf/probe.js`): `startLoop(..., { gl })` records frames, `probe.tier(info)` logs adaptive tier changes, `probe.info({ pixelRatio, canvas, tier })` fills the render line. All are one null check when no run is active.

## Headless CI

```
npm run build
npm run perf:ci            # Smoke + Quick + Leak check, 393×852 @3x, Chromium + SwiftShader
npm run perf:ci -- --update-baseline
```

Writes `docs/perf/latest.json` and `docs/perf/latest.md`. Exit code is non-zero on any console/JS error, blank canvas, black bar, NaN readout, texture leak or shader error, or a mean frame-time regression over 25% against `docs/perf/baseline.json`. SwiftShader is software rendering: **timings are only comparable between CI runs, never with a phone.** Update the baseline (and commit it) after an intentional change.

## What it cannot measure on iPhone

Battery level/charging and thermal state (Safari has no Battery or thermal API, so the report says "not available"), GPU milliseconds (`EXT_disjoint_timer_query` is normally absent in Safari), JS heap (`performance.memory` is Chrome-only; WebGL texture memory is an estimate from the calls the app makes), real WebGL memory use, and Low Power Mode (guessed from the rAF rate). Heat is therefore judged from sustained fps loss and the relative heat-risk estimate; for real temperature use the "how warm is the phone" readings in the legacy single-test section.


## Measuring rules (added after the first real-iPhone run)
* **Measure first, check after.** The frame numbers cover the measuring window only. At the end the recorder is frozen, then the 32x32 readbacks for the visual checks are taken, so the lab's own readbacks never count as slow frames.
* **Intentional idle is not slow.** A scene that throttles itself on purpose calls `probe.idle(true)` (Station does after 8 s of calm: 15 fps). Idle frames are left out of frame times and the 1% low, and reported as `idleFrames`.
* **On-demand scenes** (budget `fps: 0` and under 5 draws a second: static Globe, Home, Conditions, Now) report `on-demand` with the number of draws and the cost per draw (`ms/draw` average and 95th percentile) instead of fps. 0 fps is a pass. Scenes with a continuous loop but a zero fps budget (Jupiter still view, Mars views) still get a 1% low check of 20 fps.
* **Globe tests are scripted.** Every Globe test (`script: 'globe'`) runs a slow automatic drag, tilt and zoom in and out (`probe.autoPan`, `probe.autoZoom`), so it measures the moving globe a finger would see, not the idle 4 Hz redraw. Live Jupiter runs at 600x. A static Globe Mars test (`globe-mars-still`) measures cost per draw.
* **Texture memory budget**: amber above 60 MB estimated (`TEX_BUDGET_MB` in `plan.js`).
* **Ready gate**: a test with `readyWhen` (the Drift lab, whose atmosphere precompute takes a while) is not measured until the scene says it is ready (up to 75 s; then it is measured anyway and flagged "never ready"). The Drift lab uses `?sun=30` so the picture is not a night-time black. It is skipped in headless CI (`skipCi`), where the software renderer blocks the page for minutes.
* **Leak checks** now cover Drift idle, Globe Jupiter live, Globe Mars and Moon, Station day and night, Home, Now, Mars Jezero and the Conditions card.


## Switch storm, recovery tests, layout audit (added with the black-screen fix)
* **Switch storm** (`src/lib/perf/storm.js`): 150 random navigations between every route (Home, Drift, Station, 9 Globes, View Jezero/Gale/Jupiter, Now, Lab, Perf) at random 60-600 ms gaps, with back/forward and double taps. Afterwards it asserts: the page for the final route is showing, no error screen / loading screen, a drawn canvas, **no logged error, no uncaught error, no unhandled rejection**, **live WebGL contexts <= 1 (also sampled during the run)**, texture and geometry counts back to the baseline of the same screen visited calmly. One tap in /perf ("Switch storm") on the phone; headless: `node scripts/switch-storm.mjs [--n=150] [--skip=drift] [--seed=N]` (also runs at the end of `npm run perf:ci`, without the heavy Drift scenes that software GL cannot run).
* **Recovery tests** (same script): a lazy chunk that 404s (stale shell after a deploy) must be retried, then the page reloaded once and still show a screen; a WebGL context that fails to create must retry and recover, and when it keeps failing must show the calm error screen whose Retry works.
* **Errors**: the last 20 are kept in memory (`src/lib/errors.js`) and listed under "Recent errors" in /perf.
* **Layout audit**: see docs/LAYOUT.md.
* **Version**: every report starts with `build <sha> (<time>)`; Home > More shows `Build <sha>, <date>` with a "Check for updates" button.
