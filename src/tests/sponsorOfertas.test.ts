/**
 * Pendientes: toda oferta de sponsor principal (y de naming) muestra en pantalla su duración real y,
 * si la tiene, la condición de premio; no solo el monto anual.
 */
import { describe, expect, it } from 'vitest';
import { createCareer, type Tier } from '../engine';
import { optionViews } from '../ui/decisions/DecisionCard';

describe('Ofertas de sponsor en Pendientes', () => {
  it('cada oferta expone una duración y/o un premio no vacíos, en N6..N1', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      for (const seed of [1, 9, 42]) {
        const g = createCareer({ seed, tier });
        const d = g.decisions.find((x) => x.kind === 'sponsor');
        expect(d, `N${tier} s${seed}`).toBeTruthy();
        if (!d || d.kind !== 'sponsor') continue;
        const views = optionViews(g, d);
        expect(views).toHaveLength(3);
        views.forEach((v, i) => {
          const offer = d.offers[i]!;
          const shown = `${v.note} ${v.reaction}`;
          expect(v.money, v.label).toMatch(/£.* por año/);
          expect(v.note.trim(), v.label).not.toBe('');
          expect(shown, v.label).toContain(`${offer.yearsLeft} año`);
          if (offer.kind === 'high1') expect(shown).toMatch(/se renegocia el año que viene/);
          if (offer.kind === 'fixed3') expect(shown).toMatch(/Contrato fijo por 3 años/);
          if (offer.kind === 'objective') expect(shown).toMatch(new RegExp(`Premio de £[^ ]+ por temporada si terminás ${offer.target}° o mejor`));
        });
      }
    }
  });

  it('la oferta de naming muestra la duración del contrato', () => {
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 5, tier });
      const d = g.decisions.find((x) => x.kind === 'naming');
      if (!d) continue;
      const accept = optionViews(g, d).find((o) => o.id === 'accept')!;
      expect(`${accept.note} ${accept.reaction}`).toMatch(/Contrato por \d+ años/);
    }
  });
});
