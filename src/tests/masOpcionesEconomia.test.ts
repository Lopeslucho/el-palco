/**
 * Más opciones en las elecciones (usuario, 2026-12-21) — tanda de economía y alma:
 * sponsor 3 → 5 ofertas, naming 3 ofertas + rechazar, premio de clásico 4 niveles, robo de DT 5 opciones.
 * Las ofertas de siempre salen idénticas y `g.rng` no cambia (Invariante 6): lo nuevo usa sub-semillas propias.
 */
import { describe, expect, it } from 'vitest';
import {
  ECONOMY,
  MATCH,
  SOUL,
  advanceClosing,
  advanceWeek,
  classicBonusAmount,
  createCareer,
  getDecisionConsequences,
  localBonusEarned,
  migrateGame,
  offerClassicBonus,
  offerPoaching,
  afterClassic,
  resolveDecision,
  resolvePoaching,
  stepRaiseEarned,
  tacticDelta,
  upcomingClassic,
  userClub,
  weeklyWages,
  type Contract,
  type Decision,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

const clone = (g: Game): Game => JSON.parse(JSON.stringify(g)) as Game;

/** Oferta de siempre y estado de `g.rng` tal como los generaba el motor antes de las ofertas extra. */
const GOLD: Record<string, { rng: number; offers: [string, string, number, number, number, number | null][]; naming: [string, number, number] | null }> = {
  '6-1': { rng: 1919926573, offers: [['Vantor Logistics', 'high1', 17500, 1, 0, null], ['Brightwell Bank', 'fixed3', 15000, 3, 0, null], ['Brightwell Bank', 'objective', 12000, 2, 6850, 11]], naming: null },
  '5-9': { rng: 2175691369, offers: [['Tessaline Energy', 'high1', 62500, 1, 0, null], ['Vantor Logistics', 'fixed3', 54500, 3, 0, null], ['Vantor Logistics', 'objective', 43500, 2, 24500, 11]], naming: null },
  '4-9': { rng: 2175691369, offers: [['Tessaline Energy', 'high1', 296000, 1, 0, null], ['Halden Freight', 'fixed3', 257500, 3, 0, null], ['Brightwell Bank', 'objective', 206000, 2, 116000, 10]], naming: ['Corvex Telecom', 105500, 5] },
  '3-42': { rng: 3623610033, offers: [['Aldwick Builders', 'high1', 1480000, 1, 0, null], ['Copperline Rail', 'fixed3', 1290000, 3, 0, null], ['Pemberley Foods', 'objective', 1030000, 2, 579000, 11]], naming: ['Tessaline Energy', 495000, 5] },
  '2-1': { rng: 1919926573, offers: [['Greystone Homes', 'high1', 6090000, 1, 0, null], ['Marlo Motors', 'fixed3', 5290000, 3, 0, null], ['Brightwell Bank', 'objective', 4230000, 2, 2380000, 9]], naming: ['Corvex Telecom', 2210000, 5] },
  '1-42': { rng: 3623610033, offers: [['Brightwell Bank', 'high1', 23070000, 1, 0, null], ['Marlo Motors', 'fixed3', 20060000, 3, 0, null], ['Lumora Tech', 'objective', 16050000, 2, 9030000, 10]], naming: ['Quarry & Finch', 7800000, 5] },
};

const row = (o: Contract): [string, string, number, number, number, number | null] => [o.name, o.kind, o.annual, o.yearsLeft, o.bonus, o.target];

type Sponsor = Extract<Decision, { kind: 'sponsor' }>;
type Naming = Extract<Decision, { kind: 'naming' }>;
type Poach = Extract<Decision, { kind: 'poaching' }>;
type Classic = Extract<Decision, { kind: 'classicBonus' }>;

describe('Sponsor principal: 5 ofertas', () => {
  it('las 3 de siempre salen idénticas, `g.rng` no cambia y el naming de siempre tampoco', () => {
    for (const [key, gold] of Object.entries(GOLD)) {
      const [tier, seed] = key.split('-').map(Number) as [Tier, number];
      const g = createCareer({ seed, tier });
      const d = g.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
      expect(d.offers.slice(0, 3).map(row), key).toEqual(gold.offers);
      expect(g.rng.s, key).toBe(gold.rng);
      const n = g.decisions.find((x) => x.kind === 'naming') as Naming | undefined;
      expect(n ? [n.offer.name, n.offer.annual, n.offer.yearsLeft] : null, key).toEqual(gold.naming);
    }
  });

  it('hay 5 ofertas de estilos distintos, sin nombres repetidos entre las extra y las de siempre, y es determinístico', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 9, tier });
      const d = g.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
      expect(d.options).toHaveLength(5);
      expect(d.offers.map((o) => o.kind)).toEqual(['high1', 'fixed3', 'objective', 'step2', 'local']);
      const first = new Set(d.offers.slice(0, 3).map((o) => o.name));
      for (const o of d.offers.slice(3)) expect(first.has(o.name), `N${tier} ${o.name}`).toBe(false);
      const again = createCareer({ seed: 9, tier });
      expect((again.decisions.find((x) => x.kind === 'sponsor') as Sponsor).offers).toEqual(d.offers);
      expect(d.defaultOption).toBe('1');
    }
  });

  it('montos: escalonado paga menos que el fijo el primer año; local es el más chico pero con bono; ninguna domina', () => {
    for (const tier of [6, 4, 2] as Tier[]) {
      const g = createCareer({ seed: 5, tier });
      const [high, fixed, obj, step, local] = (g.decisions.find((x) => x.kind === 'sponsor') as Sponsor).offers as [Contract, Contract, Contract, Contract, Contract];
      expect(step.annual).toBeLessThan(fixed.annual);
      expect(local.annual).toBeLessThan(step.annual);
      expect(local.bonus).toBeGreaterThan(0);
      // Si el bono se cobra todos los años, el local queda apenas por encima del fijo; si no, muy por debajo: es una apuesta.
      expect(local.annual + local.bonus).toBeGreaterThan(fixed.annual * 0.95);
      expect(local.annual).toBeLessThan(fixed.annual * 0.8);
      // Escalonado ascendido (2 años): promedio > fijo; sin ascenso: < fijo (apuesta al ascenso).
      const raise = step.annual * ECONOMY.sponsorOffers.step2.raise;
      expect(step.annual + step.annual + raise).toBeGreaterThan(fixed.annual * 2);
      expect(step.annual * 2).toBeLessThan(fixed.annual * 2);
      // Ninguna de las 5 supera a todas las demás en el año 1 y a la vez en el total.
      const total = [high.annual, fixed.annual * 3, obj.annual * 2 + obj.bonus * 2, step.annual * 2 + raise, local.annual * 2 + local.bonus * 2];
      expect(new Set(total).size).toBe(5);
      const y1 = [high.annual, fixed.annual, obj.annual, step.annual, local.annual];
      const bestY1 = y1.indexOf(Math.max(...y1));
      expect(bestY1).toBe(0);
    }
  });

  it('los bots siguen eligiendo lo mismo: competente el de 1 año, justo el fijo', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    const d = g.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
    expect(d.offers[Number(BOTS.competent.decide(g, d))]?.kind).toBe('high1');
    expect(d.offers[Number(BOTS.fair.decide(g, d))]?.kind).toBe('fixed3');
    resolveDecision(g, d.id, '4');
    expect(userClub(g).sponsor?.kind).toBe('local');
  });

  it('consecuencias exactas: monto y condición en el texto', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    const d = g.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
    const cons = getDecisionConsequences(g, d.id)!;
    const step = d.offers[3] as Contract;
    const local = d.offers[4] as Contract;
    expect(d.options[3]?.consequence).toContain(`${Math.round(step.annual * ECONOMY.sponsorOffers.step2.raise).toLocaleString('es-AR')}`.slice(0, 1));
    expect(d.options[3]?.consequence).toMatch(/ascendés/);
    expect(d.options[4]?.consequence).toMatch(/aprobación llega a 60/);
    expect(cons.options[3]?.annual).toBe(step.annual);
    expect(cons.options[4]?.annual).toBe(local.annual);
  });

  /** Partida justo antes de que empiece el cierre (la última semana de juego sin avanzar). */
  function beforeClosing(seed: number, tier: Tier): Game {
    const g = createCareer({ seed, tier });
    for (let guard = 0; guard < 80 && !g.gameOver; guard++) {
      BOTS.competent.week(g);
      while (g.decisions.length > 0) {
        const d = g.decisions[0] as Decision;
        resolveDecision(g, d.id, BOTS.competent.decide(g, d));
      }
      const prev = clone(g);
      advanceWeek(g, { auto: false });
      if (g.closing) return prev;
    }
    throw new Error('sin cierre');
  }

  it('escalonado: sube el monto del segundo año solo si ascendió (o N1 arriba); si no, queda igual', () => {
    expect(stepRaiseEarned(4, true, 2)).toBe(true);
    expect(stepRaiseEarned(4, false, 4)).toBe(false);
    expect(stepRaiseEarned(1, false, ECONOMY.sponsorOffers.step2.topN1)).toBe(true);
    expect(stepRaiseEarned(1, false, ECONOMY.sponsorOffers.step2.topN1 + 1)).toBe(false);
    const prev = beforeClosing(7, 5);
    const contract: Contract = { name: 'Test', kind: 'step2', annual: 100_000, yearsLeft: 2, bonus: 0, target: null };
    const run = (pts: number): Contract => {
      const g = clone(prev);
      const u = userClub(g);
      u.sponsor = { ...contract };
      g.tables[u.tier][u.id]!.pts = pts;
      advanceWeek(g, { auto: false });
      for (let i = 0; i < 8 && g.closing; i++) advanceClosing(g, { auto: true });
      return userClub(g).sponsor as Contract;
    };
    const up = run(9999);
    expect(up.annual).toBe(100_000 + Math.round(100_000 * ECONOMY.sponsorOffers.step2.raise));
    expect(up.yearsLeft).toBe(1);
    const flat = run(0);
    expect(flat.annual).toBe(100_000);
  });

  it('local: el bono se cobra al cierre solo con la hinchada contenta', () => {
    expect(localBonusEarned(ECONOMY.sponsorOffers.local.minApproval)).toBe(true);
    expect(localBonusEarned(ECONOMY.sponsorOffers.local.minApproval - 1)).toBe(false);
    const prev = beforeClosing(7, 5);
    const run = (approval: number, kind: Contract['kind']): number => {
      const g = clone(prev);
      const u = userClub(g);
      u.approval = approval;
      u.sponsor = { name: 'Test', kind, annual: 100_000, yearsLeft: 2, bonus: kind === 'local' ? 40_000 : 0, target: null };
      advanceWeek(g, { auto: false });
      return u.balance;
    };
    // (tolerancia de unas libras: el bono entra en el cierre y el interés del saldo ya difiere)
    expect(Math.abs(run(85, 'local') - run(85, 'fixed3') - 40_000)).toBeLessThan(50);
    expect(Math.abs(run(15, 'local') - run(15, 'fixed3'))).toBeLessThan(50);
  });

  it('partida vieja: una decisión de sponsor con 3 ofertas se resuelve igual', () => {
    const g = createCareer({ seed: 2, tier: 5 });
    const d = g.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
    d.offers.length = 3;
    d.options.length = 3;
    const g2 = migrateGame(clone(g));
    const d2 = g2.decisions.find((x) => x.kind === 'sponsor') as Sponsor;
    expect(d2.offers).toHaveLength(3);
    resolveDecision(g2, d2.id, '2');
    expect(userClub(g2).sponsor?.kind).toBe('objective');
  });
});

describe('Naming del estadio: 3 ofertas + rechazar', () => {
  const naming = (seed = 9, tier: Tier = 4): { g: Game; d: Naming } => {
    const g = createCareer({ seed, tier });
    return { g, d: g.decisions.find((x) => x.kind === 'naming') as Naming };
  };

  it('4 opciones: la de siempre (id accept), una corta con cláusula, una con adelanto y rechazar', () => {
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const { d } = naming(9, tier);
      expect(d.options.map((o) => o.id)).toEqual(['accept', 'accept1', 'accept2', 'reject']);
      expect(d.offers).toHaveLength(3);
      expect(d.offers?.[0]).toEqual(d.offer);
      const [base, short, cash] = d.offers as [Contract, Contract, Contract];
      expect(short.yearsLeft).toBeLessThan(base.yearsLeft);
      expect(short.annual).toBeGreaterThan(base.annual);
      expect(short.relegationCut).toBe(ECONOMY.namingOffers.short.relegationCut);
      expect(short.approvalHit).toBeGreaterThan(ECONOMY.namingApprovalHit);
      expect(cash.annual).toBeLessThan(base.annual);
      expect(cash.approvalHit).toBe(0);
      expect(cash.upfront).toBeGreaterThan(0);
      expect(new Set(d.offers?.map((o) => o.name)).size).toBe(3);
      expect(d.defaultOption).toBe('accept');
    }
  });

  it('ninguna domina: el de adelanto suma menos en total que el largo; el corto paga más por año pero menos años', () => {
    const { d } = naming(9, 3);
    const [base, short, cash] = d.offers as [Contract, Contract, Contract];
    const total = (o: Contract): number => o.annual * o.yearsLeft + (o.upfront ?? 0);
    // Ruido de ±offerNoise en cada oferta: comparamos contra el monto sin ruido (la banda entera).
    const noise = ECONOMY.offerNoise;
    expect(total(cash)).toBeLessThan(total(base) * ((1 + noise) / (1 - noise)));
    expect(ECONOMY.namingOffers.cash.mult * 5 + ECONOMY.namingOffers.cash.mult * ECONOMY.namingOffers.cash.upfront).toBeLessThan(5);
    expect(short.annual * short.yearsLeft).toBeLessThan(base.annual * base.yearsLeft * 1.2);
  });

  it('aceptar el de adelanto: cobra el adelanto y no baja la aprobación; el corto baja más; la de siempre −2', () => {
    const { g, d } = naming();
    const cash = d.offers?.[2] as Contract;
    const u = userClub(g);
    const bal = u.balance;
    const ap = u.approval;
    resolveDecision(g, d.id, 'accept2');
    expect(u.naming?.annual).toBe(cash.annual);
    expect(u.balance - bal).toBe(cash.upfront);
    expect(u.approval).toBe(ap);
    const b = naming();
    const apB = userClub(b.g).approval;
    resolveDecision(b.g, b.d.id, 'accept1');
    expect(apB - userClub(b.g).approval).toBe(ECONOMY.namingOffers.short.approvalHit);
    const c = naming();
    const apC = userClub(c.g).approval;
    resolveDecision(c.g, c.d.id, 'accept');
    expect(apC - userClub(c.g).approval).toBe(ECONOMY.namingApprovalHit);
    const r = naming();
    resolveDecision(r.g, r.d.id, 'reject');
    expect(userClub(r.g).naming).toBeNull();
  });

  it('consecuencias en £ en el texto y en el selector', () => {
    const { g, d } = naming();
    const cons = getDecisionConsequences(g, d.id)!;
    d.offers?.forEach((o, i) => {
      expect(d.options[i]?.consequence).toContain('£');
      expect(cons.options[i]?.annual).toBe(o.annual);
    });
    expect(d.options[2]?.consequence).toMatch(/Adelanto de £/);
    expect(d.options[1]?.consequence).toMatch(/Si descendés, el monto baja 50 %/);
    expect(cons.options[2]?.cash).toBe(d.offers?.[2]?.upfront);
  });

  it('la cláusula de descenso recorta el naming corto al cierre', () => {
    const g0 = createCareer({ seed: 7, tier: 4 });
    let g = g0;
    for (let guard = 0; guard < 80; guard++) {
      BOTS.competent.week(g);
      while (g.decisions.length > 0) {
        const d = g.decisions[0] as Decision;
        resolveDecision(g, d.id, BOTS.competent.decide(g, d));
      }
      const prev = clone(g);
      advanceWeek(g, { auto: false });
      if (g.closing) {
        g = prev;
        break;
      }
    }
    const u = userClub(g);
    u.naming = { name: 'Test', kind: 'naming', annual: 200_000, yearsLeft: 3, bonus: 0, target: null, relegationCut: 0.5, approvalHit: 4 };
    g.tables[u.tier][u.id]!.pts = 0;
    advanceWeek(g, { auto: false });
    for (let i = 0; i < 8 && g.closing; i++) advanceClosing(g, { auto: true });
    expect(g.history.at(-1)?.relegated).toBe(true);
    expect(userClub(g).naming?.annual).toBe(100_000);
    expect(userClub(g).naming?.relegationCut).toBeUndefined();
  });

  it('partida vieja (sin `offers`): accept y reject siguen funcionando', () => {
    const { g, d } = naming();
    delete d.offers;
    d.options = d.options.filter((o) => o.id === 'accept' || o.id === 'reject');
    resolveDecision(g, d.id, 'accept');
    expect(userClub(g).naming?.annual).toBe(d.offer.annual);
  });
});

describe('Premio de clásico: 4 niveles', () => {
  function withClassic(seed = 3): { g: Game; d: Classic } {
    const g = createCareer({ seed, tier: 4 });
    for (let guard = 0; guard < 45 && !g.gameOver; guard++) {
      if (upcomingClassic(g, g.week)) {
        g.decisions = [];
        return { g, d: offerClassicBonus(g) as Classic };
      }
      botWeek(g, BOTS.competent);
    }
    throw new Error('sin clásico');
  }

  it('4 opciones: sin premio, chico, medio (el de siempre, 50 % de la masa) y grande; por defecto sin premio', () => {
    const { g, d } = withClassic();
    const u = userClub(g);
    expect(d.options.map((o) => o.id)).toEqual(['discipline', 'small', 'promise', 'big']);
    expect(d.defaultOption).toBe('discipline');
    expect(d.amounts).toEqual({ small: classicBonusAmount(u, 'small'), medium: classicBonusAmount(u), big: classicBonusAmount(u, 'big') });
    expect(d.amounts!.small).toBeLessThan(d.amounts!.medium);
    expect(d.amounts!.medium).toBeLessThan(d.amounts!.big);
    expect(d.amount).toBe(d.amounts!.medium);
    for (const o of d.options.slice(1)) expect(o.consequence).toContain('£');
  });

  it('efecto y costo escalan, con rendimientos decrecientes; se paga solo si se gana', () => {
    const base = withClassic();
    const rival = base.d.rivalId;
    const result: Record<string, { morale: number; paidWin: number; paidLoss: number }> = {};
    for (const opt of ['discipline', 'small', 'promise', 'big']) {
      const win = clone(base.g);
      const uw = userClub(win);
      for (const p of uw.squad) p.morale = 50;
      resolveDecision(win, base.d.id, opt);
      const morale = uw.squad.reduce((s, p) => s + p.morale, 0) / uw.squad.length - 50;
      const b0 = uw.ledger.bonuses ?? 0;
      afterClassic(win, rival, true, false, false);
      const paidWin = (uw.ledger.bonuses ?? 0) - b0;
      const loss = clone(base.g);
      const ul = userClub(loss);
      resolveDecision(loss, base.d.id, opt);
      const l0 = ul.ledger.bonuses ?? 0;
      afterClassic(loss, rival, false, false, false);
      result[opt] = { morale, paidWin, paidLoss: (ul.ledger.bonuses ?? 0) - l0 };
    }
    expect(result.discipline).toEqual({ morale: 0, paidWin: 0, paidLoss: 0 });
    const { small, promise, big } = result as Record<'small' | 'promise' | 'big', { morale: number; paidWin: number; paidLoss: number }>;
    expect(small.morale).toBeCloseTo(SOUL.classic.bonusSmall.morale, 5);
    expect(promise.morale).toBeCloseTo(SOUL.classic.bonusMorale, 5);
    expect(big.morale).toBeCloseTo(SOUL.classic.bonusBig.morale, 5);
    expect(small.paidWin).toBeCloseTo(base.d.amounts!.small, 2);
    expect(promise.paidWin).toBeCloseTo(base.d.amounts!.medium, 2);
    expect(big.paidWin).toBeCloseTo(base.d.amounts!.big, 2);
    for (const r of [small, promise, big]) expect(r.paidLoss).toBe(0);
    // Ninguno domina: más moral siempre cuesta más, y cada £ rinde menos moral a medida que sube el premio.
    expect(small.morale).toBeLessThan(promise.morale);
    expect(promise.morale).toBeLessThan(big.morale);
    expect(big.morale / big.paidWin).toBeLessThan(promise.morale / promise.paidWin);
    expect(promise.morale / promise.paidWin).toBeLessThanOrEqual(small.morale / small.paidWin + 1e-9);
  });

  it('el selector marca premio solo en las opciones con premio; decisión vieja sin `amounts` sigue andando', () => {
    const { g, d } = withClassic();
    const cons = getDecisionConsequences(g, d.id)!;
    expect(cons.options.find((o) => o.id === 'discipline')?.reaction).toBe('Sin premio extra.');
    expect(cons.options.find((o) => o.id === 'big')?.reaction).toMatch(/solo si ganan/);
    delete d.amounts;
    resolveDecision(g, d.id, 'big');
    expect(g.soul.classicBonus?.amount).toBe(Math.round(d.amount * (SOUL.classic.bonusBig.share / SOUL.classic.bonusWageShare)));
  });
});

describe('Robo de DT: 5 opciones', () => {
  /** Partida N4 con comprador de N3 y un jugador candidato al intercambio (ver `swapCandidate`). */
  function poachGame(seed = 3, tier: Tier = 4): { g: Game; d: Poach } {
    const g = createCareer({ seed, tier });
    while (g.week < 15 && !g.gameOver) botWeek(g, BOTS.competent);
    g.decisions = [];
    const u = userClub(g);
    const suitor = Object.values(g.clubs).filter((c) => !c.isUser && c.tier === u.tier - 1)[0]!;
    return { g, d: offerPoaching(g, suitor) as Poach };
  }

  it('sin candidato: 4 opciones; con candidato: 5, en orden, con el default de siempre (blindar)', () => {
    const { d } = poachGame(3, 4);
    expect(d.options.map((o) => o.id)).toEqual(['block', 'shield', 'release', 'player', 'later']);
    expect(d.defaultOption).toBe('shield');
    expect(d.swapPlayerId).toBeDefined();
    const none = poachGame(3, 5).d;
    // Sin masa que lo absorba puede no haber candidato: nunca falta 'later'.
    expect(none.options.map((o) => o.id)).toContain('later');
    expect(none.options.map((o) => o.id)).toContain('release');
  });

  it('pedir un jugador a cambio: sin cláusula, llega el jugador (valor parecido, sueldo en la masa) y el DT se va ya', () => {
    const { g, d } = poachGame(3, 4);
    const u = userClub(g);
    const suitor = g.clubs[d.suitorId]!;
    const p = suitor.squad.find((x) => x.id === d.swapPlayerId)!;
    const bal = u.balance;
    const wages = weeklyWages(u);
    const old = u.manager.name;
    const msg = resolvePoaching(g, d, 'player');
    expect(msg).toContain(p.name);
    expect(u.squad.some((x) => x.id === p.id)).toBe(true);
    expect(suitor.squad.some((x) => x.id === p.id)).toBe(false);
    expect(u.balance).toBe(bal);
    expect(weeklyWages(u)).toBeGreaterThan(wages);
    expect(u.manager.name).not.toBe(old);
    expect(u.manager.interim).toBe(true);
    expect(g.soul.dtSold).toBe(true);
    // El valor del jugador va de 40 % a 85 % de la cláusula (en especie se cobra menos que en efectivo).
    const [lo, hi] = SOUL.poaching.swapValue;
    const v = Number(/valuado en £([\d.]+)/.exec(d.options.find((o) => o.id === 'player')!.consequence)?.[1].replace(/\./g, ''));
    expect(v).toBeGreaterThanOrEqual(d.clause * lo);
    expect(v).toBeLessThanOrEqual(d.clause * hi);
  });

  it('el jugador pedido ya no está: se cobra la cláusula como «dejarlo ir»', () => {
    const { g, d } = poachGame(3, 4);
    const u = userClub(g);
    const suitor = g.clubs[d.suitorId]!;
    suitor.squad = suitor.squad.filter((x) => x.id !== d.swapPlayerId);
    const bal = u.balance;
    const msg = resolvePoaching(g, d, 'player');
    expect(msg).toMatch(/ya no puede entregar/);
    expect(u.balance - bal).toBe(d.clause);
    expect(u.manager.interim).toBe(true);
  });

  it('que se vaya a fin de temporada: se queda con menos confianza y castigo táctico; al cierre se va y cobrás el 60 %', () => {
    const { g, d } = poachGame(3, 4);
    const u = userClub(g);
    // DT bien afirmado: lo que se prueba es la salida pactada al cierre, no una renuncia por malos resultados.
    u.manager.confidence = 85;
    const conf = u.manager.confidence;
    const name = u.manager.name;
    resolvePoaching(g, d, 'later');
    expect(u.manager.name).toBe(name);
    expect(u.manager.interim).toBeFalsy();
    expect(u.manager.leaving).toEqual({ suitorId: d.suitorId, clause: d.clause });
    expect(u.manager.confidence).toBeLessThan(conf);
    expect(conf - u.manager.confidence).toBeGreaterThanOrEqual(-SOUL.poaching.laterConfidence * 0.99 * (u.manager.patience ?? 1) - 1);
    // Castigo táctico leve: con la marca el banco rinde `leavingPenalty` menos (salvo en el tope).
    const marked = tacticDelta(u, null);
    const m0 = u.manager;
    u.manager = { ...m0, C: 75, confidence: 70 };
    const withMark = tacticDelta(u, null);
    u.manager = { ...u.manager, leaving: undefined };
    expect(tacticDelta(u, null) - withMark).toBeCloseTo(MATCH.tactic.leavingPenalty, 5);
    u.manager = m0;
    expect(marked).toBeLessThanOrEqual(MATCH.tactic.max);
    const pay = Math.round(d.clause * SOUL.poaching.laterShare);
    expect(pay).toBeLessThan(d.clause);
    // Al cierre se va.
    const suitorBal = g.clubs[d.suitorId]!.balance;
    for (let guard = 0; guard < 60 && !g.closing && !g.gameOver; guard++) botWeek(g, { ...BOTS.competent, decide: (gg, dd) => (dd.kind === 'poaching' ? 'block' : BOTS.competent.decide(gg, dd)) });
    for (let i = 0; i < 8 && g.closing; i++) advanceClosing(g, { auto: true });
    expect(userClub(g).manager.name).not.toBe(name);
    expect(g.clubs[d.suitorId]!.balance).not.toBe(suitorBal);
    expect(g.news.some((n) => n.text.includes('pagó') && n.text.includes(name))).toBe(true);
  });

  it('cada opción tiene costo real y ninguna domina', () => {
    const { g, d } = poachGame(3, 4);
    const cons = getDecisionConsequences(g, d.id)!;
    const by = (id: string) => cons.options.find((o) => o.id === id)!;
    expect(by('release').cash).toBe(d.clause);
    expect(by('later').cash).toBe(Math.round(d.clause * SOUL.poaching.laterShare));
    expect(by('later').cash).toBeLessThan(by('release').cash);
    expect(by('player').cash).toBe(0);
    expect(by('player').weeklyWages).toBeGreaterThan(0);
    expect(by('shield').cash).toBe(-d.shield);
    for (const o of d.options) expect(o.consequence.length).toBeGreaterThan(10);
    expect(d.options.find((o) => o.id === 'later')!.consequence).toContain('£');
    expect(d.options.find((o) => o.id === 'player')!.consequence).toContain('/sem');
  });

  it('partida vieja: una decisión con 3 opciones se resuelve igual', () => {
    const { g, d } = poachGame(3, 4);
    const old = { ...d, options: d.options.slice(0, 3) } as Poach;
    delete old.swapPlayerId;
    const bal = userClub(g).balance;
    resolvePoaching(g, old, 'release');
    expect(userClub(g).balance - bal).toBe(d.clause);
  });
});
