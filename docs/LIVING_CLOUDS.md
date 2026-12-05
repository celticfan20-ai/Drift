# Living clouds (branch `living-clouds`)

All changes are in `src/modes/drift/scene/shaderCommon.js` (`weather()` and `upperDensity()`), so the cloud pass and the deck-shadow map stay consistent.

- **Wind shear:** wind grows with height above the cloud base (`sh`), and towers lean downwind (`3.2 * sh * sh` km at the top).
- **Morphing weather map:** the cumulus and tower noise slide through a third noise dimension (`uTime * 0.004` and `0.006`), so cover grows and fades over minutes.
- **Breathing towers:** tower height pulses by about 14 % with a phase taken from the local noise value, so neighbouring towers rise and sink out of step (period about 2 min).
- **Churning detail:** the cauliflower noise rises faster (`0.028`, was `0.01`) and the fine octave now moves too.
- **Shear scallops:** a travelling sine along the wind roughens cloud edges, in the spirit of the Kelvin-Helmholtz waves Juno sees at band boundaries.

Tuning knobs: `CWIND`, the `0.6` shear speed factor, the `3.2` lean, the `0.14` breathing depth, and the `0.32` scallop amplitude.

Not tested on a GPU or phone. Check `/drift?perf` on a real device before merging. If the temporal history ghosts, lower the morph rates first.
