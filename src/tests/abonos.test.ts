/**
 * Elasticidad del descuento de abonos (Taquilla). Los abonos responden solo a su precio efectivo p·(1−d) con una curva
 * propia (`SEASON_TICKET_CURVE`: núcleo duro + abonado por conveniencia) y los abonados de más o de menos frente al
 * descuento estándar mueven la asistencia de liga (fidelidad). Con el abono estándar (p = 1, d = 10 %) nada cambia.
 */
import { describe, expect, it } from 'vitest';
import {
  ECONOMY,
  OCCUPANCY_SCENARIOS,
  TIERS,
  TIER_LIST,
  approvalBand,
  createCareer,
  elasticity,
  getPricingSimulation,
  leagueDemand,
  seasonTicketConversion,
  seasonTicketHolders,
  userClub,
  type Club,
  type Tier,
} from '../engine';

const log = (s: string): void => console.log(s);
const DISCOUNTS = [0, 0.1, 0.2, 0.25] as const;
/**
 * Umbral de «caída significativa» de abonados al pasar de 10 % a 0 %: 25 %, el piso del rango buscado (25–40 %).
 * Con la fidelidad de 0,3 y la parte de la entrada en el gasto por asistente (≤ 0,73 en todas las divisiones),
 * el 10 % deja más caja en la temporada que el 0 % solo si el 0 % pierde más de ~24 % de abonados.
 */
const MIN_DROP_AT_ZERO = 0.25;

/** Abonados, caja de abonos de hoy y caja de la temporada (abonos + 19 partidos de liga de local) por descuento, con p = 1. */
function byDiscount(tier: Tier, seed: number) {
  const g = createCareer({ seed, tier });
  return DISCOUNTS.map((d) => {
    const s = getPricingSimulation(g, 1, d);
    return { d, holders: s.seasonTicketHolders, cash: s.seasonTicketCash, season: s.seasonProjection, attendance: s.attendance };
  });
}

describe('Abonos — curva de conversión por descuento', () => {
  it('N6 (la partida de la queja: 164 vs 158 abonados): tabla 0 / 10 / 20 / 25 %', () => {
    const rows = byDiscount(6, 2);
    for (const r of rows)
      log(
        `(abonos N6) d ${Math.round(100 * r.d)} %: ${r.holders} abonados · caja de abonos ${Math.round(r.cash)} · asistencia ${r.attendance} · temporada ${Math.round(r.season)}`,
      );
    const [zero, ten] = rows;
    // El estándar no cambia: siguen siendo los 164 abonados de la queja.
    expect(ten?.holders).toBe(164);
    // Sin descuento ya no entrega más caja en mano que el 10 %.
    expect(zero?.cash ?? 0).toBeLessThan(ten?.cash ?? 0);
  });

  it('monotonía: más descuento, más abonados (0 < 10 < 20 < 25 %) en las 6 divisiones', () => {
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const h = byDiscount(tier, seed).map((r) => r.holders);
        for (let i = 1; i < h.length; i++) expect(h[i] ?? 0).toBeGreaterThan(h[i - 1] ?? 0);
      }
    }
    // La curva es estrictamente decreciente en el precio efectivo del abono en todo el rango posible.
    const lo = ECONOMY.priceMin * (1 - ECONOMY.discountMax);
    let prev = Infinity;
    for (let x = lo; x <= ECONOMY.priceMax + 1e-9; x += 0.005) {
      const c = seasonTicketConversion(x);
      expect(c).toBeGreaterThan(0);
      expect(c).toBeLessThan(prev);
      prev = c;
    }
  });

  it(`0 % reduce los abonados al menos ${Math.round(100 * MIN_DROP_AT_ZERO)} % frente al 10 %`, () => {
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const [zero, ten] = byDiscount(tier, seed);
        const drop = 1 - (zero?.holders ?? 0) / (ten?.holders ?? 1);
        if (seed === 1) log(`(abonos) ${TIERS[tier].code}: 0 % deja ${(100 * drop).toFixed(1)} % menos abonados que el 10 %`);
        expect(drop).toBeGreaterThanOrEqual(MIN_DROP_AT_ZERO);
      }
    }
  });

  it('rendimientos decrecientes: 20→25 % y 10→20 % suman menos abonados que 0→10 %', () => {
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const [h0, h10, h20, h25] = byDiscount(tier, seed).map((r) => r.holders) as [number, number, number, number];
        expect(h25 - h20).toBeLessThan(h10 - h0);
        expect(h20 - h10).toBeLessThan(h10 - h0);
      }
    }
  });
});

describe('Abonos — caja de la temporada y anti-exploit', () => {
  it('0 % deja de ser dominante: el 10 % deja más caja en la temporada; 25 % tampoco es el nuevo exploit', () => {
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const [zero, ten, twenty, max] = byDiscount(tier, seed);
        if (!zero || !ten || !twenty || !max) throw new Error('faltan descuentos');
        if (seed === 1)
          log(
            `(abonos) ${TIERS[tier].code} temporada: 0 % ${Math.round(zero.season)} · 10 % ${Math.round(ten.season)} · 20 % ${Math.round(twenty.season)} · 25 % ${Math.round(max.season)}`,
          );
        expect(ten.season).toBeGreaterThan(zero.season);
        expect(ten.season).toBeGreaterThan(max.season);
        // El 25 % tampoco deja más caja en mano que el 10 %.
        expect(max.cash).toBeLessThan(ten.cash);
      }
    }
  });

  it('precio efectivo, nunca d aislado: mismo p·(1−d), mismos abonados; p = 1,5 y d = 25 % rinde menos que el estándar', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    const u = userClub(g);
    // p = 1 sin descuento y p = 1,25 con 20 %: el abono cuesta lo mismo (1,00x), así que convierte igual.
    expect(getPricingSimulation(g, 1, 0).seasonTicketHolders).toBe(getPricingSimulation(g, 1.25, 0.2).seasonTicketHolders);
    const exploit = getPricingSimulation(g, 1.5, 0.25);
    const standard = getPricingSimulation(g, 1, 0.1);
    log(`(abonos) N4 exploit p 1,5 / d 25 %: ${exploit.seasonTicketHolders} abonados, temporada ${Math.round(exploit.seasonProjection)} vs ${Math.round(standard.seasonProjection)}`);
    expect(exploit.seasonProjection).toBeLessThan(standard.seasonProjection);
    expect(exploit.seasonTicketHolders).toBeLessThan(standard.seasonTicketHolders);
    // El selector simula sobre una copia: el club sigue con el precio estándar.
    expect(u.pricing).toEqual({ p: ECONOMY.defaultPrice, d: ECONOMY.defaultDiscount });
  });

  it('con el abono estándar nada cambia: mismos abonados y misma demanda que la fórmula anterior (IA y anclas exactas)', () => {
    for (const tier of TIER_LIST) {
      const u = userClub(createCareer({ seed: 3, tier }));
      for (const p of [0.7, 1, 1.3]) {
        for (const sc of Object.values(OCCUPANCY_SCENARIOS)) {
          const club: Club = { ...u, approval: sc.approval, pricing: { p, d: ECONOMY.defaultDiscount } };
          const pst = p * (1 - ECONOMY.defaultDiscount);
          const band = approvalBand(club.approval);
          // Fórmula anterior: hinchada × 0,40 × E(p·(1−d)) × aprobación. Con p = 1 es exacta (el estándar de la IA).
          const old = Math.round(Math.min(club.fanbase * ECONOMY.seasonTicketShare * elasticity(pst) * band.seasonTickets, club.stadium.capacity * ECONOMY.seasonTicketCapShare));
          if (p === 1) expect(seasonTicketHolders(club)).toBe(old);
          const holders = seasonTicketHolders(club);
          expect(leagueDemand({ ...club, seasonTickets: holders })).toBe(club.fanbase * elasticity(p) * band.attendance);
        }
      }
    }
  });
});
