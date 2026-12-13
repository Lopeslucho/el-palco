import { advanceWeek, advanceClosing, createCareer, userClub } from '/home/user/w-audit-motor/src/engine';
const g = createCareer({ seed: 11, tier: 4 });
const u = userClub(g);
const ids = Object.keys(g.clubs).filter((id) => id !== u.id);
const early = g.clubs[ids[0]!]!, late = g.clubs[ids[ids.length - 1]!]!;
const p1 = early.squad.find((p) => p.pos === 'MED')!; early.squad.splice(early.squad.indexOf(p1), 1);
const p2 = late.squad.find((p) => p.pos === 'MED')!; late.squad.splice(late.squad.indexOf(p2), 1);
for (const [p, o] of [[p1, early], [p2, late]] as const) { p.loanFrom = o.id; p.loanShare = 0.5; u.squad.push(p); }
const where = (p: any) => Object.values(g.clubs).filter((c) => c.squad.includes(p)).map((c) => c.id).join(',') || 'nowhere';
let n = 0; while (!g.closing && n++ < 60) advanceWeek(g, { auto: false });
console.log("week", g.week, "closing", !!g.closing, "gameOver", JSON.stringify(g.gameOver), "blocked");
console.log(advanceClosing(g).message);
console.log('after step: p1', where(p1), p1.age, p1.years, 'p2', where(p2), p2.age, p2.years, 'user expired', g.closing?.expired.map(p=>p.id), p1.id, p2.id);
