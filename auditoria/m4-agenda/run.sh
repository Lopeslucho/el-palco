#!/bin/bash
# run.sh outdir seed0 nseeds
D=/tmp/claude-0/s/835246667706/scratchpad/m4-age
mkdir -p $D/$1
cd /home/user/w-m4-age
for mode in best none random; do
  for tier in 6 4 2; do
    echo "node_modules/.bin/jiti $D/ag.ts $tier $2 $3 $mode > $D/$1/${mode}_${tier}_$2.jsonl"
  done
done | timeout 110 xargs -P 4 -I{} bash -c '{}'
