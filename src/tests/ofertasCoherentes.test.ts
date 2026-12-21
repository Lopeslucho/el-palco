/**
 * Bloque 5 · punto 8 — Ofertas coherentes en ligas bajas: un club de división superior solo oferta por quien le sirve,
 * el precio sale del valor en la división del vendedor con un tope, y la IA compra con la misma regla de plantel que
 * el usuario (necesidad + margen de sueldos + máximo técnico, sin tamaño fijo).
 */
import { describe, expect, it } from 'vitest';
import {
  MERCADO_VIVO,
  PLAYERS,
  SQUAD,
  TIERS,
  bidCap,
  buyerHasRoom,
  buyerNeed,
  confirmPricing,
  createCareer,
  generateMarketBids,
  makePlayer,
  servesBuyer,
  userClub,
  valueOf,
  wRef,
  windowEnd,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { aiWageTarget } from '../engine/ai';
import { next } from '../engine/rng';
import { weeklyWages } from '../engine/players';

type Bid = Extract<Decision, { kind: 'bid' }>;

const firstOf = (g: Game, tier: Tier): Club => Object.values(g.clubs).find((c) => !c.isUser && c.tier === tier) as Club;

/** Recorre las semanas de la ventana generando ofertas por el plantel (con `extra` agregados) y devuelve todas. */
function collectBids(seed: number, tier: Tier, extra: (g: Game, u: Club) => void = () => {}): { g: Game; u: Club; bids: Bid[] } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = [];
  extra(g, u);
  const bids: Bid[] = [];
  for (let w = 1; w < windowEnd(1); w++) {
    g.week = w;
    for (const d of generateMarketBids(g, u)) if (d.kind === 'bid') bids.push(d);
    g.decisions = [];
  }
  return { g, u, bids };
}

describe('Un club de arriba solo oferta por jugadores que le sirven (N6–N5)', () => {
  it('un jugador promedio de N6 no le sirve a un club de N4; una estrella cerca del nivel o una promesa, sí', () => {
    const g = createCareer({ seed: 3, tier: 6 });
    const n4 = firstOf(g, 4);
    const avg = makePlayer(g, { tier: 6, ovr: 41, age: 27, pos: 'MED' });
    avg.pot = 41;
    expect(servesBuyer(n4, avg, 6)).toBe(false);
    expect(buyerNeed(n4, avg, undefined, 6).need).toBe(0);
    const near = makePlayer(g, { tier: 6, ovr: TIERS[4].ovrMin - MERCADO_VIVO.bids.aboveMargin, age: 27, pos: 'DEL' });
    expect(servesBuyer(n4, near, 6)).toBe(true);
    const kid = makePlayer(g, { tier: 6, ovr: 40, age: 18, pos: 'DEL' });
    kid.pot = TIERS[4].ovrMin + 4;
    expect(servesBuyer(n4, kid, 6)).toBe(true);
    expect(buyerNeed(n4, kid, undefined, 6).need).toBeGreaterThan(0);
  });

  it('joven sin potencial que llegue a su división, o viejo con potencial, no sirve', () => {
    const g = createCareer({ seed: 4, tier: 5 });
    const n4 = firstOf(g, 4);
    const lowPot = makePlayer(g, { tier: 5, ovr: 40, age: 19, pos: 'DEL' });
    lowPot.pot = TIERS[4].ovrMin - 2;
    expect(servesBuyer(n4, lowPot, 5)).toBe(false);
    const old = makePlayer(g, { tier: 5, ovr: 40, age: MERCADO_VIVO.bids.prospectAge + 1, pos: 'DEL' });
    old.pot = TIERS[4].ovrMin + 6;
    expect(servesBuyer(n4, old, 5)).toBe(false);
  });

  it('los compradores de la misma división del vendedor, y los vendedores con traspasos pagos, no tienen el filtro', () => {
    const g = createCareer({ seed: 5, tier: 5 });
    const weak = makePlayer(g, { tier: 5, ovr: 38, age: 30, pos: 'MED' });
    expect(servesBuyer(firstOf(g, 5), weak, 5)).toBe(true);
    expect(servesBuyer(firstOf(g, 3), weak, 4)).toBe(true);
  });

  it('en la ventana: toda oferta de un club de arriba (N6 y N5) es por un jugador que le sirve', () => {
    let n = 0;
    for (const tier of [6, 5] as Tier[]) {
      for (let seed = 1; seed <= 16; seed++) {
        const { g, u, bids } = collectBids(seed, tier, (gg, uu) => {
          const kid = makePlayer(gg, { tier: uu.tier, ovr: TIERS[uu.tier].ovrMax, age: 18, pos: 'DEL' });
          kid.pot = TIERS[4].ovrMax;
          uu.squad.push(kid);
        });
        for (const d of bids) {
          const buyer = g.clubs[d.bid.clubId] as Club;
          const p = u.squad.find((x) => x.id === d.bid.playerId) as Player;
          n++;
          expect(servesBuyer(buyer, p, tier)).toBe(true);
        }
      }
    }
    expect(n).toBeGreaterThan(0);
  });
});

describe('Precio de las ofertas en N6–N5', () => {
  it('dentro del tope (% del ingreso anual del vendedor y años de sueldo de mercado) y la plata sigue siendo de estrella', () => {
    let n = 0;
    for (const tier of [6, 5] as Tier[]) {
      for (let seed = 1; seed <= 16; seed++) {
        const { u, bids } = collectBids(seed, tier, (g, uu) => {
          const kid = makePlayer(g, { tier: uu.tier, ovr: TIERS[uu.tier].ovrMax, age: 19, pos: 'DEL' });
          kid.pot = TIERS[4].ovrMax;
          uu.squad.push(kid);
        });
        for (const d of bids) {
          const p = u.squad.find((x) => x.id === d.bid.playerId) as Player;
          n++;
          expect(d.bid.amount).toBeLessThanOrEqual(TIERS[tier].annualRevenue * MERCADO_VIVO.bids.revenueCap[tier]! + 1);
          expect(d.bid.amount).toBeLessThanOrEqual(bidCap(u, p) + 1);
          expect(d.bid.amount / (wRef(p.ovr) * 52)).toBeLessThanOrEqual(MERCADO_VIVO.bids.maxWageYears * 1.01);
          // No castiga al que forma buenos jugadores: lo mínimo es una fracción razonable de su valor (o del tope).
          expect(d.bid.amount).toBeGreaterThanOrEqual(Math.min(valueOf(p, u), bidCap(u, p)) * 0.8);
        }
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it('años de sueldo de las ofertas por jugadores que no son promesas: ~0,5–3 (objetivo ~1)', () => {
    const years: number[] = [];
    // Un titular cerca del nivel de N4 (el mínimo menos el margen) en N5: el caso típico de una oferta de arriba.
    for (let seed = 1; seed <= 24; seed++) {
      const { u, bids } = collectBids(seed, 5, (g, uu) => {
        const star = makePlayer(g, { tier: 5, ovr: TIERS[4].ovrMin - MERCADO_VIVO.bids.aboveMargin, age: 26, pos: 'DEL' });
        uu.squad.push(star);
        // Los clubes de N4 tienen un plantel flojo: el jugador sería titular.
        for (const c of Object.values(g.clubs)) if (c.tier === 4) for (const x of c.squad) x.ovr = Math.min(x.ovr, star.ovr - 4);
      });
      for (const d of bids) {
        const p = u.squad.find((x) => x.id === d.bid.playerId) as Player;
        if (d.bid.need !== 'promesa') years.push(d.bid.amount / (p.wage * 52));
      }
    }
    expect(years.length).toBeGreaterThan(0);
    const mean = years.reduce((s, x) => s + x, 0) / years.length;
    // Precios bajados (decisión del usuario, 2026-12-20): antes 2–7 años de sueldo (objetivo 4–6); ahora ~0,5–3 (objetivo ~1),
    // más cerca de las ligas bajas reales, donde casi nunca se paga más de un año de sueldo.
    expect(mean).toBeGreaterThan(0.5);
    expect(mean).toBeLessThan(3);
  });

  it('el tope no existe en divisiones con traspasos pagos y escala con el ingreso del vendedor', () => {
    const g6 = createCareer({ seed: 1, tier: 6 });
    const g4 = createCareer({ seed: 1, tier: 4 });
    const star6 = makePlayer(g6, { tier: 6, ovr: 44, age: 25, pos: 'DEL' });
    expect(bidCap(userClub(g4), star6)).toBe(Infinity);
    const cap = bidCap(userClub(g6), star6);
    expect(cap).toBeLessThanOrEqual(TIERS[6].annualRevenue * MERCADO_VIVO.bids.revenueCap[6]!);
    // Extremo: un fenómeno de N6 sigue siendo un buen negocio (al menos 1 año de su sueldo; antes 2, con los precios viejos).
    expect(cap).toBeGreaterThan(wRef(44) * 52);
  });
});

describe('g.rng: sin cambios de consumo', () => {
  it('generar las ofertas de una semana consume exactamente 1 número de g.rng, haya o no ofertas', () => {
    for (const tier of [6, 4, 2] as Tier[]) {
      const g = createCareer({ seed: 9, tier });
      const u = userClub(g);
      confirmPricing(g);
      g.decisions = [];
      g.week = 2;
      const probe = { ...g.rng };
      next(probe);
      generateMarketBids(g, u);
      expect(g.rng.s).toBe(probe.s);
      // Sin ninguna oferta posible (todos sin caja): el consumo es el mismo.
      for (const c of Object.values(g.clubs)) if (!c.isUser) c.balance = -1;
      const probe2 = { ...g.rng };
      next(probe2);
      expect(generateMarketBids(g, u)).toHaveLength(0);
      expect(g.rng.s).toBe(probe2.s);
    }
  });
});

describe('La IA compra con la misma regla de plantel que el usuario', () => {
  it('con plantel largo (25+) puede comprar si el jugador le sirve y tiene margen de sueldos; sin margen, no', () => {
    const g = createCareer({ seed: 12, tier: 3 });
    const buyer = firstOf(g, 3);
    const p = makePlayer(g, { tier: 3, ovr: TIERS[3].ovrMax + 6, age: 25, pos: 'MED' });
    while (buyer.squad.length < SQUAD.aiBuyMax + 3) buyer.squad.push(makePlayer(g, { pos: 'MED', ovr: 55, age: 25, tier: 3, squad: buyer.squad }));
    expect(buyer.squad.length).toBeGreaterThan(SQUAD.aiBuyMax);
    // Con margen: la masa de sueldos queda muy por debajo de su tope.
    for (const x of buyer.squad) x.wage = 1;
    expect(aiWageTarget(buyer) - weeklyWages(buyer)).toBeGreaterThan(Math.max(p.wage, wRef(p.ovr)));
    expect(buyerHasRoom(buyer, p)).toBe(true);
    // Sin margen: la masa de sueldos ya supera su tope.
    for (const x of buyer.squad) x.wage = Math.round(aiWageTarget(buyer));
    expect(buyerHasRoom(buyer, p)).toBe(false);
  });

  it('el freno técnico es el máximo del plantel (40), igual que el del usuario', () => {
    const g = createCareer({ seed: 13, tier: 3 });
    const buyer = firstOf(g, 3);
    const p = makePlayer(g, { tier: 3, ovr: 70, age: 25, pos: 'DEL' });
    for (const x of buyer.squad) x.wage = 1;
    while (buyer.squad.length < PLAYERS.maxSquad) buyer.squad.push(makePlayer(g, { pos: 'MED', ovr: 55, age: 25, tier: 3, squad: buyer.squad }));
    for (const x of buyer.squad) x.wage = 1;
    expect(buyerHasRoom(buyer, p)).toBe(false);
    buyer.squad.pop();
    expect(buyerHasRoom(buyer, p)).toBe(true);
  });

  it('un club con plantel corto compra como antes (sin chequeo de margen)', () => {
    const g = createCareer({ seed: 14, tier: 3 });
    const buyer = firstOf(g, 3);
    expect(buyer.squad.length).toBeLessThan(SQUAD.aiBuyMax);
    const p = makePlayer(g, { tier: 3, ovr: 70, age: 25, pos: 'DEL' });
    expect(buyerHasRoom(buyer, p)).toBe(true);
  });
});
