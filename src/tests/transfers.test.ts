/**
 * Invariantes de mercado y reglas especiales: 6 (arbitraje vs £0), 7 (lowball castigado)
 * y 9 (penales finitos, curso del DT, cambio de estilo y Game Over al descender de N6).
 */
import { describe, expect, it } from 'vitest';
import {
  MANAGER,
  TIERS,
  advanceWeek,
  courseCost,
  createCareer,
  penaltyShootout,
  createRng,
  requestStyleChange,
  sendManagerToCourse,
  tacticDelta,
  userClub,
  wRef,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botSeason, netWorth, type BotPolicy } from './bots';

const log = (s: string): void => console.log(s);

function play(seed: number, tier: Tier, bot: BotPolicy, seasons: number): Game {
  const g = createCareer({ seed, tier });
  for (let s = 0; s < seasons && !g.gameOver; s++) botSeason(g, bot);
  return g;
}

describe('Invariante 6 — arbitraje supera al presupuesto £0 en N4–N2', () => {
  it('más patrimonio neto y más ascensos', () => {
    let nwArb = 0;
    let nwZero = 0;
    let upArb = 0;
    let upZero = 0;
    for (const tier of [4, 3, 2] as Tier[]) {
      // 12 semillas (antes 4, y antes 2): con 4 el ruido de trayectoria daba vuelta la comparación de ascensos
      // (medido 2026-12-20 con 24 semillas: el arbitraje sigue arriba, +9 ascensos y +37 % de patrimonio).
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
        const a = play(seed, tier, BOTS.arbitrage, 6);
        const z = play(seed, tier, BOTS.zero, 6);
        const rev = TIERS[tier].annualRevenue;
        nwArb += netWorth(a) / rev;
        nwZero += netWorth(z) / rev;
        upArb += userClub(a).stats.promotions;
        upZero += userClub(z).stats.promotions;
        log(
          `Inv6 ${TIERS[tier].code} seed ${seed}: patrimonio/ingreso ${(netWorth(a) / rev).toFixed(2)} vs ${(netWorth(z) / rev).toFixed(2)} · ascensos ${userClub(a).stats.promotions} vs ${userClub(z).stats.promotions}`,
        );
      }
    }
    log(`Inv6 total: patrimonio ${nwArb.toFixed(2)} vs ${nwZero.toFixed(2)} · ascensos ${upArb} vs ${upZero}`);
    expect(nwArb).toBeGreaterThan(nwZero);
    expect(upArb).toBeGreaterThan(upZero);
  });
});

describe('Invariante 7 — lowball (65 % de W_ref) castigado', () => {
  it('dispara el tope de moral, el contagio y una caída de puntos de al menos 12 %', () => {
    // Mismo plantel y misma división: uno cobra 65 % de W_ref (presidente lowball), el otro 100 %.
    let ptsLow = 0;
    let ptsFair = 0;
    let capped = 0;
    let contagions = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const season = (share: number, bot: BotPolicy) => {
        const g = createCareer({ seed, tier: 4 });
        for (const p of userClub(g).squad) p.wage = Math.round(wRef(p.ovr) * share);
        botSeason(g, bot);
        return { g, pts: g.history[0]?.points ?? 0 };
      };
      const low = season(0.65, BOTS.lowball);
      const fair = season(1, BOTS.fair);
      ptsLow += low.pts;
      ptsFair += fair.pts;
      capped += userClub(low.g).stats.underpaidCapped;
      contagions += userClub(low.g).stats.contagions;
      log(
        `Inv7 seed ${seed}: puntos ${low.pts} vs ${fair.pts} · topes de moral ${userClub(low.g).stats.underpaidCapped} vs ${userClub(fair.g).stats.underpaidCapped} · contagios ${userClub(low.g).stats.contagions} vs ${userClub(fair.g).stats.contagions}`,
      );
    }
    const drop = 1 - ptsLow / ptsFair;
    log(`Inv7 total: caída de puntos ${(100 * drop).toFixed(1)} % · topes ${capped} · contagios ${contagions}`);
    expect(capped).toBeGreaterThan(0);
    expect(contagions).toBeGreaterThan(0);
    expect(drop).toBeGreaterThanOrEqual(0.12);
  });
});

describe('Invariante 9 — reglas especiales', () => {
  it('los penales siempre terminan con un ganador y sin bucles infinitos', () => {
    const rng = createRng(12345);
    let maxRounds = 0;
    for (let i = 0; i < 20_000; i++) {
      const side = { base: 60, morale: 55, keeper: 60, total: 60 };
      // Casos extremos: arqueros perfectos y pateadores pésimos fuerzan la muerte súbita.
      const extreme = i % 2 === 0;
      const h = extreme ? { base: 1, morale: 0, keeper: 99, total: 61 } : side;
      const a = extreme ? { base: 1, morale: 0, keeper: 99, total: 60 } : { ...side, keeper: 40 + (i % 50) };
      const r = penaltyShootout(rng, h, a);
      expect(r.home).not.toBe(r.away);
      expect(r.homeWins).toBe(r.home > r.away);
      maxRounds = Math.max(maxRounds, r.rounds);
    }
    log(`Inv9 penales: 20.000 tandas, máximo ${maxRounds} rondas`);
    expect(maxRounds).toBeLessThanOrEqual(40);
  });

  it('el curso del DT cobra ~2 % del ingreso, termina en 1–2 semanas, suma +1..2 y es uno por temporada', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    const u = userClub(g);
    u.manager.pot = 99;
    const before = { bal: u.balance, C: u.manager.C, M: u.manager.M, S: u.manager.S };
    const cost = courseCost(u);
    expect(cost / TIERS[4].annualRevenue).toBeCloseTo(0.02, 6);
    expect(sendManagerToCourse(g).ok).toBe(true);
    expect(u.balance).toBeCloseTo(before.bal - cost, 6);
    // Capacitación diferida: se paga al inscribirlo y la mejora llega al completarla (1–2 semanas).
    const weeks = u.manager.course?.weeksLeft ?? 0;
    expect(weeks).toBeGreaterThanOrEqual(1);
    expect(weeks).toBeLessThanOrEqual(2);
    expect([u.manager.C, u.manager.M, u.manager.S]).toEqual([before.C, before.M, before.S]);
    expect(sendManagerToCourse(g).ok).toBe(false);
    for (let i = 0; i < weeks; i++) advanceWeek(g);
    expect(u.manager.course).toBeUndefined();
    for (const k of ['C', 'M', 'S'] as const) {
      const gain = u.manager[k] - before[k];
      expect(gain).toBeGreaterThanOrEqual(MANAGER.courseGain[0]);
      expect(gain).toBeLessThanOrEqual(MANAGER.courseGain[1]);
    }
    expect(sendManagerToCourse(g).ok).toBe(false);
    log(`Inv9 curso: costo ${Math.round(cost)} (${((100 * cost) / TIERS[4].annualRevenue).toFixed(1)} %), C ${before.C}→${u.manager.C}`);
  });

  it('el cambio de estilo cuesta −10 de confianza y −1.0 táctico durante 6 partidos', () => {
    const g = createCareer({ seed: 5 });
    const u = userClub(g);
    u.manager.confidence = 60;
    const t0 = tacticDelta(u, null);
    const target = u.manager.style === 'Posesión' ? 'Directo' : 'Posesión';
    expect(requestStyleChange(g, target).ok).toBe(true);
    expect(u.manager.confidence).toBe(50);
    expect(u.manager.styleAdaptLeft).toBe(MANAGER.styleAdaptMatches);
    expect(MANAGER.styleAdaptMatches).toBe(6);
    expect(tacticDelta(u, null)).toBeCloseTo(Math.max(-2, t0 - 1), 6);
    log(`Inv9 estilo: confianza 60→${u.manager.confidence}, táctica ${t0.toFixed(2)}→${tacticDelta(u, null).toFixed(2)}`);
  });

  it('descender de N6 es Game Over', () => {
    const g = createCareer({ seed: 6, squadOvr: 20 });
    botSeason(g, BOTS.fair);
    const h = g.history.at(-1);
    log(`Inv9 descenso N6: puesto ${h?.position}, game over: ${g.gameOver?.reason ?? 'no'}`);
    expect(h?.position).toBeGreaterThanOrEqual(18);
    expect(g.gameOver).not.toBeNull();
  });
});
