import { it } from 'vitest';
import { createCareer, advanceWeek, getSolvencyForecast, getRescueOptions, userClub, type Tier } from '../engine';
it('explora', () => {
  for (const tier of [4, 2] as Tier[]) {
    for (const seed of [1, 2, 3]) {
      const g = createCareer({ seed, tier });
      while (g.week < 10) advanceWeek(g, { auto: true });
      const u = userClub(g);
      const f0 = getSolvencyForecast(g);
      u.balance = f0.capBalance + (tier === 4 ? 150_000 : 3_000_000);
      const f = getSolvencyForecast(g);
      const w0 = g.week;
      let actual: number | null = null;
      let guard = 0;
      while (!g.gameOver && guard++ < 60 && !g.closing) {
        advanceWeek(g, { auto: true });
        if (actual === null && userClub(g).balance < f.capBalance) actual = g.week - w0;
      }
      const o = getRescueOptions(g);
      console.log(tier, seed, f.level, f.weeksToCap, f.crossesInRecess, 'actual', actual, f.summary);
    }
  }
});
