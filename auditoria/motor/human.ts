import { advanceWeek, advanceClosing, createCareer, userClub, resolveDecision, renewExpired, releaseExpired, renewManager, promoteYouth, dismissYouth, hireManager, confirmPricing, setWindowBudget, windowBudgetPending, standardBudgetTier, PLAYERS, managerSearchBlocker, getManagerMarket } from '/home/user/w-audit-motor/src/engine';
const bad: string[] = [];
for (const [seed, tier] of [[31, 4], [32, 2], [33, 6]] as const) {
  const g = createCareer({ seed, tier });
  let steps = 0;
  while (!g.gameOver && g.season <= 8 && steps++ < 8 * 80) {
    const u = userClub(g);
    if (g.closing) {
      const cl = g.closing;
      if (cl.step === 'STEP_2_SQUAD') {
        for (const p of [...cl.expired]) { if (Math.random() < 2) { const r = renewExpired(g, p.id, 'renew'); if (!r.ok) releaseExpired(g, p.id); } }
        if (cl.managerExpired) renewManager(g);
      }
      if (cl.step === 'STEP_3_YOUTH') for (const p of [...cl.youth]) { const r = promoteYouth(g, p.id); if (!r.ok) dismissYouth(g, p.id); }
      const r = advanceClosing(g);
      if (!r.ok) { bad.push(`s${g.season} closing stuck: ${r.message} step=${cl.step} sq=${u.squad.length}`); break; }
      continue;
    }
    if (g.week === 1 && !g.preseason.pricingDone) { for (const d of [...g.decisions].filter(d => d.kind==='sponsor'||d.kind==='naming')) resolveDecision(g, d.id, d.defaultOption); confirmPricing(g); }
    if (windowBudgetPending(g) && !g.preseason.pricingDone === false) setWindowBudget(g, standardBudgetTier(g));
    for (const d of [...g.decisions]) if (d.kind !== 'renewal' && d.kind !== 'proposal' && d.kind !== 'bid') resolveDecision(g, d.id, d.kind === 'managerPick' ? 'interino' : d.defaultOption);
    const rep = advanceWeek(g);
    if (rep.blocked) { const m = getManagerMarket(g); hireManager(g, 'interino'); if (managerSearchBlocker(g)) { bad.push('blocker persists'); break; } }
    if (u.squad.length > 25) bad.push(`s${g.season}w${g.week} squad ${u.squad.length} > 25`);
  }
  console.log(seed, tier, 'season', g.season, 'tier', userClub(g).tier, 'over', g.gameOver?.reason ?? '-', 'squad', userClub(g).squad.length);
}
console.log([...new Set(bad)].join('\n') || 'human flow: no anomalies');
