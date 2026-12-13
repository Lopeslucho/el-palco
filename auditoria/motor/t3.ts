import { advanceWeek, advanceClosing, createCareer, userClub } from '/home/user/w-audit-motor/src/engine';
const g = createCareer({ seed: 11, tier: 4 });
const u = userClub(g);
const keys = Object.keys(g.clubs);
const same = keys.filter((id) => id !== u.id && g.clubs[id]!.tier === 4);
const early = g.clubs[same[0]!]!, late = g.clubs[same[same.length - 1]!]!;
const p1 = early.squad.find((p) => p.pos === 'MED')!; early.squad.splice(early.squad.indexOf(p1), 1);
const p2 = late.squad.find((p) => p.pos === 'MED')!; late.squad.splice(late.squad.indexOf(p2), 1);
for (const [p, o] of [[p1, early], [p2, late]] as const) { p.loanFrom = o.id; p.loanShare = 0.5; p.years = 3; u.squad.push(p); }
const b = { p1: [p1.age, p1.years, p1.ovr], p2: [p2.age, p2.years, p2.ovr] };
let n = 0; while (!g.closing && !g.gameOver && n++ < 60) advanceWeek(g, { auto: false });
console.log('week', g.week, 'closing', !!g.closing, 'gameOver', !!g.gameOver);
console.log(advanceClosing(g).message);
console.log('early idx', keys.indexOf(early.id), 'late idx', keys.indexOf(late.id), 'user idx', keys.indexOf(u.id));
console.log('p1 (origin processed BEFORE user) before', b.p1, 'after', [p1.age, p1.years, p1.ovr], 'home', early.squad.includes(p1));
console.log('p2 (origin processed AFTER user)  before', b.p2, 'after', [p2.age, p2.years, p2.ovr], 'home', late.squad.includes(p2));
