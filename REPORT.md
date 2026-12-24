# Drift: what changed

This describes work on the branch `claude/dazzling-babbage-mnaf64`, version 0.21.1. It was published on December 23, 2026.

## Fixed

- **Cooler and easier on the battery.** The 3D scenes now draw far less when you are not looking closely: about a quarter as often behind an open sheet, a third less after a minute without a touch, and not at all once the sleep timer has ended. Touch the screen and it is back to full speed.
- **Faster first opening.** The first download of app code is about half the size. The 3D part comes when you open your first 3D scene.
- **Mars weather no longer hangs.** NASA's archive is sometimes very slow. The app now gives up sooner, shows the last reading it has, and does not keep asking.
- **US units in Watch.** Heights, speeds and distances there were still in kilometers.
- **Less repeated downloading.** Pictures used in the Pleiades and Stand scenes are kept for an hour instead of being fetched each visit.
- **Tidier screens.** No black strip at the bottom of Watch, no music hint on top of an open sheet, no star names running through the caption, buttons in a row on Now, and 12-hour time on Station.

## Added

No new features. Ideas are in `IDEAS.md`.

## Please try on your iPhone

1. Open Saturn ring ride and leave it for five minutes. Does the phone stay cooler than before?
2. After a minute without touching, does the motion still look smooth enough to you? This is the one change you might notice.
3. Open the sheet in any scene. The picture behind will move in small steps. Close it and it should be smooth at once.
4. Start the 15 minute sleep timer. When the screen has gone dark, tap to wake it.
5. In a scene, open Preview time and drag the slider. The picture should follow your finger.

## Second pass

A second look, on top of your Pleiades update (v0.22.0). One thing was wrong and is fixed:

- **Scenes no longer get heavier while you are not looking.** When a scene is drawn slowly, behind a sheet or after a minute without a touch, the app took the spare time as a sign of a fast phone and could make the picture sharper. That used up part of the battery saving, and it could stutter when you touched the screen again. Now it only sharpens at full speed. It still softens if the phone falls behind.

Your Pleiades scene works with the slower drawing: about 30 frames a second in use, 8 behind a sheet, 20 after a minute, none when hidden. Its photo credit is shown. No colors or pictures were changed.

## Could not be tested here

- Real iPhone heat, battery and smoothness. All numbers come from a computer without a graphics chip.
- Live Mars weather was checked after this was written, on a Vercel preview: both rovers answered within about 15 seconds.
- The new address and caching rules were checked on a Vercel preview: pages load and missing files give a real 404.

## I would consider removing

- `/style`, a page of fonts and colors made for building the app.
- `/perf`, the performance tests, if you no longer use them. They cost nothing until opened.

Nothing was removed.

## How to go back

The version before this work is `e2678200cf0bee7b43b4aa554c6f4932604a694c`.

- To undo one change: `git revert <commit>` for that commit.
- To undo everything: restore all files from the version above in a new commit: `git restore --source=e2678200cf0bee7b43b4aa554c6f4932604a694c --staged --worktree .` and then commit.

No data, keys or settings were touched.
