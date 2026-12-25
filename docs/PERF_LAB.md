# Test everything (`/perf`, Home > More)

One button opens every screen, every Watch place and each view inside it, looks around in each, and lists what is slow or broken. Nothing runs until a button is pressed.

| Button | What it does | Time |
|---|---|---|
| **Test everything** | Every screen and view, the Night journey playing, all Drift float stops, the Drift lab, then 80 fast switches between screens, then the Station again to see if a warm phone is slower | see the page, about 15 min |
| Shorter tests > **Quick test** | Every screen once: tabs, each world's weather, Settings, each Globe, each Stand here world, Mars and Jupiter views, Station, Drift float | about 2-3 min |
| Shorter tests > **Heat check** | One scene you choose for 5 minutes. You type battery % before and after (Safari cannot read it) | 5 min |
| Shorter tests > **Full test** | Quick with 10 s a scene, plus the Drift lab | about 6 min or more |
| Shorter tests > Switch storm | 150 fast random taps between screens | 2-3 min |

**It looks for:** crash screens, JavaScript errors, stuck loading (12 s), black or half-black pictures, a picture that does not fill the screen, slow scenes, hitches, freezes, slow opening, graphics memory or sound left behind after leaving, metric units in US mode, negative wind, broken values, text that is cut off, off the side or overlapping, and overlapping or cut-off controls. It runs in US units with sound on but muted, then puts your settings back.

**Speed** is counted from the pictures a scene really draws (`probe.rec`) while a pretend finger drags the view. Slow means under 80% of what the power setting aims for (30 a second as standard). A hitch is over 0.3 s. "Hardly redraws" marks a scene that drew too few pictures to count, so its number is the screen's own rate. "Softened" means the scene lowered its sharpness to keep up.

**If you are interrupted:** locking the phone or opening another app repeats the screen it was on. After a crash or reload the app comes back to `/perf` with a **Carry on** button that continues after the screen that failed.

**Report:** `PASS` or a problem count, then only the problems, worst first: BROKEN, WRONG, ROUGH. Scene problems have a small picture of the canvas (not of the text on top). **Copy report** gives the problems with app version and phone; Test everything adds the speed of every view, slowest first. If the app reloads or crashes mid-test, the next visit to `/perf` says which screen it was on.

**New screens** are tested automatically: `src/appRoutes.js` is the list the app renders from. Give the route `test: 'page'`, `'scene'` (has a canvas), `'full'` (too slow for Quick) or `'skip'`. `more:` lists further samples for Test everything.

## Headless

```
npm run build
npm run perf:ci                       # Quick test, about 3 min; exit 1 on BROKEN or WRONG
npm run perf:ci -- --only=station     # some screens
npm run perf:ci -- --all             # the Test everything button, about 15 min
npm run perf:ci:full                  # Full test + switch storm
```

Software graphics: speed is not judged, only the rest. The last report is written to `docs/perf/latest.txt`.

Code: `src/lib/perf/run.js` (the test), `checks.js` (rules and report), `src/modes/perf/` (screen).
