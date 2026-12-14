import { advanceWeek, resolveDecision, userClub, CALENDAR, approvalBand, type Decision, type Tier, type Club } from '/home/user/w-audit-motor/src/engine/index';
import { BOTS, newBotCareer } from '/home/user/w-audit-motor/src/tests/bots';
const bot = BOTS.competent;
const hist: number[] = new Array(101).fill(0);
let n = 0; let bandSum = 0;
for (const tier of [6, 4, 2] as Tier[]) for (let seed = 1; seed <= 8; seed++) {
  const g = newBotCareer({ seed, tier });
  for (let s = 0; s < 2 && !g.gameOver; s++) {
    const season = g.season;
    while (!g.gameOver && g.season === season) {
      bot.week(g);
      let guard = 0;
      while (g.decisions.length > 0 && guard++ < 50) { const d = g.decisions[0] as Decision; resolveDecision(g, d.id, bot.decide(g, d)); }
      if (g.week >= CALENDAR.leagueStart && g.week <= CALENDAR.leagueEnd) {
        for (const c of Object.values(g.clubs) as Club[]) { if (c.isUser) continue; const a = Math.round(c.approval); hist[a]!++; n++; bandSum += approvalBand(c.approval).attendance; }
      }
      advanceWeek(g, { auto: true });
    }
  }
}
const pct = (lo: number, hi: number) => (100 * hist.slice(lo, hi + 1).reduce((s, x) => s + x, 0) / n).toFixed(1);
console.log('n', n, 'meanBand', (bandSum / n).toFixed(4));
for (let lo = 0; lo <= 100; lo += 5) console.log(lo, pct(lo, lo + 4));
const mean = hist.reduce((s, x, i) => s + x * i, 0) / n; console.log('mean approval', mean.toFixed(1));
require('fs').writeFileSync('/tmp/claude-0/s/262312946873/scratchpad/b4/apprhist.json', JSON.stringify(hist));
