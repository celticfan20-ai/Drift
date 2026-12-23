# Drift: what changed

This describes work on the branch `claude/dazzling-babbage-mnaf64`, version 0.21.1. It is not a statement that it has been published.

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

## Could not be tested here

- Real iPhone heat, battery and smoothness. All numbers come from a computer without a graphics chip.
- The live Mars weather request: this workspace is not allowed to reach that NASA site. It was tested with a stand-in server that never answers and one that answers halfway.
- How the new caching rules behave once published. They were checked against Vercel's own rule reader only.

## I would consider removing

- `/style`, a page of fonts and colors made for building the app.
- `/perf`, the performance tests, if you no longer use them. They cost nothing until opened.

Nothing was removed.

## How to go back

The version before this work is `e2678200cf0bee7b43b4aa554c6f4932604a694c`.

- To undo one change: `git revert <commit>` for that commit.
- To undo everything: restore all files from the version above in a new commit: `git restore --source=e2678200cf0bee7b43b4aa554c6f4932604a694c --staged --worktree .` and then commit.

No data, keys or settings were touched.
