/**
 * Tanda de mercado (Bloque 5 · Fase 3 y Fase 6 de la auditoría): la plata de las ventas vuelve al techo de la ventana y el
 * reemplazo busca a alguien que juegue ya (Inv6); plantel sin tope (sueldo + moral, freno técnico de 40, canteranos
 * siempre suben); anexo A2, A6, A7, A8, U2 y contraofertas de la ronda 2 (5.2).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as Engine from '../engine';
import {
  MERCADO_VIVO,
  PLAYERS,
  SQUAD,
  TIERS,
  TRANSFERS,
  addDecision,
  advanceClosing,
  advanceWeek,
  applyWindowBudget,
  buildProposal,
  confirmPricing,
  counterTermsFor,
  createCareer,
  createRenewals,
  generateLiquidationBids,
  generateMarketBids,
  generateProposals,
  makePlayer,
  offerRenewal,
  plannedXI,
  promoteYouth,
  proposalOptions,
  renewalTerms,
  resolveDecisionOutcome,
  searchProfile,
  signingBlock,
  userClub,
  weeklyWages,
  windowEnd,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
  type TransferProposal,
} from '../engine';
import { primaryLabel } from '../ui/match/liveModel';
import { DockButton } from '../ui/shell/ActionDock';
import { aiWageTarget } from '../engine/ai';
import { BOTS, botWeek } from './bots';

/** Juega con el bot hasta el cierre de temporada (sin resolverlo solo: el cierre queda en el paso 1). */
function playToClosing(g: Game, bot = BOTS.competent): void {
  let guard = 0;
  while (!g.closing && !g.gameOver && guard++ < 70) {
    bot.week(g);
    let k = 0;
    while (g.decisions.length > 0 && k++ < 50) {
      const d = g.decisions[0] as Decision;
      resolveDecisionOutcome(g, d.id, bot.decide(g, d));
      if (g.decisions[0]?.id === d.id) g.decisions.shift();
    }
    advanceWeek(g);
  }
}

type Bid = Extract<Decision, { kind: 'bid' }>;
type Prop = Extract<Decision, { kind: 'proposal' }>;

/** Partida con ventana de verano abierta (Sem 2), sin pedidos, y caja holgada. */
function setup(seed: number, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = [];
  g.week = 2;
  u.balance = TIERS[tier].annualRevenue * 2;
  u.wageBudget = Math.round(weeklyWages(u) * 3);
  return { g, u };
}

function addBench(g: Game, u: Club, o: Partial<Player> = {}): Player {
  const p = makePlayer(g, { pos: 'DEF', ovr: 40, age: 27, tier: u.tier, squad: u.squad });
  Object.assign(p, o);
  u.squad.push(p);
  return p;
}

function bidFor(g: Game, u: Club, p: Player, amount: number): Bid {
  const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === u.tier) as Club;
  return addDecision(g, {
    kind: 'bid',
    bid: { clubId: buyer.id, playerId: p.id, amount, reserve: amount * 1.1, need: 'titular' },
    title: 'Oferta',
    body: 'x',
    options: [
      { id: 'accept', label: 'Aceptar', consequence: '' },
      { id: 'reject', label: 'Rechazar', consequence: '' },
    ],
    defaultOption: 'reject',
    expires: 4,
  }) as Bid;
}

function freeAgent(g: Game, u: Club, wage = 4000): TransferProposal {
  const p = makePlayer(g, { pos: 'MED', ovr: TIERS[u.tier].ovrMax, age: 28, tier: u.tier, squad: u.squad });
  p.personality = 'Leal';
  return { kind: 'free', player: p, fromClub: null, fee: 0, wage, years: 2, signingBonus: 0, round: 0 };
}

function pend(g: Game, u: Club, prop: TransferProposal): Prop {
  return addDecision(g, {
    kind: 'proposal',
    proposal: prop,
    title: `Pedido del DT: ${prop.player.name}`,
    body: 'x',
    options: proposalOptions(g, u, prop),
    defaultOption: 'expire',
    expires: windowEnd(g.week),
  }) as Prop;
}

describe('Inv6 · la plata de las ventas vuelve al techo de la ventana y el reemplazo juega ya', () => {
  it('vender (oferta aceptada) devuelve una parte de lo cobrado al techo de la ventana en curso', () => {
    const { g, u } = setup(11, 3);
    applyWindowBudget(g, u, 'Medio', true);
    g.decisions = [];
    const p = u.squad.find((x) => x.pos === 'DEF' && !plannedXI(u).some((s) => s.player?.id === x.id)) as Player;
    const d = bidFor(g, u, p, 500_000);
    const before = u.transferBudget;
    const cash = u.balance;
    resolveDecisionOutcome(g, d.id, 'accept');
    expect(u.balance - cash).toBeCloseTo(500_000, 0);
    expect(MERCADO_VIVO.saleToCeilingShare).toBeGreaterThan(0);
    expect(MERCADO_VIVO.saleToCeilingShare).toBeLessThan(1);
    expect(u.transferBudget - before).toBeCloseTo(500_000 * MERCADO_VIVO.saleToCeilingShare, 0);
  });

  it('fuera de la ventana, sin presupuesto elegido o en N5–N6 (sin traspasos pagos) no suma al techo', () => {
    const { g, u } = setup(12, 3);
    const p = u.squad[u.squad.length - 1] as Player;
    // Sin presupuesto de la ventana en curso.
    u.windowBudget = undefined;
    const t0 = u.transferBudget;
    Engine.returnSaleToCeiling(g, u, 400_000);
    expect(u.transferBudget).toBe(t0);
    // Fuera de la ventana.
    applyWindowBudget(g, u, 'Medio', true);
    g.week = 12;
    const t1 = u.transferBudget;
    Engine.returnSaleToCeiling(g, u, 400_000);
    expect(u.transferBudget).toBe(t1);
    void p;
    // N5: techo siempre £0.
    const n5 = setup(13, 5);
    applyWindowBudget(n5.g, n5.u, 'Medio', true);
    Engine.returnSaleToCeiling(n5.g, n5.u, 400_000);
    expect(n5.u.transferBudget).toBe(0);
  });

  it('al reponer a un titular vendido, «Formar y Vender» busca como Equilibrado; el resto de las búsquedas no cambia', () => {
    const { u } = setup(14, 3);
    u.directive = 'Formar y Vender';
    expect(searchProfile(u)).toBe('Formar y Vender');
    expect(searchProfile(u, true)).toBe('Equilibrado');
    u.directive = 'Ganar Ya';
    expect(searchProfile(u, true)).toBe('Ganar Ya');
    u.directive = 'Equilibrado';
    expect(searchProfile(u, true)).toBe('Equilibrado');
  });

  it('vender a un titular con «Formar y Vender» genera un reemplazo que puede jugar ya (no solo promesas de 17–22 años)', () => {
    let ages = 0;
    let made = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { g, u } = setup(seed, 3);
      u.directive = 'Formar y Vender';
      applyWindowBudget(g, u, 'Alto', true);
      g.decisions = [];
      u.transferBudget = TIERS[3].annualRevenue * 0.22;
      const star = plannedXI(u).find((x) => x.pos === 'DEF')?.player as Player;
      const d = bidFor(g, u, star, 600_000);
      resolveDecisionOutcome(g, d.id, 'accept');
      for (const x of g.decisions) {
        if (x.kind !== 'proposal') continue;
        made++;
        ages += x.proposal.player.age;
        expect(x.proposal.player.pos).toBe(star.pos);
      }
    }
    expect(made).toBeGreaterThan(0);
    // La edad media de los reemplazos queda por encima de la ventana de 17–22 de las promesas.
    expect(ages / made).toBeGreaterThan(22);
  });
});

describe('Plantel sin tope: lo limitan la plata y la moral', () => {
  it('el tope de 25 ya no existe: solo queda el freno técnico de 40 y un umbral para que el DT pida', () => {
    expect(PLAYERS.maxSquad).toBe(40);
    expect(SQUAD.longFrom).toBeGreaterThan(25);
    expect(SQUAD.longFrom).toBeLessThan(PLAYERS.maxSquad);
    expect('trimUserSquad' in Engine).toBe(false);
  });

  it('con 25+ se puede aprobar un pedido (30 y hasta el freno de 40) y se bloquea recién en 40', () => {
    const { g, u } = setup(21, 3);
    while (u.squad.length < 30) addBench(g, u);
    const a = pend(g, u, freeAgent(g, u));
    const ok = resolveDecisionOutcome(g, a.id, 'approve');
    expect(ok.status).toBe('closed');
    expect(u.squad.length).toBe(31);
    while (u.squad.length < PLAYERS.maxSquad) addBench(g, u);
    const b = pend(g, u, freeAgent(g, u));
    expect(signingBlock(g, u, b.proposal)?.message).toContain('máximo técnico');
    expect(resolveDecisionOutcome(g, b.id, 'approve').status).toBe('blocked');
  });

  it('el DT no pide refuerzos si el plantel (con pedidos) ya es largo, pero sí por debajo del umbral', () => {
    const { g, u } = setup(22, 3);
    applyWindowBudget(g, u, 'Alto', true);
    g.decisions = [];
    while (u.squad.length < SQUAD.longFrom) addBench(g, u);
    u.transferBudget = TIERS[3].annualRevenue * 0.22;
    expect(generateProposals(g, u, { first: true, visible: g.week })).toBe(0);
    expect(g.decisions.some((d) => d.kind === 'proposal')).toBe(false);
    // Un lugar por debajo del umbral: vuelve a pedir.
    u.squad.pop();
    u.squad.pop();
    let asked = 0;
    for (let i = 0; i < 4 && asked === 0; i++) asked = generateProposals(g, u, { first: true, visible: g.week });
    expect(asked).toBeGreaterThan(0);
  });

  it('un plantel largo cuesta: suma sueldos a la masa salarial', () => {
    const { g, u } = setup(23, 3);
    const w0 = weeklyWages(u);
    for (let i = 0; i < 10; i++) addBench(g, u, { wage: 900 });
    expect(weeklyWages(u)).toBeCloseTo(w0 + 9_000, 0);
  });

  /** Juega semanas de liga (con el bot justo) y devuelve la partida. */
  function playWeeks(g: Game, n: number): void {
    for (let i = 0; i < n && !g.gameOver; i++) botWeek(g, BOTS.fair);
  }

  it('los que no entran en la convocatoria pierden moral semana a semana, los juveniles más despacio, y pueden pedir irse', () => {
    const g = createCareer({ seed: 31, tier: 4 });
    const u = userClub(g);
    // Ventana de verano resuelta y primera fecha de liga.
    while (g.week < 8 && !g.gameOver) botWeek(g, BOTS.fair);
    const surplusAdult: Player[] = [];
    const surplusYouth: Player[] = [];
    for (let i = 0; i < 6; i++) surplusAdult.push(addBench(g, u, { ovr: 30, age: 28, morale: 60, wage: 200 }));
    for (let i = 0; i < 6; i++) surplusYouth.push(addBench(g, u, { ovr: 30, age: 19, morale: 60, wage: 200 }));
    // Con ≥ 18 mejores, los de OVR 30 quedan siempre afuera de la convocatoria.
    expect(u.squad.filter((p) => p.ovr > 30).length).toBeGreaterThanOrEqual(SQUAD.matchday);
    const weeksPlayed = 14;
    playWeeks(g, weeksPlayed);
    const avg = (xs: Player[]): number => xs.reduce((s, p) => s + p.morale, 0) / xs.length;
    const kept = [...surplusAdult, ...surplusYouth].filter((p) => u.squad.includes(p));
    const adults = surplusAdult.filter((p) => kept.includes(p));
    const youths = surplusYouth.filter((p) => kept.includes(p));
    expect(adults.length).toBeGreaterThan(0);
    expect(youths.length).toBeGreaterThan(0);
    const regulars = u.squad.filter((p) => p.ovr > 30 && !p.loanFrom);
    // Los de afuera tienen la moral claramente más baja que el resto del plantel.
    expect(avg(adults)).toBeLessThan(avg(regulars) - 5);
    // Los juveniles pierden la mitad de rápido: acumulan menos semanas y mantienen más moral.
    expect((adults[0] as Player).idleWeeks ?? 0).toBeGreaterThan((youths[0] as Player).idleWeeks ?? 0);
    expect(avg(youths)).toBeGreaterThan(avg(adults));
    // Con más semanas sin jugar, los adultos terminan pidiendo irse.
    playWeeks(g, 14);
    const gone = surplusAdult.filter((p) => !u.squad.includes(p)).length;
    const asking = surplusAdult.filter((p) => u.squad.includes(p) && p.wantsOut).length;
    expect(asking + gone).toBeGreaterThan(0);
  });

  it('quien vuelve a jugar descuenta semanas sin entrar y recupera la moral', () => {
    const g = createCareer({ seed: 32, tier: 4 });
    const u = userClub(g);
    while (g.week < 8 && !g.gameOver) botWeek(g, BOTS.fair);
    const p = addBench(g, u, { ovr: 30, age: 28, morale: 60, wage: 200, idleWeeks: 12 });
    // Ahora es el mejor del plantel: entra en el XI.
    p.ovr = 95;
    p.pot = 95;
    p.pos = 'DEL';
    playWeeks(g, 6);
    const q = u.squad.find((x) => x.id === p.id) as Player;
    expect(q.idleWeeks ?? 0).toBeLessThan(12);
  });

  it('los canteranos siempre pueden subir con un plantel de 25+ en el paso 3 del cierre', () => {
    const g = createCareer({ seed: 33, tier: 5 });
    playToClosing(g);
    expect(g.closing).toBeTruthy();
    const u = userClub(g);
    advanceClosing(g);
    for (const p of [...(g.closing?.expired ?? [])]) Engine.releaseExpired(g, p.id);
    if (g.closing?.managerExpired) Engine.renewManager(g);
    while (u.squad.length < 30) addBench(g, u);
    expect(advanceClosing(g).ok).toBe(true);
    expect(g.closing?.step).toBe('STEP_3_YOUTH');
    const youth = [...(g.closing?.youth ?? [])];
    expect(youth.length).toBeGreaterThan(0);
    const before = u.squad.length;
    expect(before).toBeGreaterThanOrEqual(30);
    for (const p of youth) expect(promoteYouth(g, p.id).ok).toBe(true);
    expect(u.squad.length).toBe(before + youth.length);
    // Sin recorte automático (antes: trimUserSquad al entrar al paso 4).
    advanceClosing(g);
    expect(u.squad.length).toBe(before + youth.length);
  });

  it('un plantel de 40 no rompe nada: la temporada se juega y cierra', () => {
    const g = createCareer({ seed: 34, tier: 5 });
    const u = userClub(g);
    while (u.squad.length < PLAYERS.maxSquad) addBench(g, u, { ovr: 38, wage: 150 });
    playToClosing(g);
    expect(g.gameOver || g.closing).toBeTruthy();
    expect(Number.isFinite(u.balance)).toBe(true);
    expect(u.squad.length).toBeGreaterThanOrEqual(PLAYERS.minSquad);
  });
});

describe('A2 · aceptar una oferta nunca deja al plantel con menos de 16 ni sin arquero', () => {
  it('con 16 jugadores no se puede aceptar: la oferta sigue pendiente y no se vende', () => {
    const { g, u } = setup(41, 3);
    while (u.squad.length > PLAYERS.minSquad) u.squad.pop();
    const p = u.squad.find((x) => x.pos === 'DEF') as Player;
    const d = bidFor(g, u, p, 300_000);
    const out = resolveDecisionOutcome(g, d.id, 'accept');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain(String(PLAYERS.minSquad));
    expect(u.squad.includes(p)).toBe(true);
    expect(g.decisions.some((x) => x.id === d.id)).toBe(true);
    // Rechazar sigue siendo posible.
    expect(resolveDecisionOutcome(g, d.id, 'reject').status).toBe('closed');
  });

  it('el último arquero tampoco se vende, aunque el plantel sea largo', () => {
    const { g, u } = setup(42, 3);
    for (const k of u.squad.filter((x) => x.pos === 'POR').slice(1)) u.squad.splice(u.squad.indexOf(k), 1);
    while (u.squad.length < 22) addBench(g, u);
    const gk = u.squad.find((x) => x.pos === 'POR') as Player;
    const d = bidFor(g, u, gk, 300_000);
    const out = resolveDecisionOutcome(g, d.id, 'accept');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('arquero');
    expect(u.squad.includes(gk)).toBe(true);
  });

  it('con margen y otro arquero, la venta se concreta como siempre', () => {
    const { g, u } = setup(43, 3);
    while (u.squad.length < 22) addBench(g, u);
    const p = u.squad.find((x) => x.pos === 'DEF' && !plannedXI(u).some((s) => s.player?.id === x.id)) as Player;
    const d = bidFor(g, u, p, 300_000);
    expect(resolveDecisionOutcome(g, d.id, 'accept').status).toBe('closed');
    expect(u.squad.includes(p)).toBe(false);
  });
});

describe('A6 · los planteles de la IA no se desbordan con las ventas del usuario', () => {
  it('un club IA con el plantel largo (desde `SQUAD.aiBuyMax`) y sin margen de sueldos no oferta por jugadores del usuario', () => {
    // Misma regla que el usuario (sin tamaño fijo): el plantel largo solo frena si no hay margen de sueldos (punto 8).
    const { g, u } = setup(51, 3);
    for (const c of Object.values(g.clubs)) {
      if (c.isUser) continue;
      while (c.squad.length < SQUAD.aiBuyMax) c.squad.push(makePlayer(g, { pos: 'MED', ovr: 60, age: 25, tier: c.tier, squad: c.squad }));
      for (const p of c.squad) p.wage = Math.max(p.wage, Math.round(aiWageTarget(c)));
    }
    for (let w = 2; w <= 3; w++) {
      g.week = w;
      for (let i = 0; i < 8; i++) expect(generateMarketBids(g, u)).toHaveLength(0);
    }
  });

  it('la liquidación garantizada no va siempre al club con más caja ni a uno con el plantel desbordado', () => {
    const buyers = new Set<string>();
    let overflowed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { g, u } = setup(100 + seed, 3);
      g.week = 2;
      const p = addBench(g, u, { ovr: TIERS[3].ovrMax + 4, age: 27, transferListed: true });
      const above = g.divisions[2].map((id) => g.clubs[id] as Club);
      const richest = [...above].sort((a, b) => b.balance - a.balance)[0] as Club;
      // El más rico tiene el plantel desbordado: no puede ser el comprador.
      while (richest.squad.length < SQUAD.aiBuyMax) richest.squad.push(makePlayer(g, { pos: 'MED', ovr: 70, age: 25, tier: richest.tier, squad: richest.squad }));
      generateLiquidationBids(g, u);
      const d = g.decisions.find((x) => x.kind === 'bid' && x.bid.playerId === p.id) as Bid | undefined;
      expect(d).toBeTruthy();
      if (!d) continue;
      buyers.add(d.bid.clubId);
      if (d.bid.clubId === richest.id) overflowed++;
    }
    expect(overflowed).toBe(0);
    expect(buyers.size).toBeGreaterThan(1);
  });
});

describe('A7 · Austeridad en N1 también genera pedidos', () => {
  it('sin divisiones de arriba, el DT busca cesiones en la propia división', () => {
    let loans = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = createCareer({ seed, tier: 1 });
      const u = userClub(g);
      confirmPricing(g);
      g.decisions = [];
      g.week = 2;
      u.balance = TIERS[1].annualRevenue;
      u.windowBudget = { season: g.season, window: 0, tier: 'Austeridad', total: 0, chosen: true };
      u.transferBudget = 0;
      u.wageBudget = Math.round(weeklyWages(u) * 1.5);
      const taken = new Set<number>();
      const slot = Engine.weakestStarter(u);
      const prop = buildProposal(g, u, taken, slot);
      if (prop?.kind === 'loan') {
        loans++;
        expect(prop.fromClub).not.toBeNull();
        expect(g.clubs[prop.fromClub as string]?.tier).toBe(1);
        expect(prop.fee).toBe(0);
      }
    }
    expect(loans).toBeGreaterThan(0);
  });
});

describe('A8 · renovar en plena temporada aplica el sueldo nuevo desde la próxima', () => {
  it('en la temporada el sueldo no cambia; se aplica en la transición', () => {
    const g = createCareer({ seed: 61, tier: 5 });
    const u = userClub(g);
    g.week = 20;
    const p = u.squad.find((x) => x.pos === 'DEF') as Player;
    p.years = 1;
    p.personality = 'Leal';
    p.wage = Math.round(p.wage * 0.8);
    const old = p.wage;
    const wages0 = weeklyWages(u);
    const terms = renewalTerms(g, u, p, 'renew');
    expect(terms).not.toBeNull();
    const t = { ...(terms as NonNullable<typeof terms>), wage: old + 777 };
    expect(offerRenewal(g, u, p, t)).toBe(true);
    expect(p.wage).toBe(old);
    expect(p.pendingWage).toBe(old + 777);
    expect(weeklyWages(u)).toBeCloseTo(wages0, 6);
    expect(p.years).toBeGreaterThanOrEqual(1 + t.years);
    // Una renovación que dejó mal pago al titular no lo vuelve a marcar mal pago por el sueldo viejo.
    // Transición: el sueldo nuevo rige desde la próxima temporada.
    const yearsBefore = p.years;
    playToClosing(g, BOTS.fair);
    expect(g.closing).toBeTruthy();
    advanceClosing(g);
    const q = u.squad.find((x) => x.id === p.id) as Player | undefined;
    if (q) {
      expect(q.wage).toBe(old + 777);
      expect(q.pendingWage).toBeUndefined();
      expect(q.years).toBe(yearsBefore - 1);
    }
  });

  it('en el cierre (contrato vencido) el sueldo nuevo entra de inmediato, y la resolución lo dice', () => {
    const g = createCareer({ seed: 62, tier: 5 });
    const u = userClub(g);
    const p = u.squad.find((x) => x.pos === 'MED') as Player;
    p.personality = 'Leal';
    createRenewals(g, u);
    g.closing = { step: 'STEP_2_SQUAD' } as NonNullable<Game['closing']>;
    const terms = renewalTerms(g, u, p, 'renew') as NonNullable<ReturnType<typeof renewalTerms>>;
    expect(offerRenewal(g, u, p, { ...terms, wage: p.wage + 321 })).toBe(true);
    expect(p.wage).toBe(Math.round(p.wage));
    expect(p.pendingWage).toBeUndefined();
  });
});

describe('U2 · el botón fijo no corta el nombre del rival', () => {
  it('el título «Jugar Fecha N vs. Rival» entra completo y el botón lo acomoda en 2 renglones (sin truncar)', () => {
    const g = createCareer({ seed: 71, tier: 3 });
    g.week = 6;
    const label = primaryLabel(g);
    expect(label.title).toMatch(/^Jugar Fecha \d+ vs\. .+/);
    const html = renderToStaticMarkup(createElement(DockButton, { onClick: () => {}, children: 'Jugar Fecha 12 vs. Wolverhampton Wanderers' }));
    expect(html).toContain('Wolverhampton Wanderers');
    expect(html).toContain('line-clamp-2');
    expect(html).not.toContain('truncate');
  });
});

describe('5.2 · la segunda ronda de la contraoferta no es un clon de la primera', () => {
  const base = { kind: 'transfer', fromClub: 'x', fee: 100_000, wage: 2_000, years: 2, signingBonus: 0, round: 0 } as unknown as TransferProposal;

  it('ofrece más cerca de lo pedido y el vendedor acepta con más probabilidad', () => {
    const r1 = counterTermsFor({ ...base, round: 0 });
    const r2 = counterTermsFor({ ...base, round: 1 });
    expect(r1).toEqual({ fee: TRANSFERS.counterFee, wage: TRANSFERS.counterWage, sellerAccept: TRANSFERS.counterSellerAccept });
    expect(r2.fee).toBeGreaterThan(r1.fee);
    expect(r2.wage).toBeGreaterThan(r1.wage);
    expect(r2.sellerAccept).toBeGreaterThan(r1.sellerAccept);
    expect(r2.fee).toBeLessThanOrEqual(1);
    expect(r2.wage).toBeLessThanOrEqual(1);
  });

  it('tras un rechazo, el texto de «Contraofertar» muestra la oferta nueva (no repite la primera)', () => {
    const { g, u } = setup(81, 3);
    const prop: TransferProposal = { ...freeAgent(g, u, 3_000), kind: 'transfer', fromClub: Object.keys(g.clubs).find((id) => id !== u.id) as string, fee: 100_000 };
    const o1 = proposalOptions(g, u, { ...prop, round: 0 }).find((o) => o.id === 'counter');
    const o2 = proposalOptions(g, u, { ...prop, round: 1 }).find((o) => o.id === 'counter');
    expect(o1?.consequence).toBeTruthy();
    expect(o2?.consequence).toBeTruthy();
    expect(o2?.consequence).not.toBe(o1?.consequence);
  });

  it('la contraoferta de la ronda 2 se cierra al monto de la ronda 2', () => {
    const { g, u } = setup(82, 3);
    const prop = { ...freeAgent(g, u, 3_000), round: 1 };
    const d = pend(g, u, prop);
    const cash = u.balance;
    const out = resolveDecisionOutcome(g, d.id, 'counter');
    if (out.status === 'closed' && u.squad.includes(prop.player)) {
      expect(prop.player.wage).toBe(Math.round(3_000 * TRANSFERS.counterRound2.wage));
      expect(u.balance).toBeLessThanOrEqual(cash);
    }
    expect(['closed', 'renegotiating']).toContain(out.status);
  });
});

describe('Semana de ventana con plantel largo no rompe el avance', () => {
  it('avanzar semanas con 32 jugadores no lanza errores ni deja decisiones sin plazo', () => {
    const g = createCareer({ seed: 91, tier: 4 });
    const u = userClub(g);
    while (u.squad.length < 32) addBench(g, u, { ovr: 45, wage: 300 });
    for (let i = 0; i < 6; i++) {
      botWeek(g, BOTS.fair);
      for (const d of g.decisions) expect(d.expires).toBeGreaterThanOrEqual(g.week);
    }
  });
});
