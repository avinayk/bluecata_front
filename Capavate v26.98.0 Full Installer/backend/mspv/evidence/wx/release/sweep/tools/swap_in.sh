#!/bin/bash
# put the changed product files back to 5a2f0367 content; move added files aside
cd /home/user/workspace/build/capavate
: > /tmp/rl_sweep/swap_head_sums.txt
while read p; do echo "$(git show HEAD:$p | sha256sum | cut -d' ' -f1)  $p"; done < /tmp/rl_sweep/swap_M.txt > /tmp/rl_sweep/swap_head_sums.txt
git checkout 5a2f0367 -- $(cat /tmp/rl_sweep/swap_M.txt) || exit 1
bad=0
while read p; do a=$(sha256sum "$p" | cut -d' ' -f1); b=$(git show 5a2f0367:$p | sha256sum | cut -d' ' -f1); [ "$a" = "$b" ] || { echo "MISMATCH $p"; bad=1; }; done < /tmp/rl_sweep/swap_M.txt
mkdir -p /tmp/rl_sweep/A_aside
while read p; do mkdir -p /tmp/rl_sweep/A_aside/$(dirname $p); mv "$p" /tmp/rl_sweep/A_aside/$p; done < /tmp/rl_sweep/swap_A.txt
echo "swapped in: M $(wc -l < /tmp/rl_sweep/swap_M.txt) files checked against base, bad=$bad; A $(wc -l < /tmp/rl_sweep/swap_A.txt) files moved aside"
