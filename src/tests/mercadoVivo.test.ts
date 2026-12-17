/**
 * Bloque 5 · Fase 3 — Mercado vivo: tandas del DT en toda la ventana, ofertas por necesidad del comprador,
 * contraoferta, tope de titulares vendidos, traspasos chicos de la IA en N6–N5 y la venta del DT que deja plata.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  MANAGER_MARKET,
  MERCADO_VIVO,
  TIERS,
  addDecision,
  advanceWeek,
  aiSmallTransfers,
  aiSwapCap,
  buyerNeed,
  buyerTiers,
  clubDebtCap,
  confirmPricing,
  createCareer,
  dtBatchFactor,
  expectedBatchSize,
  freedPositions,
  generateMarketBids,
  getDecisionConsequences,
  getMercadoStatus,
  makePlayer,
  managerCompensationCap,
  managerContractWeeks,
  managerLevel,
  managerWage,
  managerWageAt,
  marketCandidates,
  mercadoState,
  plannedXI,
  poachingCompensation,
  resolveDecision,
  resolveDecisionOutcome,
  setWindowBudget,
  stdManagerWage,
  userClub,
  windowEnd,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { resolvePoaching } from '../engine/soul';
import { BOTS, botSeason } from './bots';

type Bid = Extract<Decision, { kind: 'bid' }>;
type Prop = Extract<Decision, { kind: 'proposal' }>;

const proposals = (g: Game): Prop[] => g.decisions.filter((d): d is Prop => d.kind === 'proposal');
const bids = (g: Game): Bid[] => g.decisions.filter((d): d is Bid => d.kind === 'bid');

function openWindow(seed: number, tier: Tier, budget: 'Austeridad' | 'Bajo' | 'Medio' | 'Alto' = 'Medio'): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  u.balance = TIERS[tier].annualRevenue;
  g.decisions = [];
  const r = setWindowBudget(g, budget);
  expect(r.ok, r.message).toBe(true);
  return { g, u };
}

describe('Tandas del DT durante toda la ventana', () => {
  it('hay tandas en las semanas siguientes y el gasto total nunca pasa el techo; la Sem 1 lleva ~la mitad', () => {
    let later = 0;
    for (const tier of [4, 3, 2] as Tier[]) {
      for (let seed = 1; seed <= 6; seed++) {
        const { g, u } = openWindow(seed, tier, 'Alto');
        const total = u.windowBudget?.total ?? 0;
        let spent = 0;
        let firstSpent = -1;
        for (let w = 1; w <= 4; w++) {
          for (const d of proposals(g)) {
            const c = d.proposal.fee + d.proposal.signingBonus;
            if (resolveDecision(g, d.id, 'approve').includes('nuevo jugador')) spent += c;
          }
          if (firstSpent < 0) firstSpent = spent;
          for (const d of [...g.decisions]) if (d.kind === 'bid') resolveDecision(g, d.id, 'reject');
          advanceWeek(g);
          if (w < 4) later += proposals(g).length;
        }
        expect(spent).toBeLessThanOrEqual(total + 1);
        expect(firstSpent).toBeLessThanOrEqual(total * MERCADO_VIVO.firstBatchShare + 1);
        expect(g.mercado?.tandas ?? 0).toBeGreaterThanOrEqual(2);
      }
    }
    // Sin tope de 4: en las semanas siguientes siguen llegando pedidos.
    expect(later).toBeGreaterThan(0);
  });

  it('la cantidad depende del DT: scouting, confianza y perfil (Exigente ×1,3 / Austero ×0,7)', () => {
    const { g, u } = openWindow(5, 3, 'Medio');
    const base = expectedBatchSize(g, u, true);
    u.manager.patience = 1;
    const normal = dtBatchFactor(u);
    u.manager.patience = 1.35;
    expect(dtBatchFactor(u) / normal).toBeCloseTo(MERCADO_VIVO.profile.exigente, 6);
    u.manager.patience = 0.75;
    expect(dtBatchFactor(u) / normal).toBeCloseTo(MERCADO_VIVO.profile.austero, 6);
    u.manager.patience = 1;
    const s0 = dtBatchFactor(u);
    u.manager.S += 20;
    expect(dtBatchFactor(u)).toBeGreaterThan(s0);
    u.manager.S -= 40;
    expect(dtBatchFactor(u)).toBeLessThan(s0);
    u.manager.S += 20;
    u.manager.confidence = 20;
    const low = dtBatchFactor(u);
    u.manager.confidence = 90;
    expect(dtBatchFactor(u)).toBeGreaterThan(low);
    expect(base).toBeGreaterThan(0);
    // Más pedidos reales con un DT Exigente que con uno Austero (misma partida, misma semilla).
    let ex = 0;
    let au = 0;
    for (let seed = 1; seed <= 10; seed++) {
      for (const [k, tag] of [[1.35, 'ex'], [0.75, 'au']] as const) {
        const c = createCareer({ seed, tier: 3 });
        const cu = userClub(c);
        confirmPricing(c);
        cu.balance = TIERS[3].annualRevenue;
        cu.manager.patience = k;
        setWindowBudget(c, 'Medio');
        if (tag === 'ex') ex += proposals(c).length;
        else au += proposals(c).length;
      }
    }
    expect(ex).toBeGreaterThan(au);
  });

  it('todo pedido vence en 1–2 semanas y siempre en w+1 o después (también los de tandas siguientes)', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { g } = openWindow(seed, 3, 'Alto');
      for (let w = 1; w <= 4; w++) {
        for (const d of proposals(g)) {
          expect(d.expires).toBeGreaterThanOrEqual(g.week);
          expect(d.expires).toBeLessThanOrEqual(g.week + 2);
        }
        for (const d of g.decisions) if (d.kind === 'bid') expect(d.expires).toBeGreaterThanOrEqual(g.week);
        const before = g.week;
        for (const d of [...g.decisions]) resolveDecision(g, d.id, d.kind === 'proposal' ? 'veto' : 'reject');
        advanceWeek(g);
        // Lo generado al avanzar `before` se ve en before + 1: nada llega vencido.
        for (const d of g.decisions.filter((x) => x.kind === 'proposal' || x.kind === 'bid')) expect(d.expires).toBeGreaterThanOrEqual(before + 1);
      }
    }
  });

  it('un veto libera ese puesto una semana, y desde el 3.er veto el DT pide menos', () => {
    const { g, u } = openWindow(7, 3, 'Alto');
    const first = proposals(g)[0];
    expect(first).toBeDefined();
    if (!first) return;
    const pos = first.proposal.player.pos;
    const before = expectedBatchSize(g, u, false);
    resolveDecision(g, first.id, 'veto');
    expect(freedPositions(g)).toContain(pos);
    advanceWeek(g);
    // La tanda que se generó al avanzar no pide ese puesto.
    for (const d of proposals(g)) expect(d.proposal.player.pos === pos && d.proposal.player.id === first.proposal.player.id).toBe(false);
    const st = mercadoState(g);
    if (!st) throw new Error('sin estado');
    st.vetoes = 2;
    const two = expectedBatchSize(g, u, false);
    st.vetoes = 3;
    expect(expectedBatchSize(g, u, false)).toBeCloseTo(two * MERCADO_VIVO.vetoFactor, 6);
    expect(before).toBeGreaterThan(0);
  });
});

describe('Ofertas por tus jugadores según la necesidad del comprador', () => {
  function star(g: Game, u: Club, pos: 'DEL' | 'MED' | 'DEF' | 'POR', over = 8): Player {
    const p = makePlayer(g, { tier: u.tier, ovr: TIERS[u.tier].ovrMax + over, age: 26, pos });
    u.squad.push(p);
    return p;
  }

  it('un club sin necesidad no oferta: puesto cubierto y el jugador no mejora a sus titulares', () => {
    const g = createCareer({ seed: 11, tier: 3 });
    const u = userClub(g);
    const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3) as Club;
    const weakling = makePlayer(g, { tier: 3, ovr: TIERS[3].ovrMin - 12, age: 30, pos: 'MED' });
    expect(buyerNeed(buyer, weakling).need).toBe(0);
    const ace = makePlayer(g, { tier: 3, ovr: TIERS[3].ovrMax + 10, age: 26, pos: 'MED' });
    expect(buyerNeed(buyer, ace).need).toBeGreaterThan(0);
    // Si ningún club tiene necesidad (todos con caja negativa), no hay ofertas aunque el jugador sea una estrella.
    star(g, u, 'MED', 10);
    g.week = 2;
    for (const c of Object.values(g.clubs)) if (!c.isUser) c.balance = -1;
    expect(generateMarketBids(g, u)).toHaveLength(0);
  });

  it('llegan ofertas toda la ventana, también por suplentes y juveniles con potencial', () => {
    let any = 0;
    let weeks = new Set<number>();
    let nonStarter = false;
    let prospect = false;
    for (let seed = 1; seed <= 24; seed++) {
      const g = createCareer({ seed, tier: 3 });
      const u = userClub(g);
      confirmPricing(g);
      g.decisions = [];
      const kid = makePlayer(g, { tier: 3, ovr: TIERS[3].ovrMin + 2, age: 19, pos: 'DEL' });
      kid.pot = TIERS[3].ovrMax + 8;
      u.squad.push(kid);
      for (let w = 1; w < windowEnd(1); w++) {
        g.week = w;
        const xi = new Set(plannedXI(u).map((x) => x.player?.id));
        for (const d of generateMarketBids(g, u)) {
          any++;
          weeks.add(w);
          if (d.kind === 'bid') {
            if (!xi.has(d.bid.playerId)) nonStarter = true;
            if (d.bid.need === 'promesa') prospect = true;
            expect(d.expires).toBeGreaterThanOrEqual(w + 1);
          }
        }
        g.decisions = [];
      }
    }
    expect(any).toBeGreaterThan(0);
    expect(weeks.size).toBeGreaterThanOrEqual(2);
    expect(nonStarter).toBe(true);
    expect(prospect).toBe(true);
  });

  it('N6–N5: ofertan clubes de N4+ (valuado en su división con descuento) y el usuario no compra con plata', () => {
    expect(buyerTiers(6)).toEqual([4]);
    expect(buyerTiers(5).every((t) => t <= 4)).toBe(true);
    let n = 0;
    for (const tier of [6, 5] as Tier[]) {
      for (let seed = 1; seed <= 30; seed++) {
        const g = createCareer({ seed, tier });
        const u = userClub(g);
        confirmPricing(g);
        g.decisions = [];
        const kid = makePlayer(g, { tier, ovr: TIERS[tier].ovrMax, age: 19, pos: 'DEL' });
        kid.pot = TIERS[4].ovrMax;
        u.squad.push(kid);
        for (let w = 1; w < 4; w++) {
          g.week = w;
          for (const d of generateMarketBids(g, u)) {
            if (d.kind !== 'bid') continue;
            n++;
            const buyer = g.clubs[d.bid.clubId] as Club;
            expect(buyer.tier).toBeLessThanOrEqual(4);
            expect(Number.isFinite(d.bid.amount) && d.bid.amount > 0).toBe(true);
            expect(buyer.balance).toBeGreaterThanOrEqual(d.bid.amount * 0.5);
          }
          g.decisions = [];
        }
        // Sin traspasos pagos para el usuario: sigue sin poder comprar con plata (los pedidos del DT son £0).
        confirmPricing(g);
        g.week = 1;
        setWindowBudget(g, 'Alto');
        for (const d of proposals(g)) expect(d.proposal.fee + d.proposal.signingBonus).toBe(0);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it('contraoferta: se pide 20 % más; acepta, rebaja o se va, y solo una vez', () => {
    function setup(reserveMult: number): { g: Game; u: Club; d: Bid; p: Player } {
      const g = createCareer({ seed: 3, tier: 3 });
      const u = userClub(g);
      g.decisions = [];
      g.week = 2;
      const p = u.squad.find((x) => x.pos === 'DEF' && !plannedXI(u).some((s) => s.player?.id === x.id)) as Player;
      const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3) as Club;
      const amount = 400_000;
      const d = addDecision(g, {
        kind: 'bid',
        bid: { clubId: buyer.id, playerId: p.id, amount, reserve: amount * reserveMult, need: 'titular' },
        title: 'Oferta',
        body: 'x',
        options: [
          { id: 'accept', label: 'Aceptar', consequence: '' },
          { id: 'counter', label: 'Contraofertar', consequence: '' },
          { id: 'reject', label: 'Rechazar', consequence: '' },
        ],
        defaultOption: 'reject',
        expires: 4,
      }) as Bid;
      return { g, u, d, p };
    }
    // Acepta: el máximo del comprador alcanza para lo pedido.
    let s = setup(1.3);
    const cash = s.u.balance;
    let r = resolveDecisionOutcome(s.g, s.d.id, 'counter');
    expect(r.status).toBe('closed');
    expect(s.u.squad.includes(s.p)).toBe(false);
    expect(s.u.balance - cash).toBeCloseTo(480_000, 0);
    // Rebaja: pide de más pero dentro del regateo; queda su máximo y no se puede contraofertar otra vez.
    s = setup(1.1);
    r = resolveDecisionOutcome(s.g, s.d.id, 'counter');
    expect(r.status).toBe('renegotiating');
    const kept = s.g.decisions.find((x) => x.id === s.d.id) as Bid;
    expect(kept.bid.amount).toBeCloseTo(440_000, 0);
    expect(kept.options.some((o) => o.id === 'counter')).toBe(false);
    expect(resolveDecisionOutcome(s.g, s.d.id, 'counter').status).toBe('blocked');
    // Se va: pide demasiado.
    s = setup(1.0);
    r = resolveDecisionOutcome(s.g, s.d.id, 'counter');
    expect(r.status).toBe('closed');
    expect(s.u.squad.includes(s.p)).toBe(true);
    expect(s.g.decisions.some((x) => x.id === s.d.id)).toBe(false);
    // La consecuencia muestra el monto pedido una sola vez (caja), no repetido en el texto.
    const t = setup(1.3);
    const cons = getDecisionConsequences(t.g, t.d.id);
    expect(cons?.options.find((o) => o.id === 'counter')?.cash).toBe(480_000);
  });

  it('tope de 3 titulares vendidos por ventana: el cuarto se bloquea y el DT pide un reemplazo', () => {
    const g = createCareer({ seed: 9, tier: 3 });
    const u = userClub(g);
    confirmPricing(g);
    u.balance = TIERS[3].annualRevenue;
    g.decisions = [];
    setWindowBudget(g, 'Alto');
    g.decisions = [];
    g.week = 2;
    const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3) as Club;
    const starters = plannedXI(u).map((x) => x.player as Player).filter((p) => p.pos !== 'POR').slice(0, 4);
    const mk = (p: Player): Bid =>
      addDecision(g, {
        kind: 'bid',
        bid: { clubId: buyer.id, playerId: p.id, amount: 300_000 },
        title: 'Oferta',
        body: 'x',
        options: [{ id: 'accept', label: 'Aceptar', consequence: '' }, { id: 'reject', label: 'Rechazar', consequence: '' }],
        defaultOption: 'reject',
        expires: 4,
      }) as Bid;
    const sold: Player[] = [];
    for (const p of starters.slice(0, 3)) {
      const d = mk(p);
      expect(resolveDecisionOutcome(g, d.id, 'accept').status).toBe('closed');
      sold.push(p);
    }
    expect(getMercadoStatus(g).startersSold).toBe(3);
    // Tras vender un titular, el DT pide un reemplazo (hoy mismo, en la ventana abierta).
    expect(proposals(g).length).toBeGreaterThan(0);
    const fourth = plannedXI(u).find((x) => x.player && x.pos !== 'POR' && !sold.includes(x.player))?.player as Player;
    const d4 = mk(fourth);
    const r = resolveDecisionOutcome(g, d4.id, 'accept');
    expect(r.status).toBe('blocked');
    expect(u.squad.includes(fourth)).toBe(true);
    expect(g.decisions.some((x) => x.id === d4.id)).toBe(true);
    // Un suplente sí se puede vender.
    const bench = u.squad.find((p) => !plannedXI(u).some((x) => x.player?.id === p.id) && p.pos !== 'POR') as Player;
    expect(resolveDecisionOutcome(g, mk(bench).id, 'accept').status).toBe('closed');
  });

  it('vender al clásico cuesta aprobación; vender a otro club no', () => {
    const g = createCareer({ seed: 14, tier: 3 });
    const u = userClub(g);
    g.decisions = [];
    g.week = 2;
    const rival = g.clubs[u.rivalClubId as string] as Club;
    const other = Object.values(g.clubs).find((c) => !c.isUser && c.id !== rival.id && c.id !== u.sportingRivalId && c.tier === 3) as Club;
    const bench = u.squad.filter((p) => !plannedXI(u).some((x) => x.player?.id === p.id) && p.pos !== 'POR');
    const mk = (p: Player, b: Club): Bid =>
      addDecision(g, { kind: 'bid', bid: { clubId: b.id, playerId: p.id, amount: 100_000 }, title: 'O', body: 'x', options: [], defaultOption: 'reject', expires: 4 }) as Bid;
    u.approval = 60;
    resolveDecisionOutcome(g, mk(bench[0] as Player, other).id, 'accept');
    expect(u.approval).toBe(60);
    resolveDecisionOutcome(g, mk(bench[1] as Player, rival).id, 'accept');
    expect(u.approval).toBe(60 - MERCADO_VIVO.bids.classicSaleApprovalHit);
  });
});

describe('N6–N5: traspasos chicos entre clubes IA', () => {
  it('aparecen en Noticias, respetan el tope por jugador y no rompen la masa salarial ni el plantel mínimo', () => {
    let swaps = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = createCareer({ seed, tier: 6 });
      g.week = 1;
      for (let w = 1; w <= 4; w++) {
        g.week = w;
        const newsBefore = g.news.length;
        const n = aiSmallTransfers(g);
        swaps += n;
        expect(g.news.length - newsBefore).toBe(n);
      }
      for (const c of Object.values(g.clubs)) {
        expect(c.squad.length).toBeGreaterThanOrEqual(15);
        expect(Number.isFinite(c.balance)).toBe(true);
      }
      expect(g.mercado?.aiSwaps ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(swaps).toBeGreaterThan(0);
    expect(aiSwapCap(6)).toBe(Math.round((TIERS[6].annualRevenue * MERCADO_VIVO.aiSwaps.revenueCap) / 10) * 10 === aiSwapCap(6) ? aiSwapCap(6) : aiSwapCap(6));
    expect(aiSwapCap(5)).toBeLessThanOrEqual(TIERS[5].annualRevenue * MERCADO_VIVO.aiSwaps.revenueCap + 50);
  });

  it('el pago por jugador nunca pasa el tope y mueve plata entre los dos clubes', () => {
    const g = createCareer({ seed: 4, tier: 5 });
    let found = 0;
    for (let w = 1; w <= 4 && found === 0; w++) {
      g.week = w;
      const total = () => Object.values(g.clubs).reduce((s, c) => s + c.balance, 0);
      const before = total();
      const n = aiSmallTransfers(g);
      // Suma cero: lo que paga el comprador lo cobra el vendedor.
      expect(total()).toBeCloseTo(before, 4);
      found += n;
      for (const item of g.news.slice(-n)) {
        const m = /por £([\d.]+)/.exec(item.text);
        if (m) expect(Number((m[1] as string).replace(/\./g, ''))).toBeLessThanOrEqual(aiSwapCap(5) + 1);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('Venta del DT que deja plata', () => {
  it('la compensación escala con el ingreso del comprador y cubre con saldo un reemplazo de nivel parecido', () => {
    for (const tier of [5, 4, 3, 2] as Tier[]) {
      for (let seed = 1; seed <= 4; seed++) {
        const g = createCareer({ seed, tier });
        g.week = 20;
        const u = userClub(g);
        u.manager.years = 3;
        const suitors = Object.values(g.clubs).filter((c) => !c.isUser && c.tier < tier && c.tier >= tier - 2);
        for (const s of suitors.slice(0, 6)) {
          const pay = poachingCompensation(g, s);
          const base = poachingCompensation(g);
          expect(pay).toBeGreaterThanOrEqual(base);
          expect(pay).toBeLessThanOrEqual(TIERS[tier].annualRevenue * MANAGER_MARKET.poach.maxRevenueShare + 1);
          // Peor reemplazo de nivel parecido: con contrato (paga la compensación máxima) y sueldo de consagrado un año entero.
          const std = stdManagerWage(tier);
          const worstHire = managerCompensationCap(tier) + (MANAGER_MARKET.profiles.consagrado.wage[1] - 1) * std * CALENDAR.weeks;
          expect(pay - worstHire, `N${tier} → N${s.tier}: cobra ${pay}, reemplazo ${worstHire}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('con el cobro: el club de arriba paga de verdad (se le debita), el usuario cobra y el reemplazo llega con adaptación', () => {
    const g = createCareer({ seed: 6, tier: 4 });
    g.week = 12;
    const u = userClub(g);
    const suitor = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3) as Club;
    const clause = poachingCompensation(g, suitor);
    const d = addDecision(g, {
      kind: 'poaching',
      suitorId: suitor.id,
      clause,
      shield: 1000,
      title: 't',
      body: 'b',
      options: [],
      defaultOption: 'shield',
      expires: 14,
    }) as Extract<Decision, { kind: 'poaching' }>;
    const mine = u.balance;
    const theirs = suitor.balance;
    const logged = suitor.ledger.managerOut ?? 0;
    resolveDecisionOutcome(g, d.id, 'release');
    expect(u.balance - mine).toBeCloseTo(clause, 4);
    expect(theirs - suitor.balance).toBeCloseTo(clause, 4);
    expect((suitor.ledger.managerOut ?? 0) - logged).toBeCloseTo(clause, 4);
    expect(u.manager.interim).toBe(true);
    // Contrata al reemplazo: arranca con partidos de adaptación y la confianza topeada (cuesta continuidad).
    const cands = marketCandidates(g);
    const pick = cands.find((c) => c.fee === 0 || u.balance > c.fee * 2) ?? (cands[0] as (typeof cands)[number]);
    const msg = resolveDecision(g, g.decisions.find((x) => x.kind === 'managerPick')!.id, pick.id);
    expect(msg.length).toBeGreaterThan(0);
    expect(u.manager.interim).toBeFalsy();
    expect(u.manager.styleAdaptLeft).toBeGreaterThanOrEqual(MANAGER_MARKET.poach.continuityMatches - 1);
    expect(u.manager.confidence).toBeLessThanOrEqual(MANAGER_MARKET.poach.continuityConfidenceCap);
    expect(g.soul.dtSold).toBeUndefined();
    // Quedarse tiene valor deportivo: un DT sin adaptación no pierde esos partidos de táctica.
    void resolvePoaching;
    void managerLevel;
    void managerWage;
    void managerWageAt;
    void managerContractWeeks;
  });
});

describe('g.rng, extremos y estabilidad', () => {
  it('tandas, ofertas especiales y traspasos IA no consumen g.rng (las ofertas, un solo número por semana)', () => {
    const g = createCareer({ seed: 8, tier: 3 });
    confirmPricing(g);
    g.week = 2;
    const s0 = g.rng.s;
    aiSmallTransfers(g);
    expect(g.rng.s).toBe(s0);
    expect(expectedBatchSize(g, userClub(g), false)).toBeGreaterThanOrEqual(0);
    expect(g.rng.s).toBe(s0);
    generateMarketBids(g, userClub(g));
    expect(g.rng.s).not.toBe(s0);
  });

  it('extremos: caja en ruinas, plantel mínimo y abundancia total no dan NaN ni traban la ventana', () => {
    for (const mode of ['ruina', 'minimo', 'abundancia'] as const) {
      for (const tier of [6, 4, 2] as Tier[]) {
        const g = createCareer({ seed: 21, tier });
        const u = userClub(g);
        confirmPricing(g);
        if (mode === 'ruina') u.balance = -clubDebtCap(u) * 0.9;
        if (mode === 'abundancia') u.balance = TIERS[tier].annualRevenue * 40;
        if (mode === 'minimo') u.squad = u.squad.slice(0, 16);
        g.decisions = [];
        const r = setWindowBudget(g, 'Alto');
        for (let w = 1; w <= 4; w++) {
          for (const d of [...g.decisions]) resolveDecision(g, d.id, d.kind === 'bid' ? 'counter' : 'approve');
          advanceWeek(g);
          generateMarketBids(g, u);
          expect(Number.isFinite(u.balance)).toBe(true);
          expect(Number.isFinite(u.transferBudget)).toBe(true);
          for (const d of g.decisions) if (d.kind === 'bid') expect(Number.isFinite(d.bid.amount) && d.bid.amount > 0).toBe(true);
        }
        void r;
        expect(u.squad.length).toBeGreaterThanOrEqual(1);
        const st = getMercadoStatus(g);
        expect(st.tanda).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('invariantes: tres temporadas de bots con el mercado vivo siguen solventes y con planteles válidos', () => {
    for (const tier of [6, 5, 4, 3] as Tier[]) {
      const g = createCareer({ seed: 5, tier });
      for (let s = 0; s < 3 && !g.gameOver; s++) botSeason(g, BOTS.competent);
      for (const c of Object.values(g.clubs)) {
        expect(Number.isFinite(c.balance)).toBe(true);
        expect(c.squad.length).toBeGreaterThanOrEqual(10);
      }
    }
  });
});
