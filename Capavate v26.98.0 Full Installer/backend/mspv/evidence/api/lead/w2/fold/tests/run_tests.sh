#!/usr/bin/env bash
cd /home/user/workspace/build/capavate
OUT=/tmp/api/w2fold/tests; mkdir -p $OUT; : > $OUT/SUMMARY.txt
while read f; do
  n=$(basename "$f")
  mspv/tools/slot.sh env NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --pool=threads --poolOptions.threads.singleThread=true "$f" > "$OUT/$n.log" 2>&1
  echo "$f $(grep -E '^\s+Tests ' "$OUT/$n.log" | sed 's/^ *//')" >> $OUT/SUMMARY.txt
done < /tmp/api/w2fold_tests.txt
echo DONE >> $OUT/SUMMARY.txt
