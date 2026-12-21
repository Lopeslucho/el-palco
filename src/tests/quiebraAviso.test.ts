/** Bloque 5 · Fase 1: aviso previo de quiebra (`getSolvencyForecast`) y su ítem en Pendientes. */
import { describe, expect, it } from 'vitest';
import { SOLVENCY, advanceWeek, clubDebtCap, createCareer, getRescueOptions, getSolvencyForecast, getUrgentDecisions, userClub, type Tier } from '../engine';
import { forceLevel, rescueGame, setMood } from './rescueHelpers';

describe('aviso previo de quiebra', () => {
  it('es puro: no muta la partida ni consume g.rng', () => {
    const g = rescueGame(1, 4);
    const before = JSON.stringify(g);
    const rng = JSON.stringify(g.rng);
    const a = getSolvencyForecast(g);
    const b = getSolvencyForecast(g);
    getRescueOptions(g);
    expect(a).toEqual(b);
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect(JSON.stringify(g)).toBe(before);
  });

  it('un club sano está en ok en toda la temporada (N6, N4, N2, N1)', () => {
    for (const tier of [6, 4, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 3, tier });
      const season = g.season;
      let guard = 0;
      // Solo la primera temporada: con `auto` el cierre se resuelve dentro de advanceWeek y el bucle seguiría en la
      // siguiente (ahí un club de N1 que descendió con sueldos de Premier cruza el tope de verdad).
      while (!g.closing && !g.gameOver && g.season === season && guard++ < 60) {
        const f = getSolvencyForecast(g);
        expect(f.level, `N${tier} sem ${g.week}: ${f.summary}`).toBe('ok');
        expect(f.weeksToCap).toBeNull();
        expect(f.capBalance).toBe(-clubDebtCap(userClub(g)));
        advanceWeek(g, { auto: true });
      }
    }
  });

  it('amarillo y rojo con la caja forzada; las semanas respetan los umbrales', () => {
    const y = rescueGame(2, 4, 12, 'normal', 'amarillo');
    const fy = getSolvencyForecast(y);
    expect(fy.level).toBe('amarillo');
    expect(fy.weeksToCap).toBeGreaterThan(SOLVENCY.redWeeks);
    expect(fy.weeksToCap).toBeLessThanOrEqual(SOLVENCY.yellowWeeks);
    expect(fy.summary).toMatch(/^Al ritmo actual cruzás el tope de deuda en \d+ semanas/);
    const r = rescueGame(2, 4, 12, 'normal', 'rojo');
    const fr = getSolvencyForecast(r);
    expect(fr.level).toBe('rojo');
    expect(fr.weeksToCap).toBeLessThanOrEqual(SOLVENCY.redWeeks);
    expect(fr.minBalance).toBeLessThan(fr.capBalance);
    expect(Number.isFinite(fr.minBalance)).toBe(true);
  });

  it('el receso cuenta: un cruce que solo ocurre en el receso se avisa', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    g.week = 44;
    g.preseason.pricingDone = true;
    const u = userClub(g);
    const cap = -clubDebtCap(u);
    let found = false;
    for (let b = cap + 1_000_000; b >= cap - 1000; b -= 2_000) {
      u.balance = b;
      const f = getSolvencyForecast(g);
      if (f.weeksToCap !== null) {
        expect(f.crossesInRecess).toBe(true);
        expect(f.weeksToCap).toBeGreaterThan(1);
        expect(f.summary).toContain('receso');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('con alerta de administración el aviso es rojo y el texto dice cuántas semanas quedan', () => {
    const g = rescueGame(5, 4);
    const u = userClub(g);
    u.balance = -clubDebtCap(u) - 1000;
    u.adminWeeksLeft = 3;
    const f = getSolvencyForecast(g);
    expect(f.level).toBe('rojo');
    expect(f.weeksToCap).toBe(0);
    expect(f.adminWeeksLeft).toBe(3);
    expect(f.summary).toBe('En alerta: quedan 3 semanas para salir de la zona de administración.');
  });

  it('los intereses, las cuotas de préstamos y la rebaja en curso mueven la proyección', () => {
    const base = rescueGame(6, 4);
    const withLoan = JSON.parse(JSON.stringify(base)) as typeof base;
    userClub(withLoan).loans.push({ principal: 100_000, weekly: 5_000, weeksLeft: 40 });
    expect(getSolvencyForecast(withLoan).minBalance).toBeLessThan(getSolvencyForecast(base).minBalance);
    const withCut = JSON.parse(JSON.stringify(base)) as typeof base;
    const uc = userClub(withCut);
    uc.wageCut = { pct: 0.2, weeksLeft: 8, ids: uc.squad.map((p) => p.id) };
    expect(getSolvencyForecast(withCut).minBalance).toBeGreaterThan(getSolvencyForecast(base).minBalance);
  });

  it('el ítem solvency aparece solo sin alerta de administración', () => {
    const ok = createCareer({ seed: 7, tier: 4 });
    expect(getUrgentDecisions(ok).some((i) => i.kind === 'solvency')).toBe(false);

    const y = rescueGame(7, 4, 12, 'normal', 'amarillo');
    const iy = getUrgentDecisions(y).find((i) => i.kind === 'solvency');
    expect(iy).toBeDefined();
    expect(iy).toMatchObject({ title: 'Riesgo de quiebra', urgency: 'media', detail: getSolvencyForecast(y).summary, weeksLeft: getSolvencyForecast(y).weeksToCap });

    const r = rescueGame(7, 4, 12, 'normal', 'rojo');
    expect(getUrgentDecisions(r).find((i) => i.kind === 'solvency')?.urgency).toBe('alta');

    const u = userClub(r);
    u.adminWeeksLeft = 2;
    const items = getUrgentDecisions(r);
    expect(items.some((i) => i.kind === 'admin')).toBe(true);
    expect(items.some((i) => i.kind === 'solvency')).toBe(false);
  });

  it('casos extremos sin errores ni NaN: hundido último en N6 y rico puntero en N1', () => {
    const sunk = createCareer({ seed: 8, tier: 6 });
    sunk.week = 20;
    sunk.preseason.pricingDone = true;
    setMood(sunk, 'mala');
    userClub(sunk).balance = -clubDebtCap(userClub(sunk)) * 1.5;
    userClub(sunk).approval = 5;
    const fs = getSolvencyForecast(sunk);
    expect(fs.level).toBe('rojo');
    expect(fs.weeksToCap).toBe(0);
    expect(Object.values({ a: fs.minBalance, b: fs.capBalance }).every(Number.isFinite)).toBe(true);
    expect(getRescueOptions(sunk).options.length).toBe(5);

    const rich = createCareer({ seed: 8, tier: 1 });
    rich.week = 20;
    rich.preseason.pricingDone = true;
    setMood(rich, 'buena');
    userClub(rich).balance = 500_000_000;
    userClub(rich).approval = 95;
    const fr = getSolvencyForecast(rich);
    expect(fr.level).toBe('ok');
    expect(Number.isFinite(fr.minBalance)).toBe(true);
    expect(getRescueOptions(rich).open).toBe(false);
  });

  it('forceLevel sirve para los dos niveles en cualquier división', () => {
    for (const tier of [6, 3, 1] as Tier[]) {
      const g = createCareer({ seed: 9, tier });
      g.week = 15;
      g.preseason.pricingDone = true;
      forceLevel(g, 'amarillo');
      expect(getSolvencyForecast(g).level).toBe('amarillo');
      forceLevel(g, 'rojo');
      expect(getSolvencyForecast(g).level).toBe('rojo');
    }
  });
});
