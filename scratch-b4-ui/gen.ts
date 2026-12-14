import { createCareer, advanceWeek, userClub, skipToMatchday1 } from '/home/user/w-b4-ui/src/engine';
import { writeFileSync } from 'fs';
const out = '/tmp/claude-0/s/262312946873/scratchpad/b4-ui/';
const g = createCareer({ seed: 20260 });
skipToMatchday1(g);
let guard = 0;
function userHomeNow(): boolean {
  const u = userClub(g);
  const round = g.week - 5;
  const f = g.fixtures[u.tier][round];
  return !!f && f.some(([h]) => h === g.userId);
}
console.log('start week', g.week, g.phase);
while (!userHomeNow() && guard++ < 10) advanceWeek(g, { auto: true });
console.log('week', g.week, 'home', userHomeNow(), 'cap', userClub(g).stadium.capacity, 'fan', userClub(g).fanbase);
writeFileSync(out + 'base.json', JSON.stringify(g));
