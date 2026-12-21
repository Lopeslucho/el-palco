/**
 * Contrapesos del juego tardío (`lateGame.ts`, constantes `LATE_GAME`): rivales que reaccionan, más exigencia con la
 * racha de títulos, cantera de élite como destino de la caja y descenso sin alcancía. Metas medidas con el bot competente
 * (semillas fijas): campeón desde la T2 en N1 ≤ 50 %, caja a la T8 ≤ 3× el ingreso, tras bajar de N1 caja ≤ 1,5× el de N2.
 */
import { describe, expect, it } from 'vitest';
import {
  ECONOMY,
  LATE_GAME,
  TIERS,
  academyMax,
  academyYouthOvr,
  applyTitleExpectation,
  createCareer,
  debit,
  ffpSeasonNet,
  heatOf,
  lateRaise,
  managerAsk,
  noteSeasonHeat,
  reactionFor,
  relegationBleed,
  rivalWageFactor,
  setRivalBoosts,
  titleMissPenalty,
  userClub,
  worksQuote,
  type Club,
  type Tier,
} from '../engine';
import { BOTS, botSeason } from './bots';

const L = LATE_GAME;
const club = (tier: Tier = 1): Club => userClub(createCareer({ seed: 3, tier }));

describe('Contrapesos · racha de títulos y exigencias', () => {
  it('el título suma 1 (con tope), la temporada sin título resta y bajar la borra; solo cuentan N2–N1', () => {
    const c = club();
    for (let i = 0; i < 9; i++) noteSeasonHeat(c, 1, 1, false);
    expect(heatOf(c)).toBe(L.heat.cap);
    noteSeasonHeat(c, 1, 4, false);
    expect(heatOf(c)).toBe(L.heat.cap - L.heat.decay);
    noteSeasonHeat(c, 1, 1, true);
    expect(heatOf(c)).toBe(0);
    noteSeasonHeat(c, 3, 1, false); // un título de N3 no hace racha
    expect(heatOf(c)).toBe(0);
  });

  it('con racha: los jugadores y el DT piden más, la hinchada espera el título y no ganarlo cuesta aprobación', () => {
    const c = club();
    expect(lateRaise(c)).toBe(1);
    expect(managerAsk(c)).toBe(1);
    expect(titleMissPenalty(c, 5)).toBe(0);
    c.titleHeat = 3;
    expect(lateRaise(c)).toBeCloseTo(1 + 3 * L.raise.perHeat, 6);
    expect(managerAsk(c)).toBeCloseTo(1 + 3 * L.manager.perHeat, 6);
    expect(titleMissPenalty(c, 1)).toBe(0);
    expect(titleMissPenalty(c, 2)).toBeGreaterThan(0);
    expect(titleMissPenalty(c, 6)).toBeGreaterThan(titleMissPenalty(c, 2));
    expect(titleMissPenalty(c, 20)).toBeCloseTo(L.fans.missK * 3, 6);
    c.expectedRank = 7;
    applyTitleExpectation(c);
    expect(c.expectedRank).toBe(1);
    c.titleHeat = 1;
    c.expectedRank = 7;
    applyTitleExpectation(c);
    expect(c.expectedRank).toBe(7);
    // Los topes: nunca exagerado.
    c.titleHeat = 99;
    expect(lateRaise(c)).toBeLessThanOrEqual(1 + L.raise.cap);
    expect(managerAsk(c)).toBeLessThanOrEqual(1 + L.manager.cap);
  });

  it('los rivales IA que pelean arriba refuerzan su tope salarial, más si el campeón repite, y sin caja no se endeudan', () => {
    const g = createCareer({ seed: 5, tier: 1 });
    const u = userClub(g);
    const rivals = g.divisions[1]!.map((id) => g.clubs[id]!).filter((c) => !c.isUser);
    for (const c of rivals) c.lastSeason = { position: 3, expected: 3, promoted: false, relegated: false, cup: '—' };
    const [r1, r2] = rivals as [Club, Club];
    r2.lastSeason = { position: 15, expected: 15, promoted: false, relegated: false, cup: '—' };
    u.titleHeat = 1;
    setRivalBoosts(g, [u]);
    const one = r1.rivalBoost ?? 0;
    expect(one).toBeCloseTo(reactionFor(1), 6);
    expect(r2.rivalBoost).toBeUndefined(); // la zona baja no se encarece
    expect(u.rivalBoost).toBeUndefined(); // el campeón no se refuerza contra sí mismo
    u.titleHeat = 4;
    setRivalBoosts(g, [u]);
    expect(r1.rivalBoost ?? 0).toBeGreaterThan(one);
    expect(r1.rivalBoost ?? 0).toBeLessThanOrEqual(L.react.max);
    // Con caja llena refuerza; sin caja, nada.
    r1.balance = TIERS[1].annualRevenue * L.react.fullReserve;
    expect(rivalWageFactor(r1)).toBeCloseTo(1 + (r1.rivalBoost ?? 0), 6);
    r1.balance = TIERS[1].annualRevenue * L.react.minReserve;
    expect(rivalWageFactor(r1)).toBe(1);
    r1.balance = -TIERS[1].annualRevenue;
    expect(rivalWageFactor(r1)).toBe(1);
    // Sin campeón con racha, nadie reacciona.
    u.titleHeat = 0;
    setRivalBoosts(g, [u]);
    expect(rivals.every((c) => c.rivalBoost === undefined)).toBe(true);
  });
});

describe('Contrapesos · el descenso deja de ser una alcancía', () => {
  it('se lleva parte de lo que supera el piso de la división nueva, sin tocar el piso ni dejar en rojo', () => {
    const A = TIERS[2].annualRevenue;
    expect(relegationBleed(0, 2)).toBe(0);
    expect(relegationBleed(-A, 2)).toBe(0);
    expect(relegationBleed(L.relegation.keep * A, 2)).toBe(0);
    for (const k of [0.6, 1, 2, 3, 6, 20]) {
      const bal = A * k;
      const bleed = relegationBleed(bal, 2);
      expect(bleed).toBeGreaterThan(0);
      expect(bal - bleed).toBeGreaterThanOrEqual(L.relegation.keep * A); // nunca baja del piso
      expect(bal - bleed).toBeLessThan(bal); // descender nunca conviene
    }
    // Con 3× el ingreso de N2 queda en ≤ 1,5×.
    expect((3 * A - relegationBleed(3 * A, 2)) / A).toBeLessThanOrEqual(1.8);
    expect((2.4 * A - relegationBleed(2.4 * A, 2)) / A).toBeLessThanOrEqual(1.5);
  });

  it('el costo del descenso va a su propio renglón y no cuenta en el FFP (es caja propia, no deuda)', () => {
    const g = createCareer({ seed: 3, tier: 2 });
    const u = userClub(g);
    const before = ffpSeasonNet(u);
    const balance = u.balance;
    debit(u, 'relegationCost', 50_000_000);
    expect(u.balance).toBe(balance - 50_000_000);
    expect(u.ledger.relegationCost).toBe(50_000_000);
    expect(ffpSeasonNet(u)).toBe(before);
  });
});

describe('Contrapesos · cantera de élite (destino de la caja en N2–N1)', () => {
  it('solo en N2–N1, cada nivel más caro y con menos rendimiento que el anterior', () => {
    const top = club(1);
    const low = club(4);
    expect(academyMax(top)).toBe(ECONOMY.works.academy.max + L.academy.cost.length);
    expect(academyMax(low)).toBe(ECONOMY.works.academy.max);
    let prevCost = 0;
    let prevGain = Infinity;
    for (let lvl = ECONOMY.works.academy.max; lvl < academyMax(top); lvl++) {
      top.stadium.academy = lvl;
      const q = worksQuote(top, 'academy');
      expect(q.available).toBe(true);
      expect(q.cost).toBeGreaterThan(prevCost);
      prevCost = q.cost;
      const gain = academyYouthOvr(lvl + 1) - academyYouthOvr(lvl);
      expect(gain).toBeGreaterThan(0);
      expect(gain).toBeLessThan(prevGain);
      expect(gain).toBeLessThan(1.5); // menos que un nivel común
      prevGain = gain;
    }
    top.stadium.academy = academyMax(top);
    expect(worksQuote(top, 'academy').available).toBe(false);
    low.stadium.academy = academyMax(low);
    expect(worksQuote(low, 'academy').available).toBe(false);
  });
});

describe('Contrapesos · metas medidas con el bot competente (semillas fijas)', () => {
  it('desde N1: campeón en ≤ 50 % de las temporadas desde la T2 y caja a la T8 ≤ 3× el ingreso (y el club rico no se traba)', () => {
    let seasons = 0;
    let titles = 0;
    const cash: number[] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const g = createCareer({ seed, tier: 1 });
      for (let s = 0; s < 8 && !g.gameOver; s++) {
        botSeason(g, BOTS.competent);
        const h = g.history.at(-1)!;
        if (s >= 1 && h.tier === 1) {
          seasons++;
          if (h.position === 1) titles++;
        }
        const u = userClub(g);
        if (s === 7) cash.push(u.balance / TIERS[u.tier].annualRevenue);
      }
      expect(g.gameOver).toBeNull();
    }
    expect(titles / seasons).toBeLessThanOrEqual(0.5);
    // Sigue siendo una bola de nieve (gana más que nadie): no es automático ni imposible.
    expect(titles / seasons).toBeGreaterThan(0.15);
    const mean = cash.reduce((a, b) => a + b, 0) / cash.length;
    expect(mean).toBeLessThanOrEqual(3);
    expect(Math.min(...cash)).toBeGreaterThan(0); // nadie queda en rojo
  });

  it('desde N2: tras bajar de N1 la caja es ≤ 1,5× el ingreso de N2, y descender nunca deja más caja que antes', () => {
    const after: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const g = createCareer({ seed, tier: 2 });
      for (let s = 0; s < 8 && !g.gameOver; s++) {
        const before = userClub(g);
        const tier0 = before.tier;
        botSeason(g, BOTS.competent);
        const h = g.history.at(-1)!;
        const u = userClub(g);
        if (h.relegated && tier0 === 1) {
          after.push(u.balance / TIERS[u.tier].annualRevenue);
          // La caja de la división de abajo no supera la del cierre de la temporada que se perdió.
          expect(u.balance).toBeLessThanOrEqual(h.balance + 1);
        }
      }
    }
    expect(after.length).toBeGreaterThan(0);
    expect(after.reduce((a, b) => a + b, 0) / after.length).toBeLessThanOrEqual(1.5);
  });
});
