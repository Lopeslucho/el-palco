import { advanceWeek, advanceClosing, createCareer, userClub, ffpSeasonNet, takeLoan, CALENDAR } from '/home/user/w-audit-motor/src/engine';
// Loanee return order
{
  const g = createCareer({ seed: 11, tier: 4 });
  const u = userClub(g);
  const ids = Object.keys(g.clubs).filter((id) => id !== u.id);
  const early = g.clubs[ids[0]!]!, late = g.clubs[ids[ids.length - 1]!]!;
  const p1 = early.squad.find((p) => p.pos === 'MED')!; early.squad.splice(early.squad.indexOf(p1), 1);
  const p2 = late.squad.find((p) => p.pos === 'MED')!; late.squad.splice(late.squad.indexOf(p2), 1);
  for (const [p, o] of [[p1, early], [p2, late]] as const) { p.loanFrom = o.id; p.loanShare = 0.5; u.squad.push(p); }
  const before = { p1: [p1.age, p1.years], p2: [p2.age, p2.years] };
  let n = 0; while (!g.closing && n++ < 60) advanceWeek(g, { auto: false });
  advanceClosing(g); // step2
  console.log('early club idx', Object.keys(g.clubs).indexOf(early.id), 'late idx', Object.keys(g.clubs).indexOf(late.id), 'user idx', Object.keys(g.clubs).indexOf(u.id));
  console.log('p1(early origin) age/years before', before.p1, 'after', [p1.age, p1.years], 'home?', early.squad.includes(p1));
  console.log('p2(late origin)  age/years before', before.p2, 'after', [p2.age, p2.years], 'home?', late.squad.includes(p2));
}
// loan vs FFP
{
  const g = createCareer({ seed: 12, tier: 2, balance: 5_000_000 });
  const u = userClub(g);
  console.log(takeLoan(g, 5_000_000).message);
  let n = 0; while (!g.closing && n++ < 60) advanceWeek(g, { auto: true });
  console.log('ledger loans', Math.round(u.ledger.loans ?? 0), 'ffpSeasonNet', Math.round(ffpSeasonNet(u)), 'balance', Math.round(u.balance));
  const f = u.ffpHistory.at(-1);
  console.log('ffp history last', JSON.stringify(f));
}
