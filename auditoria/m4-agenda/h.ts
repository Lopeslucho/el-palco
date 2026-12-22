import { createCareer, confirmPricing, getAgenda, doAgenda, userClub, AGENDA_ACTIONS } from '/home/user/w-m4-age/src/engine';
import { BOTS, botWeek } from '/home/user/w-m4-age/src/tests/bots';
const g = createCareer({ seed: 3, tier: 4 }); confirmPricing(g);
while (g.week < 12) botWeek(g, BOTS.competent);
for (const a of AGENDA_ACTIONS) {
  const h = structuredClone(g);
  h.soul.agenda = { season: h.season, week: h.week, offer: [a.id], used: {} };
  userClub(h).sponsor ??= { name: 'Orbis', kind: 'fixed3', annual: 1, yearsLeft: 2, bonus: 0, target: null };
  const o = getAgenda(h).options[0]!;
  const r = doAgenda(h, a.id);
  console.log(`${a.id} | ${o.label} | £${o.cost} | ${o.hint} | ${o.effects} | ${o.risk} | ${r.message}`);
}
