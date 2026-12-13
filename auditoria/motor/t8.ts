import { advanceWeek, createCareer, userClub, resolveDecision } from '/home/user/w-audit-motor/src/engine';
let hits = 0, runs = 0, moraleHits = 0; const ex: string[] = [];
for (let seed = 1; seed <= 60; seed++) for (const week of [4, 27]) {
  const g = createCareer({ seed, tier: 4 });
  const u = userClub(g);
  // llegar a la semana objetivo sin tocar nada (humano), resolviendo lo visible
  let n = 0;
  while (g.week < week && n++ < 60) { for (const d of [...g.decisions]) resolveDecision(g, d.id, d.kind === 'bid' ? 'reject' : d.defaultOption); advanceWeek(g); }
  if (g.week !== week) continue;
  runs++;
  const visibleBefore = new Set(g.decisions.filter((d) => d.kind === 'bid').map((d) => d.id));
  const pre = u.squad.map((p) => [p.id, p.morale] as const);
  const nextId0 = g.nextId;
  const rep = advanceWeek(g); // se juega la semana `week` (ultima de la ventana)
  const rejected = rep.news.filter((t) => t.startsWith('Rechazaste la oferta'));
  if (rejected.length) { hits++; ex.push(`seed${seed} w${week}: ${rejected[0]}`); }
}
console.log('runs', runs, 'bids created+auto-rejected on last window week (never shown):', hits, ex.slice(0, 5));
