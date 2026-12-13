import { advanceWeek, createCareer, userClub, clubDebtCap, weeklyWages } from '/home/user/w-audit-motor/src/engine';
const g = createCareer({ seed: 11, tier: 4 });
const u = userClub(g);
const ids = Object.keys(g.clubs).filter((id) => id !== u.id);
const early = g.clubs[ids[0]!]!, late = g.clubs[ids[ids.length - 1]!]!;
const p1 = early.squad.find((p) => p.pos === 'MED')!; early.squad.splice(early.squad.indexOf(p1), 1);
const p2 = late.squad.find((p) => p.pos === 'MED')!; late.squad.splice(late.squad.indexOf(p2), 1);
console.log('p1 wage', p1.wage, 'p2 wage', p2.wage, 'user wages/wk', Math.round(weeklyWages(u)), 'early tier', early.tier, 'late tier', late.tier, 'user', u.id);
for (const [p, o] of [[p1, early], [p2, late]] as const) { p.loanFrom = o.id; p.loanShare = 0.5; u.squad.push(p); }
console.log('user wages/wk', Math.round(weeklyWages(u)));
const rows: string[] = [];
for (let i = 0; i < 25; i++) { advanceWeek(g, { auto: false }); rows.push(`w${g.week}:${Math.round(u.balance/1000)}k adm${u.adminWeeksLeft}`); if (g.gameOver) break; }
console.log(rows.join(' '));
