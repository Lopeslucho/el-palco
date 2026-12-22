import { advanceWeek, createCareer, confirmPricing, getCityCampaignQuotes, startCityCampaign, userClub, merchAnnual, type Tier, type Game, type CampaignKind } from '/home/user/w-m4-age/src/engine';
import { BOTS, botWeek } from '/home/user/w-m4-age/src/tests/bots';
const [tierS, s0, n] = process.argv.slice(2);
const tier = Number(tierS) as Tier;
for (let seed = Number(s0); seed < Number(s0) + Number(n); seed++) {
  const g = createCareer({ seed, tier });
  // dos temporadas de bot competente y se prueba en la semana 5 de la 1.ª y la 2.ª
  for (let s = 0; s < 3 && !g.gameOver; s++) {
    const cur = g.season;
    while (!g.gameOver && g.season === cur) {
      if (g.week === 5) {
        for (const kind of ['barrios', 'cancha', 'marca'] as CampaignKind[]) {
          const a = structuredClone(g), b = structuredClone(g);
          const q = getCityCampaignQuotes(a).find((x) => x.kind === kind)!;
          if (!q.available) continue;
          startCityCampaign(a, kind);
          const run = (h: Game, weeks: number) => {
            let gate = 0, merch = 0;
            for (let i = 0; i < weeks && !h.gameOver; i++) {
              const u = userClub(h);
              const m0 = (u.ledger.merch ?? 0), g0 = (u.ledger.gate ?? 0) + (u.ledger.hospitality ?? 0) + (u.ledger.cup ?? 0);
              const last = h.week === 44;
              advanceWeek(h, { auto: true });
              if (!last) { merch += (u.ledger.merch ?? 0) - m0; gate += (u.ledger.gate ?? 0) + (u.ledger.hospitality ?? 0) + (u.ledger.cup ?? 0) - g0; }
            }
            return { gate, merch };
          };
          if (kind === 'cancha') {
            const x = run(a, 8), y = run(b, 8);
            console.log(JSON.stringify({ kind, tier, est: q.extraIncomePerSeason, real: x.gate - y.gate, cost: q.cost }));
          } else if (kind === 'barrios') {
            const x = run(a, 40), y = run(b, 40);
            console.log(JSON.stringify({ kind, tier, est: q.extraIncomePerSeason, real: x.gate + x.merch - y.gate - y.merch, cost: q.cost }));
          } else {
            const x = run(a, 40), y = run(b, 40);
            // camisetas hasta el cierre (sin el receso) frente a la parte de camisetas estimada en esas semanas
            const sponsorEst = (userClub(g).sponsor ? q.sponsorPct : 0);
            const off = (h: Game) => { const d = h.decisions.find((z) => z.kind === 'sponsor'); return d && d.kind === 'sponsor' ? d.offers.reduce((s2, o) => s2 + o.annual, 0) : 0; };
            const u0 = userClub(g); const estM = (merchAnnual({ ...u0, campaign: undefined }) * q.merchPct * (44 - 5)) / 52; const estS = q.extraIncomePerSeason - (merchAnnual({ ...u0, campaign: undefined }) * q.merchPct * 48) / 52;
            console.log(JSON.stringify({ kind, tier, est: estM, estS, total: q.extraIncomePerSeason, real: x.merch - y.merch, cost: q.cost, pct: q.merchPct, spPct: sponsorEst, offA: off(a), offB: off(b), wk: a.week }));
          }
        }
      }
      botWeek(g, BOTS.competent);
    }
  }
}
