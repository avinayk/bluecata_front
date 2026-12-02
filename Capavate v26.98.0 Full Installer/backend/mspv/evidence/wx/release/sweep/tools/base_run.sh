#!/bin/bash
cd /home/user/workspace/build/capavate
/tmp/rl_sweep/swap_in.sh || { /tmp/rl_sweep/swap_out.sh; exit 1; }
for b in /tmp/rl_sweep/bpart_??; do n=${b##*_}
  mspv/tools/slot.sh npx vitest run --reporter=json --outputFile=/tmp/rl_sweep/base_$n.json $(cat $b) > /tmp/rl_sweep/base_$n.log 2>&1
  echo "base batch $n exit=$?"; python3 /tmp/rl_sweep/summ.py /tmp/rl_sweep/base_$n.json /tmp/rl_sweep/base_$n.tsv
done
mspv/tools/slot.sh npx vitest run --config scripts/restyle-drop-detector/vitest.restyle.config.ts --reporter=json --outputFile=/tmp/rl_sweep/base_scr_restyle.json > /tmp/rl_sweep/base_scr_restyle.log 2>&1; python3 /tmp/rl_sweep/summ.py /tmp/rl_sweep/base_scr_restyle.json /tmp/rl_sweep/base_scr_restyle.tsv
mspv/tools/slot.sh npx vitest run --config scripts/silent-drop-guard/vitest.guard.config.ts --reporter=json --outputFile=/tmp/rl_sweep/base_scr_guard.json > /tmp/rl_sweep/base_scr_guard.log 2>&1; python3 /tmp/rl_sweep/summ.py /tmp/rl_sweep/base_scr_guard.json /tmp/rl_sweep/base_scr_guard.tsv
/tmp/rl_sweep/swap_out.sh
