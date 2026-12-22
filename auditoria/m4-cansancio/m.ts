import { createCareer, usualXI, loadPenalty, bestXI } from '/home/user/w-m4-can/src/engine';
import { LOAD } from '/home/user/w-m4-can/src/engine';
import { botWeek, competent } from '/home/user/w-m4-can/src/tests/bots';
if (process.env.OVR) Object.assign(LOAD, JSON.parse(process.env.OVR));
if (process.env.ROT) Object.assign(LOAD.rotation.options, JSON.parse(process.env.ROT));
const seeds = process.argv.slice(2).map(Number);
let n = 0, five = 0, inj = 0;
const pen = { single: [0, 0], cup: [0, 0], old: [0, 0], young: [0, 0] } as Record<string, [number, number]>;
for (const seed of seeds) {
  const g = createCareer({ seed });
  for (let s = 0; s < 2 && !g.gameOver; s++) {
    const season = g.season;
    while (!g.gameOver && g.season === season && g.week <= 42) {
      const prev = new Map<number, number>();
      for (const c of Object.values(g.clubs)) for (const p of c.squad) prev.set(p.id, p.injury);
      // Penalidad del once que sale en la fecha de liga (antes de jugar).
      if (g.week >= 5) for (const c of Object.values(g.clubs)) for (const x of bestXI(c)) {
        const p = x.player; if (!p || p.pos === 'POR') continue;
        const k = p.age <= 29 ? 'young' : p.age >= 32 ? 'old' : null;
        if (k) { pen[k]![0] += loadPenalty(p); pen[k]![1]++; }
      }
      botWeek(g, competent);
      for (const c of Object.values(g.clubs)) for (const p of c.squad) if (p.injury > Math.max((prev.get(p.id) ?? 0) - 1, 0)) inj++;
    }
    for (const c of Object.values(g.clubs)) { n++; five += c.squad.filter((p) => p.apps >= 5).length; }
    while (!g.gameOver && g.season === season) botWeek(g, competent);
  }
}
console.log(process.env.ROT ?? '', process.env.OVR ?? '', '5+', (five / n).toFixed(2), 'les', (inj / n).toFixed(2), 'pen<=29', (pen.young![0] / pen.young![1]).toFixed(3), 'pen32+', (pen.old![0] / pen.old![1]).toFixed(3));
