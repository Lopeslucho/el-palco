/**
 * Textos de las elecciones tal como los ve el jugador (revisión del 2026-12-21): montos con formato, frases enteras,
 * condiciones sin contradicciones y consejos al día con la cantidad real de opciones.
 */
import { describe, expect, it } from 'vitest';
import { contractTerms, createCareer, DILEMMAS, type Contract, type Game, type Tier } from '../engine';
import { optionViews } from '../ui/decisions/DecisionCard';
import { TIPS } from '../ui/guide/tips';
import { botWeek, competent } from './bots';

/** Todas las elecciones que aparecen en 60 semanas de tres divisiones, vistas antes de resolverlas. */
function shownTexts(): { kind: string; text: string }[] {
  const out: { kind: string; text: string }[] = [];
  for (const [tier, seed] of [[1, 901], [4, 902], [6, 903]] as [Tier, number][]) {
    const g: Game = createCareer({ seed, tier });
    for (let w = 0; w < 60 && !g.gameOver; w++) {
      for (const d of g.decisions) for (const v of optionViews(g, d)) for (const text of [v.money, v.note, v.reaction, v.why ?? '']) if (text) out.push({ kind: `${d.kind}/${v.id}`, text });
      botWeek(g, competent);
    }
  }
  return out;
}

describe('Textos de las elecciones', () => {
  const shown = shownTexts();

  it('hay muestra de varios tipos de elección', () => {
    expect(new Set(shown.map((x) => x.kind.split('/')[0])).size).toBeGreaterThanOrEqual(6);
  });

  it('ningún monto grande sale sin £ ni separadores', () => {
    expect(shown.filter((x) => /(?<![£\d.,])\d{5,}/.test(x.text))).toEqual([]);
  });

  it('ninguna frase queda cortada al sacarle los números de las reacciones', () => {
    expect(shown.filter((x) => /(^|\s)(y|o|de|que|con|a|el|la)[.;,](\s|$)/.test(x.text))).toEqual([]);
    expect(shown.filter((x) => /(confianza|moral|aprobación)[^.;£%]{0,14}[+−-]\s?\d/i.test(`${x.text}`) && x.kind.startsWith('exitSuggestion'))).toEqual([]);
  });

  it('un contrato con cláusula de descenso no dice «pase lo que pase»', () => {
    const base: Contract = { name: 'X', kind: 'fixed3', annual: 1000, yearsLeft: 2, bonus: 0, target: null };
    expect(contractTerms(base)).toContain('pase lo que pase');
    expect(contractTerms({ ...base, relegationCut: 0.4 })).toBe('Contrato por 2 años; si descendés, el monto baja 40 %.');
  });

  it('los consejos dicen la cantidad real de opciones', () => {
    const counts = DILEMMAS.map((d) => d.options.length);
    const text = (id: string): string => JSON.stringify(Object.values(TIPS).find((t) => t.id === id));
    expect(text('dilemma')).toContain(`${Math.min(...counts)} o ${Math.max(...counts)} salidas`);
    const sponsor = createCareer({ seed: 1, tier: 3 }).decisions.find((d) => d.kind === 'sponsor')!;
    expect(text('sponsor')).toContain(`${sponsor.options.length} ofertas`);
  });
});
