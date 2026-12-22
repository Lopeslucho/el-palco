import { writeFileSync } from 'node:fs';
import { createCareer, createDilemma, DILEMMAS, dilemmaCandidates, inTiers, resolveDecision, advanceWeek, userClub, getUrgentDecisions } from '../../src/engine/index.ts';
import { competent, botWeek } from '../../src/tests/bots.ts';
const clone = (x: any) => JSON.parse(JSON.stringify(x));
const out: any[] = [];
// Bases a mitad de temporada, sin pendientes, en N1 (montos largos) y N6.
const bases: Record<number, any> = {};
for (const t of [1, 2, 4, 5, 6] as any[]) { const g: any = createCareer({ seed: 40 + t, tier: t, identity: undefined }); for (let i = 0; i < 14; i++) botWeek(g, competent); g.decisions = []; bases[t] = g; }
for (const def of DILEMMAS as any[]) {
  const t = [1, 2, 4, 5, 6].find((x) => inTiers(def, x as any))!; const g = clone(bases[t]!);
  const c: any = dilemmaCandidates(g, true).find((x: any) => (x.def?.id ?? x.id) === def.id);
  const u = userClub(g); const p = c?.player ?? (def.actor || def.protagonist || /\{(player|jugador|p)/.test(def.text) ? [...u.squad].sort((a: any, b: any) => b.name.length - a.name.length)[0] : null);
  createDilemma(g, def, p as any); out.push({ id: `dilema:${def.id}`, n: def.options.length, tier: t, game: g });
}
// Resto de las elecciones: capturadas de partidas reales antes de resolverlas (hasta 4 por tipo).
const got: Record<string, number> = {};
for (const t of [1, 2, 3, 4, 5, 6] as any[]) for (let seed = 1; seed <= 4; seed++) {
  const g: any = createCareer({ seed: 900 + seed * 7 + t, tier: t });
  for (let w = 0; w < 110 && !g.gameOver; w++) {
    for (const d of g.decisions) { const k = `${d.kind}:${d.options.length}`; if (d.kind !== 'dilemma' && (got[k] ?? 0) < 4) { got[k] = (got[k] ?? 0) + 1; const c = clone(g); c.decisions = c.decisions.filter((x: any) => x.id === d.id); out.push({ id: `${k}:N${t}s${seed}w${g.week}`, n: d.options.length, tier: t, game: c }); } }
    botWeek(g, competent);
  }
}
writeFileSync(process.argv[2]!, JSON.stringify(out)); console.log(out.length, JSON.stringify(got));
