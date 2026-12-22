/**
 * Estados reales para medir Plantel, «Descanso y rotación» y la decisión de Copa:
 * `node_modules/.bin/jiti auditoria/pantallas/estados-rotacion.ts /tmp/estados-rot.json` → `medir-rotacion.cjs`.
 */
import { writeFileSync } from 'node:fs';
import { createCareer, getRotationInfo, resolveDecision, setRotation, userClub, type Game } from '../../src/engine/index.ts';
import { botWeek, competent } from '../../src/tests/bots.ts';

const out = new Map<string, { id: string; score: number; game: Game }>();
const keep = (id: string, score: number, g: Game): void => {
  if (score > (out.get(id)?.score ?? -1)) out.set(id, { id, score, game: structuredClone(g) });
};
const t0 = Date.now();
for (const tier of [6, 4, 1] as const)
  for (let seed = 1; seed <= 4 && Date.now() - t0 < 50_000; seed++) {
    const g = createCareer({ seed: 300 + seed * 7 + tier, tier });
    setRotation(g, seed % 2 ? 'titulares' : 'cuidar');
    for (let w = 0; w < 41 && !g.gameOver && !g.closing; w++) {
      const cup = g.decisions.find((d) => d.kind === 'cupLineup');
      if (cup) keep(`copa-N${tier}`, cup.title.length + userClub(g).squad.filter((p) => p.injury > 0).length, { ...g, decisions: [cup] });
      const i = getRotationInfo(g);
      const c = structuredClone(g);
      for (const d of [...c.decisions]) resolveDecision(c, d.id, competent.decide(c, d));
      const longest = Math.max(...i.options.map((o) => o.rested.slice(0, 2).join('').length + o.rested.length * 3));
      if (c.decisions.length === 0) keep(`rot-N${tier}-${i.canChange ? 'libre' : 'espera'}`, i.tired.reduce((s, t) => s + t.penalty * 20 + t.name.length, 0) + longest, c);
      botWeek(g, competent);
    }
  }
writeFileSync(process.argv[2]!, JSON.stringify([...out.values()]));
console.log([...out.values()].map((s) => `${s.id} (sem ${s.game.week}, cansados ${getRotationInfo(s.game).tired.filter((t) => t.penalty > 0).length})`).join('\n'));
