# Perf lab (`/perf`)

Opens every screen in the running app for a moment and lists what is wrong. Nothing runs until a button is pressed.

| Button | What it does | Time |
|---|---|---|
| **Quick test** | Every screen once: tabs, each world's weather, Settings, each Globe, each Stand here world, Mars and Jupiter views, Station, Drift float | about 2-3 min |
| **Heat check** | One scene you choose for 5 minutes. You type battery % before and after (Safari cannot read it) | 5 min |
| More > **Full test** | Quick with 10 s a scene, plus the Drift lab | about 6 min or more |
| More > Switch storm | 150 fast random taps between screens | 2-3 min |

**It looks for:** crash screens, JavaScript errors, stuck loading (12 s), black or half-black pictures, a picture that does not fill the screen, slow frames (< 24 a second), freezes, slow opening, graphics memory or sound left behind after leaving, metric units in US mode, negative wind, broken values, text that is cut off, off the side or overlapping, and overlapping or cut-off controls. It runs in US units with sound on but muted, then puts your settings back.

**Report:** `PASS` or a problem count, then only the problems, worst first: BROKEN, WRONG, ROUGH. Scene problems have a small picture of the canvas (not of the text on top). **Copy report** gives under 60 lines with app version and phone. If the app reloads or crashes mid-test, the next visit to `/perf` says which screen it was on.

**New screens** are tested automatically: `src/appRoutes.js` is the list the app renders from. Give the route `test: 'page'`, `'scene'` (has a canvas), `'full'` (too slow for Quick) or `'skip'`.

## Headless

```
npm run build
npm run perf:ci                       # Quick test, about 3 min; exit 1 on BROKEN or WRONG
npm run perf:ci -- --only=station     # some screens
npm run perf:ci:full                  # Full test + switch storm
```

Software graphics: speed is not judged, only the rest. The last report is written to `docs/perf/latest.txt`.

Code: `src/lib/perf/run.js` (the test), `checks.js` (rules and report), `src/modes/perf/` (screen).
