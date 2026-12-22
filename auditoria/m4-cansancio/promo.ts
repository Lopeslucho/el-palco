const root = process.argv[2]!;
const E = require(root + '/engine');
const B = require(root + '/tests/bots');
if (process.env.OVR) Object.assign(E.LOAD, JSON.parse(process.env.OVR));
if (process.env.ROT) Object.assign(E.LOAD.rotation.options, JSON.parse(process.env.ROT));
const found: number[] = [];
let pos = 0, n = 0;
for (let seed = Number(process.argv[3]); seed <= Number(process.argv[4]); seed++) {
  const g = E.createCareer({ seed, tier: 6 });
  let i = 0;
  while (!g.closing && !g.gameOver && i++ < 90) {
    B.botWeek(g, B.BOTS.competent);
    let n2 = 0;
    while (g.decisions.length > 0 && n2++ < 50 && !g.closing) { const d = g.decisions[0]; E.resolveDecision(g, d.id, B.BOTS.competent.decide(g, d)); }
    if (!g.closing) E.advanceWeek(g, { auto: g.week < E.CALENDAR.playoffFinal });
  }
  const v = g.closing?.verdict;
  if (v) { pos += v.position ?? g.closing.movements[g.userId].position; n++; }
  if (v?.promotion) found.push(seed);
}
console.log(root.includes('base') ? 'base' : 'new ', 'promos', found.join(','), 'puesto medio', (pos / n).toFixed(2), n);
