# First heat fixes: before / after (headless)

Measured with `scripts/perf-cpu.mjs` (Playwright + SwiftShader software GL, 60x130 px viewport so frames stay cheap, 25 s window after a 12 s warm-up, same machine and instrumentation for both builds; "before" = `292192b`).
Software GL is CPU-bound, so CPU % of one core is a stand-in for GPU+CPU work, and **draws/s** (WebGL draw calls counted from outside the app) shows how many passes were submitted. This is not a phone measurement: the phone test (`/perf`) is for that.

| Scenario | Before CPU | After CPU (30 fps default) | Saved | Draws/s before → after |
|---|---|---|---|---|
| Drift idle (station 1) | 106.5 % | 40.9 % | -62 % | 166 → 80 |
| Drift looking around (dragging) | 105.7 % | 69.0 % | -35 % | 168 → 100 |
| Drift deep + lightning (station 3) | 63.0 % | 27.7 % | -56 % | 180 → 81 |
| Jupiter still view | 17.7 % | 4.1 % | -77 % | 60 → 0 (draws only when something changes) |
| Mars sky at night | 32.5 % | 18.8 % | -42 % | 300 → 150 |
| Home idle | 0.2 % | 0.2 % | none (nothing runs) | 0 → 0 |
| Drift idle, page hidden | 104.9 % | 0.4 % | -99.6 % | 166 → 0 |

Other power modes (Drift, same method):

| Scenario | Smooth 60 | 30 fps (default) | Battery saver (20 fps) |
|---|---|---|---|
| Drift idle | 71.6 % | 40.9 % | 24.7 % |
| Drift deep + lightning | 48.4 % | 27.7 % | 16.4 % |

("Smooth 60" is already cheaper than before because idle cloud reuse applies there too.)

## Which fix saved what
- **Page hidden / screen locked**: the frame loop stops and audio contexts suspend: 105 % to 0.4 %. (Real browsers already pause rAF in the background; this also stops audio, the lightning timers and the overlay loops.)
- **30 fps cap** (`startLoop`): roughly halves draws/s everywhere (Mars sky 300 to 150).
- **Idle cloud reuse** (Drift): while nothing is touched and no flash is on, the cloud pass runs every 2nd (after 15 s every 3rd) frame. On top of the cap this is most of Drift idle's 62 %.
- **Jupiter still view only draws when something changes**: 60 to 0 draws/s at rest.
- **Resolution caps**: Drift stays at 1.5x, the views drop from 2x to 1.75x (1.1x in saver). Not visible in these small-viewport numbers; it scales fragment work by about 0.77x on a 3x phone for the Mars sky.
- **Battery saver**: 20 fps, tier floor 2 (smaller cloud buffer, 24/3 steps), pixel ratio 1.1: a further 40 % off the 30 fps numbers.
- **Sleep timer**: Mars/Jupiter views drop to 15 fps once the sleep fade is past half (the picture is nearly still).
- **One scene alive**: verified end to end (`canvases: 1` while a scene runs, `0` after leaving); scenes now release their GL context with `forceContextLoss()`.
