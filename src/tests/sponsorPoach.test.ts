/**
 * Bloque 5 · Fase 2 — sponsor que sigue al éxito: condiciones, una por temporada, azar aislado (`soulRng`, nunca
 * `g.rng`), consecuencias exactas y ninguna opción dominante.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  SPONSOR_POACH,
  TIERS,
  advanceWeek,
  applyRelegationClause,
  createCareer,
  effectiveSponsorAnnual,
  getDecisionConsequences,
  maybeSponsorPoach,
  positionOf,
  resolveDecision,
  sponsorBase,
  sponsorPoachOffers,
  sponsorSuccess,
  userClub,
  type Contract,
  type Decision,
  type Game,
  type Tier,
} from '../engine';

type Poach = Extract<Decision, { kind: 'sponsorPoach' }>;

const SPONSOR: Contract = { name: 'Halden Freight', kind: 'high1', annual: 100_000, yearsLeft: 1, bonus: 0, target: null };

/** Partida a mitad de temporada con el usuario en el puesto `pos` (puntos retocados en la tabla) y sponsor actual. */
function setup(seed: number, tier: Tier, pos: number, week = 20): Game {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  u.sponsor = { ...SPONSOR };
  g.week = week;
  g.decisions = [];
  const rows = Object.values(g.tables[tier]);
  rows.forEach((r, i) => {
    r.p = 10;
    r.pts = 100 - i * 3;
  });
  // Pone al usuario en el puesto pedido: puntos justos entre el vecino de arriba y el de abajo.
  const others = rows.filter((r) => r.id !== u.id).sort((a, b) => b.pts - a.pts);
  const me = g.tables[tier][u.id]!;
  me.pts = (others[pos - 2]?.pts ?? 120) - 1;
  if (pos === 1) me.pts = 130;
  u.form = [];
  expect(positionOf(g, u.id)).toBe(pos);
  return g;
}

/** Recorre las semanas 12–30 hasta que aparece la oferta (azar de la semana); null si no apareció. */
function findOffer(g: Game): Poach | null {
  for (let w = SPONSOR_POACH.weeks[0]; w <= SPONSOR_POACH.weeks[1]; w++) {
    g.week = w;
    const d = maybeSponsorPoach(g);
    if (d) return d as Poach;
  }
  return null;
}

/** Primera semilla en la que el azar de la temporada trae la oferta. */
function withOffer(tier: Tier, pos: number): { g: Game; d: Poach } {
  for (let seed = 1; seed < 60; seed++) {
    const g = setup(seed, tier, pos);
    const d = findOffer(g);
    if (d) return { g, d };
  }
  throw new Error('ninguna semilla trajo la oferta');
}

describe('sponsor que sigue al éxito — condiciones', () => {
  it('sin sponsor principal no hay oferta', () => {
    const g = setup(3, 4, 1);
    userClub(g).sponsor = null;
    expect(findOffer(g)).toBeNull();
  });

  it('solo entre las semanas 12 y 30', () => {
    for (const w of [5, 11, 31, 40]) {
      for (let seed = 1; seed < 25; seed++) {
        const g = setup(seed, 4, 1, w);
        g.week = w;
        expect(maybeSponsorPoach(g), `semana ${w}`).toBeNull();
      }
    }
  });

  it('sin éxito (mitad de tabla, sin racha, sin superar lo esperado) no hay oferta', () => {
    for (let seed = 1; seed < 40; seed++) {
      const g = setup(seed, 4, 12);
      userClub(g).expectedRank = 12;
      expect(findOffer(g), `semilla ${seed}`).toBeNull();
    }
  });

  it('se dispara por Top 4, por 3+ puestos mejor que lo esperado o por 4+ victorias seguidas', () => {
    expect(withOffer(4, 3).d.kind).toBe('sponsorPoach');
    const over = (() => {
      for (let seed = 1; seed < 80; seed++) {
        const g = setup(seed, 4, 8);
        userClub(g).expectedRank = 14;
        const d = findOffer(g);
        if (d) return d;
      }
      return null;
    })();
    expect(over).not.toBeNull();
    const streak = (() => {
      for (let seed = 1; seed < 80; seed++) {
        const g = setup(seed, 4, 10);
        const u = userClub(g);
        u.expectedRank = 10;
        u.form = ['G', 'G', 'G', 'G'];
        const d = findOffer(g);
        if (d) return d;
      }
      return null;
    })();
    expect(streak).not.toBeNull();
  });

  it('una sola vez por temporada y no se apila con una pendiente', () => {
    const { g, d } = withOffer(4, 2);
    expect(g.soul.sponsorPoachSeason).toBe(g.season);
    expect(g.decisions.filter((x) => x.kind === 'sponsorPoach')).toHaveLength(1);
    resolveDecision(g, d.id, 'C');
    for (let w = 12; w <= 30; w++) {
      g.week = w;
      expect(maybeSponsorPoach(g)).toBeNull();
    }
    g.season += 1;
    g.soul.sponsorPoachSeason = g.season - 1;
    expect(g.soul.sponsorPoachSeason).not.toBe(g.season);
  });

  it('el azar es de soulRng: g.rng queda intacto y es determinístico', () => {
    const g = setup(5, 4, 1);
    const before = JSON.stringify(g.rng);
    findOffer(g);
    expect(JSON.stringify(g.rng)).toBe(before);
    const a = findOffer(setup(5, 4, 1));
    const b = findOffer(setup(5, 4, 1));
    expect(a?.offer.name).toBe(b?.offer.name);
  });

  it('vence en 2 semanas con C (seguir igual) y trae las tres opciones A, B y C en orden', () => {
    const { g, d } = withOffer(4, 1);
    expect(d.options.map((o) => o.id)).toEqual(['A', 'B', 'C']);
    expect(d.defaultOption).toBe('C');
    expect(d.expires).toBe(Math.min(CALENDAR.playoffFinal, g.week + SPONSOR_POACH.expiresWeeks));
    expect(d.expires).toBeGreaterThanOrEqual(g.week + 1);
    const cur = JSON.stringify(userClub(g).sponsor);
    g.week = d.expires;
    advanceWeek(g, { auto: true });
    expect(g.decisions.some((x) => x.id === d.id)).toBe(false);
    expect(JSON.stringify(userClub(g).sponsor)).toBe(cur);
  });
});

describe('sponsor que sigue al éxito — ofertas y consecuencias exactas', () => {
  it('A paga +25–40 % (más cuanto mejor va) con cláusula de descenso; B iguala +10–15 % fijo por 2 temporadas', () => {
    const lo = setup(7, 4, 10);
    const hi = setup(7, 4, 1);
    const oLo = sponsorPoachOffers(lo, 'Nuevo')!;
    const oHi = sponsorPoachOffers(hi, 'Nuevo')!;
    const base = effectiveSponsorAnnual(hi);
    expect(base).toBe(100_000);
    expect(oHi.offer.annual / base - 1).toBeCloseTo(0.4, 2);
    expect(oLo.offer.annual / base - 1).toBeCloseTo(0.25, 2);
    expect(oHi.counter.annual / base - 1).toBeCloseTo(0.15, 2);
    expect(oLo.counter.annual / base - 1).toBeCloseTo(0.1, 2);
    expect(oHi.offer.annual).toBeGreaterThan(oLo.offer.annual);
    expect(oHi.offer.relegationCut).toBe(0.4);
    expect(oHi.offer.yearsLeft).toBe(2);
    expect(oHi.counter.yearsLeft).toBe(2);
    expect(oHi.counter.relegationCut).toBeUndefined();
    expect(sponsorSuccess(1)).toBe(1);
    expect(sponsorSuccess(SPONSOR_POACH.refRank)).toBe(0);
  });

  it('getDecisionConsequences: annual del contrato de cada opción (0 en C), caja 0 y textos con números', () => {
    const { g, d } = withOffer(4, 1);
    const r = getDecisionConsequences(g, d.id)!;
    const byId = Object.fromEntries(r.options.map((o) => [o.id, o]));
    expect(byId.A!.annual).toBe(d.offer.annual);
    expect(byId.B!.annual).toBe(d.counter!.annual);
    expect(byId.C!.annual).toBe(0);
    for (const o of r.options) {
      expect(o.cash).toBe(0);
      expect(o.reaction.length).toBeGreaterThan(10);
    }
    expect(byId.A!.reaction).toContain('40 %');
    for (const o of d.options) expect(o.consequence).toMatch(/£|sin cambios/);
  });

  it('resolver: A cambia el contrato (con cláusula), B extiende, C no toca nada', () => {
    for (const [opt, check] of [
      ['A', (g: Game, d: Poach) => expect(userClub(g).sponsor).toMatchObject({ name: d.offer.name, annual: d.offer.annual, relegationCut: 0.4, yearsLeft: 2 })],
      ['B', (g: Game, d: Poach) => expect(userClub(g).sponsor).toMatchObject({ name: SPONSOR.name, annual: d.counter!.annual, yearsLeft: 2 })],
      ['C', (g: Game) => expect(userClub(g).sponsor).toMatchObject(SPONSOR)],
    ] as const) {
      const { g, d } = withOffer(4, 1);
      const msg = resolveDecision(g, d.id, opt);
      expect(msg.length).toBeGreaterThan(5);
      check(g, d);
      expect(g.decisions.some((x) => x.id === d.id)).toBe(false);
    }
  });

  it('la cláusula de descenso recorta 40 % una sola vez', () => {
    const { g, d } = withOffer(4, 1);
    resolveDecision(g, d.id, 'A');
    const annual = userClub(g).sponsor!.annual;
    const cut = applyRelegationClause(g, g.userId);
    expect(cut).toBeGreaterThan(0);
    expect(userClub(g).sponsor!.annual).toBe(annual - cut);
    expect(userClub(g).sponsor!.annual / annual).toBeCloseTo(0.6, 2);
    expect(applyRelegationClause(g, g.userId)).toBe(0);
  });
});

describe('sponsor que sigue al éxito — ninguna opción domina', () => {
  /** Ingreso de sponsor en las 2 temporadas siguientes según cómo termina la temporada (el contrato más corto se renegocia con la división nueva). */
  function value(g: Game, d: Poach, opt: 'A' | 'B' | 'C', scenario: 'sigue' | 'asciende' | 'desciende'): number {
    const u = userClub(g);
    const tier = u.tier;
    const market = scenario === 'asciende' && tier > 1 ? sponsorBase((tier - 1) as Tier) / sponsorBase(tier) : scenario === 'desciende' && tier < 6 ? sponsorBase((tier + 1) as Tier) / sponsorBase(tier) : 1;
    const cur = u.sponsor!;
    if (opt === 'A') return d.offer.annual + d.offer.annual * (scenario === 'desciende' ? 1 - (d.offer.relegationCut ?? 0) : 1);
    if (opt === 'B') return 2 * d.counter!.annual;
    // C: el contrato actual vale su plazo; después se renegocia al valor de la división en que se juegue.
    let v = 0;
    for (let k = 0; k < 2; k++) v += k < cur.yearsLeft ? cur.annual : cur.annual * market;
    return v;
  }

  it('A gana si el club sigue arriba, B si desciende, C si asciende: nadie es mejor en todos los casos', () => {
    for (const tier of [6, 4, 2] as const) {
      const { g, d } = withOffer(tier, 1);
      const scenarios = ['sigue', 'asciende', 'desciende'] as const;
      const best = (s: (typeof scenarios)[number]): string =>
        (['A', 'B', 'C'] as const).reduce((acc, o) => (value(g, d, o, s) > value(g, d, acc, s) ? o : acc), 'C' as 'A' | 'B' | 'C');
      expect(best('sigue'), `N${tier} sigue`).toBe('A');
      expect(best('desciende'), `N${tier} desciende`).toBe('B');
      if (tier > 1) expect(best('asciende'), `N${tier} asciende`).toBe('C');
      const winners = new Set(scenarios.map(best));
      expect(winners.size).toBeGreaterThanOrEqual(2);
      for (const o of ['A', 'B', 'C'] as const) {
        const dominant = scenarios.every((s) => (['A', 'B', 'C'] as const).every((p) => value(g, d, o, s) >= value(g, d, p, s)));
        expect(dominant, `N${tier} ${o} no debe dominar`).toBe(false);
      }
    }
  });

  it('ninguna opción rompe la tabla de divisiones: los montos salen de la división del club', () => {
    const { g, d } = withOffer(2, 1);
    expect(d.offer.annual).toBeLessThan(TIERS[2].annualRevenue);
    expect(userClub(g).tier).toBe(2);
  });
});
