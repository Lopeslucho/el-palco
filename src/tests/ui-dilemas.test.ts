/**
 * Tarjeta de dilema en pantalla: el impacto en caja aparece una sola vez por opción, siempre con signo
 * (+£ ingresa, −£ cuesta, £0 neutro), y ninguna etiqueta interna como "por defecto" llega al jugador.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createCareer, createDilemma, DILEMMAS, getDecisionConsequences, userClub, type Tier } from '../engine';
import { DecisionCard } from '../ui/decisions/DecisionCard';
import { fmtExact } from '../ui/match/money';
import { BOTS, botWeek } from './bots';

const noop = (() => '') as never;

describe('UI de dilemas', () => {
  it('cada opción muestra la caja una vez, con signo, y sin "por defecto"', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 3, tier });
      while (g.week < 15 && !g.gameOver) botWeek(g, BOTS.competent);
      for (const def of DILEMMAS.filter((x) => x.tiers[0] <= tier && tier <= x.tiers[1])) {
        const d = createDilemma(g, def, userClub(g).squad[0] ?? null);
        g.decisions = [d];
        const cons = getDecisionConsequences(g, d.id)!;
        const html = renderToStaticMarkup(createElement(DecisionCard, { game: g, d, act: noop, say: noop }));
        expect(html.toLowerCase(), def.id).not.toContain('por defecto');
        const buttons = html.split('<button').slice(1);
        expect(buttons.length, def.id).toBe(d.options.length);
        d.options.forEach((o, i) => {
          const text = buttons[i]!.replace(/<[^>]+>/g, ' ');
          const cash = cons.options.find((x) => x.id === o.id)!.cash;
          const shown = cash === 0 ? fmtExact(0) : `${cash > 0 ? '+' : '−'}${fmtExact(Math.abs(cash))}`;
          expect(text, `${def.id}/${o.id}`).toContain(shown);
          expect(text.split(fmtExact(Math.abs(cash))).length - 1, `${def.id}/${o.id} duplicado`).toBe(1);
          expect(text, `${def.id}/${o.id}`).not.toMatch(/Caja [+−]£/);
        });
      }
    }
  });
});
