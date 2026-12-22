const root = process.argv[2]!;
const E = require(root + '/engine');
const B = require(root + '/tests/bots');
if (process.env.OVR) Object.assign(E.LOAD, JSON.parse(process.env.OVR));
if (process.env.ROT) Object.assign(E.LOAD.rotation.options, JSON.parse(process.env.ROT));
const tier = Number(process.argv[3]);
const [from, to] = [Number(process.argv[4]), Number(process.argv[5])];
let pos = 0, pts = 0, n = 0, inj = 0, ai = 0, aiInj = 0, size = 0;
const t0 = Date.now();
for (let seed = from; seed <= to && Date.now() - t0 < 50_000; seed++) {
  const g = E.createCareer({ seed, tier });
  while (!g.gameOver && g.week <= 42 && g.season === 1) {
    if (process.env.PICK) { g.clubs[g.userId].rotation = process.env.PICK; }
    const prev = new Map<number, number>();
    for (const c of Object.values(g.clubs) as any[]) for (const p of c.squad) prev.set(p.id, p.injury);
    B.botWeek(g, B.BOTS.competent);
    for (const c of Object.values(g.clubs) as any[]) for (const p of c.squad) if (p.injury > Math.max((prev.get(p.id) ?? 0) - 1, 0)) { if (c.isUser) inj++; else aiInj++; }
  }
  const table = E.standings(g, tier);
  pos += table.findIndex((r: any) => r.id === g.userId) + 1;
  pts += g.tables[tier][g.userId].pts;
  size += g.clubs[g.userId].squad.length;
  n++;
}
console.log(JSON.stringify({ v: root.includes('base') ? 'base' : 'new', tier, n, pos: +(pos / n).toFixed(2), pts: +(pts / n).toFixed(2), injU: +(inj / n).toFixed(2), injAi: +(aiInj / n / 119).toFixed(2), size: size / n }));
