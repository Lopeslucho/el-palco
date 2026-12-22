import { createCareer } from '/home/user/w-m4-can/src/engine';
import { botWeek, competent } from '/home/user/w-m4-can/src/tests/bots';
const seeds = process.argv.slice(2).map(Number);
let n = 0, five = 0, inj = 0, xiLoad = 0;
const byTier: Record<number, number[]> = {};
for (const seed of seeds) {
  const g = createCareer({ seed });
  for (let s = 0; s < 2 && !g.gameOver; s++) {
    const season = g.season;
    while (!g.gameOver && g.season === season && g.week <= 42) {
      const prev = new Map<number, number>();
      for (const c of Object.values(g.clubs)) for (const p of c.squad) prev.set(p.id, p.injury);
      botWeek(g, competent);
      for (const c of Object.values(g.clubs)) for (const p of c.squad) if (p.injury > Math.max((prev.get(p.id) ?? 0) - 1, 0)) inj++;
    }
    for (const c of Object.values(g.clubs)) {
      const k = c.squad.filter((p) => p.apps >= 5).length;
      n++; five += k; (byTier[c.tier] ??= []).push(k);
    }
    while (!g.gameOver && g.season === season) botWeek(g, competent);
  }
}
console.log('5+ apps medio', (five / n).toFixed(2), 'lesiones por club', (inj / n).toFixed(2), Object.entries(byTier).map(([t, a]) => `N${t}:${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)}`).join(' '));
