import { readFileSync, writeFileSync } from 'fs';
const out = '/tmp/claude-0/s/262312946873/scratchpad/b4-ui/';
const g = JSON.parse(readFileSync(out + 'post_away.json', 'utf8'));
const m = g.lastReport.matches.find((m: any) => m.home === g.userId);
m.attendance = 4809; m.capacity = 4809; m.demand = 6049;
writeFileSync(out + 'post_big.json', JSON.stringify(g));
