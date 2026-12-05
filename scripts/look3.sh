#!/bin/sh
# quick look: station $1, sun $2 -> montage of 4 yaws at $3 (out file). usage: scripts/look3.sh 1 12 out.png
D=/tmp/claude-0/-home-user-Drift/42017b69-308d-5071-beab-07acf611e367/scratchpad/m
node scripts/shoot-alive.mjs $D "y0=/drift?autostart&station=$1&sun=$2&noflash&yaw=0|wait:7000" "y90=/drift?autostart&station=$1&sun=$2&noflash&yaw=90|wait:7000" "y180=/drift?autostart&station=$1&sun=$2&noflash&yaw=180|wait:7000" "y270=/drift?autostart&station=$1&sun=$2&noflash&yaw=270|wait:7000" >/dev/null
python3 scripts/montage.py $3 $D/y0.png $D/y90.png $D/y180.png $D/y270.png
