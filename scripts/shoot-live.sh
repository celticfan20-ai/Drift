#!/bin/sh
# usage: scripts/shoot-live.sh <prefix>   (needs `vite preview` on :4173). Stations 0-3 x day/golden/night + 3 looks at station 1.
P=$1; specs=""
for st in 0 1 2 3; do
  specs="$specs ${P}-s$st-day=/drift?autostart&station=$st&sun=60&noflash|wait:7000"
  specs="$specs ${P}-s$st-golden=/drift?autostart&station=$st&sun=12&noflash|wait:7000"
  specs="$specs ${P}-s$st-night=/drift?autostart&station=$st&sun=-30&noflash|wait:7000"
done
for y in 0 120 240; do specs="$specs ${P}-s1-look$y=/drift?autostart&station=1&sun=12&noflash&yaw=$y|wait:7000"; done
node scripts/shoot-alive.mjs docs/screens/live-v2 $specs
