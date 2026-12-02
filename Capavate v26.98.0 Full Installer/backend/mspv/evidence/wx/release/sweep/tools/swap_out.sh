#!/bin/bash
cd /home/user/workspace/build/capavate
git checkout HEAD -- $(cat /tmp/rl_sweep/swap_M.txt) $(cat /tmp/rl_sweep/swap_A.txt) || exit 1
bad=0
while read p; do a=$(sha256sum "$p" | cut -d' ' -f1); b=$(git show HEAD:$p | sha256sum | cut -d' ' -f1); [ "$a" = "$b" ] || { echo "MISMATCH $p"; bad=1; }; done < <(cat /tmp/rl_sweep/swap_M.txt /tmp/rl_sweep/swap_A.txt)
echo "swapped out: all $(cat /tmp/rl_sweep/swap_M.txt /tmp/rl_sweep/swap_A.txt | wc -l) paths checked against HEAD, bad=$bad"
git status --short | grep -v "dist\|server/public\|mspv/evidence/wx/live" || echo "tree clean apart from build output"
