import { createCareer, userClub, advanceWeek, resolveDecision, venueProjection, venueLevelOpex, venueLevelCost, merchAnnual, shopMoment, standings, CALENDAR, type Tier, type Decision, type Club } from '/home/user/w-b4/src/engine/index';
import { BOTS } from '/home/user/w-b4/src/tests/bots';
const bot = BOTS.competent;
for (const tier of [6, 4] as Tier[]) {
  const g0 = createCareer({ seed: 1, tier });
  for (const kind of ['catering', 'shop'] as const) {
    const p = venueProjection(userClub(g0), kind);
    console.log(`N${tier} ${kind}: costo ${p.cost} opex/sem ${p.opexWeekly.toFixed(0)} extra/temp ${p.extraSeason.toFixed(0)} neto ${p.netSeason.toFixed(0)} recupero ${p.paybackSeasons?.toFixed(2) ?? 'pérdida'}`);
  }
  const groups: Record<string, { extra: number[]; stat: number[] }> = { top4: { extra: [], stat: [] }, mid: { extra: [], stat: [] }, low: { extra: [], stat: [] }, all: { extra: [], stat: [] } };
  let cost = 0, opex = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = createCareer({ seed, tier });
    const u = userClub(g);
    cost = venueLevelCost(tier, 'shop'); opex = venueLevelOpex(tier, 'shop');
    u.stadium.shop = { level: 1, opex };
    const s = g.season;
    let extra = 0, stat = 0;
    while (!g.gameOver && g.season === s) {
      bot.week(g);
      let guard = 0;
      while (g.decisions.length > 0 && guard++ < 50) { const d = g.decisions[0] as Decision; resolveDecision(g, d.id, bot.decide(g, d)); }
      const w = g.week;
      const weeks = w === CALENDAR.playoffFinal ? 1 + CALENDAR.recessWeeks : 1;
      const m = shopMoment(g, u);
      const noShop: Club = { ...u, stadium: { ...u.stadium, shop: { level: 0, opex: 0 } } };
      extra += ((merchAnnual(u, m) - merchAnnual(noShop)) * weeks) / CALENDAR.weeks;
      stat += ((merchAnnual(u) - merchAnnual(noShop)) * weeks) / CALENDAR.weeks;
      if (w === CALENDAR.leagueEnd) (g as any)._pos = standings(g, tier).findIndex((r) => r.id === u.id) + 1;
      advanceWeek(g, { auto: true });
    }
    const pos = (g as any)._pos as number;
    const grp = pos <= 4 ? 'top4' : pos >= 8 && pos <= 12 ? 'mid' : pos >= 15 ? 'low' : null;
    for (const k of [grp, 'all']) if (k) { groups[k]!.extra.push(extra); groups[k]!.stat.push(stat); }
  }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  for (const [k, v] of Object.entries(groups)) {
    const e = mean(v.extra), st = mean(v.stat), net = e - opex * 52, netS = st - opex * 52;
    console.log(`  N${tier} tienda realizada ${k} (n ${v.extra.length}): extra con momento ${e.toFixed(0)} (sin momento ${st.toFixed(0)}, ${((e / st - 1) * 100).toFixed(1)} %) neto ${net.toFixed(0)} → recupero ${net > 0 ? (cost / net).toFixed(2) : 'pérdida'} (sin momento ${netS > 0 ? (cost / netS).toFixed(2) : 'pérdida'})`);
  }
}
