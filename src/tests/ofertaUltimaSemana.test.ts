/**
 * Regresión (Bloque 5): una oferta generada al avanzar la última semana de la ventana vencía antes de
 * verse y se rechazaba sola. Lo que se genera al avanzar la semana w recién se ve en w+1.
 */
import { describe, expect, it } from 'vitest';
import { CALENDAR, createCareer, generateBid, userClub } from '../engine';

describe('Ofertas por jugadores del usuario', () => {
  it('en la última semana de cada ventana no se generan (vencerían sin verse)', () => {
    for (const [, last] of CALENDAR.windows) {
      for (let seed = 1; seed <= 60; seed++) {
        const g = createCareer({ seed, tier: 3 });
        g.week = last;
        expect(generateBid(g, userClub(g))).toBeNull();
      }
    }
  });

  it('en el resto de la ventana sí llegan, y siempre vencen en w+1 o después', () => {
    let made = 0;
    for (const [first, last] of CALENDAR.windows) {
      for (let seed = 1; seed <= 60; seed++) {
        for (let w = first; w < last; w++) {
          const g = createCareer({ seed, tier: 3 });
          g.week = w;
          const d = generateBid(g, userClub(g));
          if (d) {
            made++;
            expect(d.expires).toBeGreaterThanOrEqual(w + 1);
          }
        }
      }
    }
    expect(made).toBeGreaterThan(0);
  });
});
