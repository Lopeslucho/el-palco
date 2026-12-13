import { createCareer, setWindowBudget, confirmPricing, userClub, resolveDecision, advanceWeek } from '/home/user/w-audit-motor/src/engine';
for (const tier of [1, 2, 3, 4] as const) {
  let total = 0, runs = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const g = createCareer({ seed, tier, squadOvr: undefined });
    const u = userClub(g);
    // debilitar 3 titulares
    for (const p of u.squad.filter((p) => p.pos === 'DEF').slice(0, 3)) p.ovr -= 12;
    for (const d of [...g.decisions]) resolveDecision(g, d.id, d.defaultOption);
    confirmPricing(g);
    const r = setWindowBudget(g, 'Austeridad');
    const props = g.decisions.filter((d) => d.kind === 'proposal').map((d: any) => d.proposal.kind);
    total += props.length; runs++;
    if (seed === 1) console.log('tier', tier, r.message, props);
  }
  console.log('tier', tier, 'avg Austeridad proposals with 3 weak slots', (total / runs).toFixed(2));
}
