import { createCareer, userClub, advanceWeek } from '/home/user/w-audit-motor/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-motor/src/tests/bots';
const g = createCareer({ seed: 9, tier: 4 });
let n = 0; while (!g.closing && n++ < 80) { botWeek(g, BOTS.competent); if (g.week >= 44 && g.closing) break; }
const u = userClub(g);
const row = g.tables[u.tier]![u.id]!;
console.log('league played', row.p, 'closing', !!g.closing, 'week', g.week);
console.log('max apps in squad', Math.max(...u.squad.map((p) => p.apps)), 'cup elim', g.cup.eliminated[u.id], 'playoffs', JSON.stringify(g.playoffs[u.tier]?.seeds.includes(u.id)));
