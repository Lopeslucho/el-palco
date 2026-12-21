/**
 * Texto de cada opción de dilema: los montos sueltos de la consecuencia se sacan solo cuando ya van en la línea de
 * dinero, sin dejar fragmentos ("/sem un año más", "+ +£…") y sin perder las etiquetas de la opción.
 */
import { describe, expect, it } from 'vitest';
import { createCareer, createDilemma, DILEMMAS, fmtExactWeekly, userClub, type Tier } from '../engine';
import { optionViews } from '../ui/decisions/DecisionCard';
import { BOTS, botWeek } from './bots';

describe('notas de las opciones de dilema', () => {
  it('sin fragmentos sueltos, con todas las etiquetas y con el sueldo cuando se extiende un contrato', () => {
    for (const tier of [6, 4, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 5, tier });
      while (g.week < 15 && !g.gameOver) botWeek(g, BOTS.competent);
      const p = userClub(g).squad[0] ?? null;
      for (const def of DILEMMAS.filter((x) => x.tiers[0] <= tier && tier <= x.tiers[1])) {
        const d = createDilemma(g, def, p);
        g.decisions = [d];
        const views = optionViews(g, d);
        def.options.forEach((o, i) => {
          const note = views[i]!.note;
          const where = `N${tier} ${def.id}/${o.id}: "${note}"`;
          expect(note, where).not.toMatch(/^[\s/+·−-]/);
          for (const tag of o.tags) expect(note, where).toContain(tag);
          // Extender sin aumento no cambia la masa: el sueldo comprometido va en la nota (con aumento, va en la línea de dinero).
          if (o.effects.extendYear && !o.effects.wageRaise && p) expect(note, where).toContain(fmtExactWeekly(p.wage));
        });
      }
    }
  });
});
