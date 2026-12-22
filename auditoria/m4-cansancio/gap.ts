import { createCareer, bestXI, POSITIONS } from '/home/user/w-m4-can/src/engine';
import { botWeek, competent } from '/home/user/w-m4-can/src/tests/bots';
const g = createCareer({ seed: 11 });
for (const season of [1, 2, 3]) {
  while (!g.gameOver && !(g.season === season && g.week === 20)) botWeek(g, competent);
  const gaps: number[] = [];
  for (const c of Object.values(g.clubs)) {
    const xi = bestXI(c); const ids = new Set(xi.map(x => x.player?.id));
    for (const pos of POSITIONS) {
      if (pos === 'POR') continue;
      const s = xi.filter(x => x.pos === pos && x.player).map(x => x.player!.ovr).sort((a,b)=>a-b);
      const b = c.squad.filter(p => p.pos === pos && !ids.has(p.id)).map(p => p.ovr).sort((a,b)=>b-a);
      s.slice(0, b.length).forEach((v, i) => gaps.push(v - b[i]!));
    }
  }
  gaps.sort((a,b)=>a-b);
  console.log(season, gaps.length, [0.1,0.25,0.5,0.75].map(q => gaps[Math.floor(q*gaps.length)]!.toFixed(1)).join(' '), 'squad', (Object.values(g.clubs).reduce((s,c)=>s+c.squad.length,0)/120).toFixed(1));
}
