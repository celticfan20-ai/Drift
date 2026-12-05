#!/bin/sh
# Point the dev branch at main's tree without force-pushing: a merge commit (parents: old dev tip + main)
# whose tree is main's. Usage: scripts/sync-dev-branch.sh <branch>
set -e
B=${1:-claude/jupiter-polish-vercel-hiqm6y}
git fetch -q origin "$B" 2>/dev/null || true
OLD=$(git rev-parse "origin/$B" 2>/dev/null || git rev-parse "$B")
NEW=$(git commit-tree "main^{tree}" -p "$OLD" -p main -m "Sync $B with main (tree of main, old branch history kept)")
git update-ref "refs/heads/$B" "$NEW"
git push -q origin main "$B"
