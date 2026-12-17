# Perf CI · 2026-12-17T03:55 UTC

_SwiftShader (software) timings: only relative changes between CI runs mean anything, not absolute fps._

14 checks · 0 new hard failure(s) · 0 known · 0 regression(s) · 3 min

## Red / amber
- **amber** Jupiter still view (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.v-grab>Open details tap target 393x28 (< 44)
- **amber** Mars sky at night (quick): Text legibility (WCAG AA): 6 of 9 text items below AA; worst: "Earth" 4.2:1 (11px), "Venus" 4.2:1 (11px), "Jupiter" 4.2:1 (11px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **amber** Globe Jupiter live (quick): Layout (overflow, 44 px taps, notch/home bar): 7 issue(s): <button.gl-toggle>Live tap target 63x36 (< 44); <button.gl-speed>1× tap target 37x36 (< 44); <button.gl-speed>60× tap target 47x36 (< 44); <button.gl-speed>600× tap target 55x36 (< 44)
- **amber** Station idle (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.v-grab>Open details tap target 393x28 (< 44)
- **amber** Home screen idle (quick): Text legibility (WCAG AA): 1 of 14 text items below AA; worst: "Mars" 3.9:1 (12px); Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.pc-still>Still view tap target 94x30 (< 44)
- **amber** Right now (quick): Text legibility (WCAG AA): 3 of 17 text items below AA; worst: "Mars" 3.9:1 (12px), "See it on the Globe" 3.9:1 (14px), "Why this number" 3.9:1 (14px)
- **amber** Globe Mars (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <input>Relief exaggeratio tap target 96x16 (< 44)
- **amber** Conditions card (Mars) (quick): Text legibility (WCAG AA): 2 of 36 text items below AA; worst: "Conditions" 3.9:1 (20px), "TYPICAL" 4.4:1 (10px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Close details tap target 393x4 (< 44); <input>Scrub time within  tap target 353x28 (< 44)

## All
| check | suite | mean ms | p50 ms | avg fps | verdict |
|---|---|---|---|---|---|
| Drift idle | quick | 377.5 | 266.7 | 2.6 | green |
| Jupiter still view | quick | 97.6 | 100.0 | 10.2 | amber |
| Mars sky at night | quick | 303.8 | 300.0 | 3.3 | amber |
| Globe Jupiter live | quick | 580.7 | 533.3 | 1.7 | amber |
| Station idle | quick | 912.9 | 900.0 | 1.1 | amber |
| Home screen idle | quick | – | – | 0.0 | amber |
| Right now | quick | – | – | 0.0 | amber |
| Globe Mars | quick | 258.3 | 250.1 | 3.9 | amber |
| Globe Venus | quick | 258.3 | 250.0 | 3.9 | green |
| Conditions card (Mars) | quick | 349.2 | 316.7 | 2.9 | amber |
| Drift idle (leak check) | leak | 375.9 | 483.4 | 2.7 | green |
| Station idle (leak check) | leak | 866.6 | 866.6 | 1.2 | green |
| Mars Jezero day (leak check) | leak | 290.0 | 283.3 | 3.4 | green |
| Globe Mars (leak check) | leak | 291.6 | 266.7 | 3.4 | green |
