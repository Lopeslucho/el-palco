D=/tmp/claude-0/s/835246667706/scratchpad/m4-age
rm -rf $D/$1; mkdir -p $D/$1; cd /home/user/w-m4-age
for tier in 1 2 3 4 5 6; do for s0 in 1 6; do echo "node_modules/.bin/jiti $D/camp.ts $tier $s0 5 5 > $D/$1/${tier}_${s0}.jsonl"; done; done | timeout 100 xargs -P 4 -I{} bash -c '{}'
python3 $D/camp.py $D/$1
