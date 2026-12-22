import { createCareer, usualXI, benchXI, userClub, CALENDAR } from '/home/user/w-m4-can/src/engine';
import { botWeek, competent } from '/home/user/w-m4-can/src/tests/bots';
for (const seed of [13, 14, 17]) {
  const g = createCareer({ seed, tier: 3 });
  while (g.week < CALENDAR.cupWeeks[0]) botWeek(g, competent);
  const u = userClub(g);
  const us = new Set(usualXI(u).map((x) => x.player!.id));
  console.log(seed, u.squad.map((p) => `${p.pos}${us.has(p.id) ? '*' : ''}${p.injury ? 'L' : ''}`).join(' '));
  console.log(benchXI(u).map((x) => `${x.pos}${us.has(x.player!.id) ? '*' : ''}`).join(' '));
}
