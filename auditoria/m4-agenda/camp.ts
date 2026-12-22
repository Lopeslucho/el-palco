import { advanceWeek, createCareer, getCityCampaignQuotes, userClub, brandStrength, type Tier } from '/home/user/w-m4-age/src/engine';
import { BOTS, botWeek } from '/home/user/w-m4-age/src/tests/bots';
const [tierS, s0, n, seasons] = process.argv.slice(2);
const tier = Number(tierS) as Tier;
for (let seed = Number(s0); seed < Number(s0) + Number(n); seed++) {
  const g = createCareer({ seed, tier });
  for (let s = 0; s < Number(seasons) && !g.gameOver; s++) {
    const cur = g.season;
    while (!g.gameOver && g.season === cur) {
      if ([5, 14].includes(g.week)) {
        const u = userClub(g);
        const qs = getCityCampaignQuotes(g);
        console.log(JSON.stringify({ tier, t: u.tier, seed, season: s, w: g.week, str: brandStrength(g), fill: u.fanbase / qs[0]!.ceiling, empty: qs[0]!.emptySeats / u.stadium.capacity,
          q: qs.map((q) => ({ k: q.kind, a: q.available, r: q.reason, c: q.cost, x: q.extraIncomePerSeason, p: q.paybackSeasons })) }));
      }
      botWeek(g, BOTS.competent);
    }
  }
}
