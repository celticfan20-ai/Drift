# Perf CI · 2026-12-17T04:13 UTC

_SwiftShader (software) timings: only relative changes between CI runs mean anything, not absolute fps._

38 checks · 0 new hard failure(s) · 1 known · 0 regression(s) · 7 min

## Known failures (recorded in baseline.json, not failing the run)
- Station idle (leak check): Leak check (leave and re-enter twice): grew on the second return: Texture 15→19, Framebuffer 11→14

## Red / amber
- **amber** Jupiter still view (smoke): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.v-grab>Open details tap target 393x28 (< 44)
- **amber** Mars sky at night (smoke): Text legibility (WCAG AA): 6 of 9 text items below AA; worst: "Earth" 4.2:1 (11px), "Venus" 4.2:1 (11px), "Jupiter" 4.2:1 (11px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **amber** Globe Jupiter live (smoke): Layout (overflow, 44 px taps, notch/home bar): 7 issue(s): <button.gl-toggle>Live tap target 63x36 (< 44); <button.gl-speed>1× tap target 37x36 (< 44); <button.gl-speed>60× tap target 47x36 (< 44); <button.gl-speed>600× tap target 55x36 (< 44)
- **amber** Globe Jupiter close (smoke): Layout (overflow, 44 px taps, notch/home bar): 7 issue(s): <button.gl-toggle>Live tap target 63x36 (< 44); <button.gl-speed>1× tap target 37x36 (< 44); <button.gl-speed>60× tap target 47x36 (< 44); <button.gl-speed>600× tap target 55x36 (< 44)
- **amber** Station idle (smoke): Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <button.st-more>Open the readouts tap target 86x36 (< 44)
- **amber** Station night with lightning (smoke): Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <button.st-more>Open the readouts tap target 86x36 (< 44)
- **amber** Home screen idle (smoke): Text legibility (WCAG AA): 1 of 14 text items below AA; worst: "Mars" 3.9:1 (12px); Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.pc-still>Still view tap target 94x30 (< 44)
- **amber** Mars Jezero day (smoke): Text legibility (WCAG AA): 6 of 9 text items below AA; worst: "Earth" 4.2:1 (11px), "Venus" 4.2:1 (11px), "Jupiter" 4.2:1 (11px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **amber** Mars Gale (smoke): Text legibility (WCAG AA): 6 of 9 text items below AA; worst: "Earth" 4.2:1 (11px), "Venus" 4.2:1 (11px), "Jupiter" 4.2:1 (11px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **amber** Right now (smoke): Text legibility (WCAG AA): 3 of 17 text items below AA; worst: "Mars" 3.9:1 (12px), "See it on the Globe" 3.9:1 (14px), "Why this number" 3.9:1 (14px)
- **amber** Globe Mars (smoke): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <input>Relief exaggeratio tap target 96x16 (< 44)
- **amber** Globe Moon (smoke): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <input>Relief exaggeratio tap target 96x16 (< 44)
- **amber** Globe Mercury (smoke): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <input>Relief exaggeratio tap target 96x16 (< 44)
- **amber** Jupiter still view (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.v-grab>Open details tap target 393x28 (< 44)
- **amber** Mars sky at night (quick): Text legibility (WCAG AA): 6 of 9 text items below AA; worst: "Earth" 4.2:1 (11px), "Venus" 4.2:1 (11px), "Jupiter" 4.2:1 (11px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Open details tap target 393x28 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **amber** Globe Jupiter live (quick): Layout (overflow, 44 px taps, notch/home bar): 7 issue(s): <button.gl-toggle>Live tap target 63x36 (< 44); <button.gl-speed>1× tap target 37x36 (< 44); <button.gl-speed>60× tap target 47x36 (< 44); <button.gl-speed>600× tap target 55x36 (< 44)
- **amber** Station idle (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.v-grab>Open details tap target 393x28 (< 44)
- **amber** Home screen idle (quick): Text legibility (WCAG AA): 1 of 14 text items below AA; worst: "Mars" 3.9:1 (12px); Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <button.pc-still>Still view tap target 94x30 (< 44)
- **amber** Right now (quick): Text legibility (WCAG AA): 3 of 17 text items below AA; worst: "Mars" 3.9:1 (12px), "See it on the Globe" 3.9:1 (14px), "Why this number" 3.9:1 (14px)
- **amber** Globe Mars (quick): Layout (overflow, 44 px taps, notch/home bar): 1 issue(s): <input>Relief exaggeratio tap target 96x16 (< 44)
- **amber** Conditions card (Mars) (quick): Text legibility (WCAG AA): 2 of 36 text items below AA; worst: "Conditions" 3.9:1 (20px), "TYPICAL" 4.4:1 (10px); Layout (overflow, 44 px taps, notch/home bar): 2 issue(s): <button.v-grab>Close details tap target 393x4 (< 44); <input>Scrub time within  tap target 353x28 (< 44)
- **red** Station idle (leak check) (leak): Leak check (leave and re-enter twice): grew on the second return: Texture 15→19, Framebuffer 11→14

## All
| check | suite | mean ms | p50 ms | avg fps | verdict |
|---|---|---|---|---|---|
| Drift idle | smoke | 375.0 | 233.4 | 2.7 | green |
| Drift deep, lightning | smoke | 321.4 | 350.0 | 3.1 | green |
| Jupiter still view | smoke | 96.5 | 83.4 | 10.4 | amber |
| Mars sky at night | smoke | 264.3 | 266.7 | 3.8 | amber |
| Globe Jupiter live | smoke | 527.8 | 516.7 | 1.9 | amber |
| Globe Jupiter close | smoke | – | – | 0.0 | amber |
| Station idle | smoke | – | – | 0.0 | amber |
| Station night with lightning | smoke | – | – | 0.0 | amber |
| Home screen idle | smoke | – | – | 0.0 | amber |
| Drift station 0 | smoke | 466.7 | 233.4 | 2.1 | green |
| Drift station 2 | smoke | 316.7 | 316.7 | 3.2 | green |
| Drift deep, night | smoke | 311.9 | 350.0 | 3.2 | green |
| Drift lab | smoke | – | – | 0.0 | green |
| Mars Jezero day | smoke | 261.9 | 266.6 | 3.8 | amber |
| Mars Gale | smoke | 259.5 | 266.6 | 3.9 | amber |
| Right now | smoke | – | – | 0.0 | amber |
| Globe Mars | smoke | 250.0 | 250.0 | 4.0 | amber |
| Globe Moon | smoke | 258.3 | 250.0 | 3.9 | amber |
| Globe Venus | smoke | 258.3 | 250.0 | 3.9 | green |
| Globe Mercury | smoke | 250.0 | 250.0 | 4.0 | amber |
| Globe Saturn | smoke | 250.0 | 250.0 | 4.0 | green |
| Globe Io | smoke | 250.0 | 250.0 | 4.0 | green |
| Globe Europa | smoke | 250.0 | 250.0 | 4.0 | green |
| Globe Titan | smoke | 250.0 | 250.0 | 4.0 | green |
| Drift idle | quick | 376.2 | 500.0 | 2.7 | green |
| Jupiter still view | quick | 89.6 | 83.4 | 11.2 | amber |
| Mars sky at night | quick | 288.1 | 266.7 | 3.5 | amber |
| Globe Jupiter live | quick | 547.8 | 549.9 | 1.8 | amber |
| Station idle | quick | – | – | 0.0 | amber |
| Home screen idle | quick | – | – | 0.0 | amber |
| Right now | quick | – | – | 0.0 | amber |
| Globe Mars | quick | 258.3 | 250.0 | 3.9 | amber |
| Globe Venus | quick | 250.0 | 233.3 | 4.0 | green |
| Conditions card (Mars) | quick | 328.5 | 316.7 | 3.0 | amber |
| Drift idle (leak check) | leak | 385.2 | 499.9 | 2.6 | green |
| Station idle (leak check) | leak | – | – | 0.0 | red |
| Mars Jezero day (leak check) | leak | 293.3 | 283.3 | 3.4 | green |
| Globe Mars (leak check) | leak | 250.0 | 250.0 | 4.0 | green |
