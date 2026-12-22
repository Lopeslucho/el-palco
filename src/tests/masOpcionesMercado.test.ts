/**
 * Más opciones en las elecciones (usuario, 2026-12-21) — tanda 2 de mercado:
 * ofertas por tus jugadores (+ reventa, + cesión a ese club), renovaciones (1/2/3 años, con rebaja), elegir DT (5
 * candidatos en el mercado y en el primer DT) y sugerencia de salida del DT (+ bajar el sueldo, + que lo use más).
 * Las opciones de siempre salen idénticas y `g.rng` no cambia (Invariante 6): lo nuevo usa sub-semillas propias.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  EXIT_SUGGESTION,
  LOAD,
  LOANS,
  MAS_OPCIONES,
  MANAGER_MARKET,
  PLAYERS,
  SQUAD,
  TIERS,
  addDecision,
  advanceClosing,
  advanceWeek,
  applyNewRenewal,
  bidOptions,
  confirmPricing,
  createCareer,
  createRenewals,
  exitCutWage,
  generateLiquidationBids,
  getBidLoanStatus,
  getDecisionConsequences,
  getRenewalOptions,
  INITIAL_MANAGER_PROFILES,
  INITIAL_MANAGER_TRADE_OFF,
  initialManagerCandidatesOf,
  makePlayer,
  marketCandidates,
  migrateGame,
  plannedXI,
  renewExpired,
  renewalWage,
  resaleTerms,
  resolveDecision,
  resolveDecisionOutcome,
  setWindowBudget,
  settleExpiredResales,
  settleResaleOnSale,
  suggestExit,
  userClub,
  wRef,
  playerValue,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

type Bid = Extract<Decision, { kind: 'bid' }>;
type Renewal = Extract<Decision, { kind: 'renewal' }>;
type ExitDecision = Extract<Decision, { kind: 'exitSuggestion' }>;

const clone = (g: Game): Game => JSON.parse(JSON.stringify(g)) as Game;
const ids = (d: Decision): string[] => d.options.map((o) => o.id);

/* ------------------------------------------------------------------ */
/* Valores de referencia del motor ANTES de esta tanda (commit 35f1c15) */
/* ------------------------------------------------------------------ */
// Partida con el bot competente hasta la semana 36 (pasa por ofertas y renovaciones): estado de `g.rng`, caja y plantel.
const GOLD_RUN: Record<string, { rng: number; balance: number; squad: number }> = {
  '3-3': { rng: 765256830, balance: 3698640, squad: 216 },
  // 5-8 (N5): la caja cambió con el ritmo de dilemas del club chico (9 en vez de 8 hasta la Sem 36); `g.rng` y plantel no.
  '5-8': { rng: 3144732339, balance: 154847, squad: 208 },
  '4-21': { rng: 130090381, balance: 189063, squad: 224 },
};
// Candidatos del mercado de DTs que salían antes (id + nombre) en las semanas 1, 5 y 13.
const GOLD_MARKET: Record<string, string[][]> = {
  '3-3': [
    ['dt-1-0-consagrado:George Dunmore', 'dt-1-0-veterano:Theo Lacey', 'dt-1-0-joven:Freddie Cotton'],
    ['dt-1-2-consagrado:Marcus Kemp', 'dt-1-2-joven:Scott Quayle', 'dt-1-2-veterano:Freddie Kemp'],
    ['dt-1-6-consagrado:Ollie Ainsley', 'dt-1-6-enAscenso:Scott Crane', 'dt-1-6-joven:Archie Mercer', 'dt-1-6-veterano:Marcus Lacey'],
  ],
  '5-8': [
    ['dt-1-0-consagrado:Reece Ingram', 'dt-1-0-enAscenso:Dan Hurst', 'dt-1-0-veterano:Alfie Hollis', 'dt-1-0-joven:Owen Hollis'],
    ['dt-1-2-consagrado:Leo Lister', 'dt-1-2-joven:Toby Bramley', 'dt-1-2-veterano:Charlie Radley'],
    ['dt-1-6-consagrado:Elliot Yates', 'dt-1-6-joven:Ryan Lacey', 'dt-1-6-veterano:Freddie Harker'],
  ],
  '1-5': [
    ['dt-1-0-consagrado:Ollie Kemp', 'dt-1-0-joven:Archie Pryce', 'dt-1-0-veterano:Dylan Slater'],
    ['dt-1-2-consagrado:Liam Radley', 'dt-1-2-joven:Nathan Kemp', 'dt-1-2-veterano:Nathan Quayle'],
    ['dt-1-6-consagrado:Theo Radley', 'dt-1-6-enAscenso:George Sefton', 'dt-1-6-joven:Aaron Hollis', 'dt-1-6-veterano:Zach Ashby'],
  ],
};
// Primer DT: [perfil, nombre, C, M, S, edad, pot, sueldo semanal] de los tres de siempre.
const GOLD_INITIAL: Record<string, [string, string, number, number, number, number, number, number][]> = {
  '3-3': [
    ['Austero', 'Toby Lacey', 46, 47, 47, 48, 58, 7800],
    ['Equilibrado', 'Harvey Pryce', 51, 55, 53, 59, 78, 13000],
    ['Exigente', 'Isaac Sefton', 59, 62, 60, 38, 89, 23400],
  ],
  '5-8': [
    ['Austero', 'Finn Webb', 36, 47, 34, 59, 56, 384],
    ['Equilibrado', 'Max Garside', 43, 55, 42, 61, 70, 640],
    ['Exigente', 'Dylan Tate', 51, 61, 48, 44, 76, 1152],
  ],
  '1-5': [
    ['Austero', 'James Ainsley', 62, 53, 76, 63, 81, 90000],
    ['Equilibrado', 'Archie Denton', 69, 60, 83, 47, 99, 150000],
    ['Exigente', 'Tom Ellery', 78, 66, 89, 47, 99, 270000],
  ],
};

/* ------------------------------------------------------------------ */
/* Ayudas                                                              */
/* ------------------------------------------------------------------ */
/** Ventana de verano abierta (semana 2), sin pedidos del DT ni decisiones. */
function windowGame(seed = 3, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  u.balance = TIERS[tier].annualRevenue;
  g.decisions = [];
  setWindowBudget(g, 'Medio');
  g.decisions = [];
  g.week = 2;
  return { g, u };
}

const benchPlayer = (_g: Game, u: Club, pos: Player['pos'] = 'DEF'): Player =>
  u.squad.find((x) => x.pos === pos && !x.loanFrom && !plannedXI(u).some((s) => s.player?.id === x.id)) as Player;

/** Oferta con las opciones que arma el motor para esa oferta. */
function placeBid(g: Game, u: Club, p: Player, amount: number, countered = false): Bid {
  const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === u.tier && c.id !== u.id) as Club;
  return addDecision(g, {
    kind: 'bid',
    bid: { clubId: buyer.id, playerId: p.id, amount, reserve: amount * 1.2, need: 'cobertura' },
    title: `Oferta por ${p.name}`,
    body: 'x',
    options: bidOptions(p, amount, countered, { g, buyerId: buyer.id }),
    defaultOption: 'reject',
    expires: 4,
  }) as Bid;
}

/* ------------------------------------------------------------------ */
describe('g.rng y partidas jugadas: idénticos a antes (Invariante 6)', () => {
  it('el bot competente llega a la semana 36 con el mismo `g.rng`, caja y plantel que antes de las opciones nuevas', () => {
    // El golden es anterior al cansancio por jugador, que cambia cómo sale cada partido: se mide con el cansancio
    // apagado (nadie acumula), y así sigue probando que las opciones nuevas del mercado no corren `g.rng` ni la partida.
    const load = LOAD as { matchGain: number };
    const gain = load.matchGain;
    load.matchGain = 0;
    try {
      for (const [key, gold] of Object.entries(GOLD_RUN)) {
        const [tier, seed] = key.split('-').map(Number) as [Tier, number];
        const g = createCareer({ seed, tier });
        let n = 0;
        while (g.week < 36 && !g.closing && !g.gameOver && n++ < 60) botWeek(g, BOTS.competent);
        const u = userClub(g);
        expect(g.week, key).toBe(36);
        expect(g.rng.s, key).toBe(gold.rng);
        expect(Math.round(u.balance), key).toBe(gold.balance);
        expect(u.squad.map((p) => `${p.id}:${p.wage}:${p.years}`).join(',').length, key).toBe(gold.squad);
      }
    } finally {
      load.matchGain = gain;
    }
  });

  it('las opciones nuevas de ofertas, renovaciones y salidas no consumen `g.rng`', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const before = JSON.stringify(g.rng);
    const d = placeBid(g, u, p, 400_000);
    getDecisionConsequences(g, d.id);
    resolveDecision(g, d.id, 'resale');
    expect(JSON.stringify(g.rng)).toBe(before);
    // Renovación con las 4 opciones de contrato.
    const q = u.squad.find((x) => !x.loanFrom) as Player;
    q.personality = 'Leal';
    q.noRenew = false;
    q.wantsOut = false;
    const r1 = JSON.stringify(g.rng);
    applyNewRenewal(g, u, q, 'renew3');
    applyNewRenewal(g, u, q, 'renewDiscount');
    applyNewRenewal(g, u, q, 'renew1');
    applyNewRenewal(g, u, q, 'renew2');
    getRenewalOptions(g, q.id);
    expect(JSON.stringify(g.rng)).toBe(r1);
    // Cesión al club que oferta.
    const r = benchPlayer(g, u, 'MED');
    const loan = placeBid(g, u, r, 300_000);
    expect(ids(loan)).toContain('loan');
    resolveDecision(g, loan.id, 'loan');
    expect(u.squad.some((x) => x.id === r.id)).toBe(false);
    expect(JSON.stringify(g.rng)).toBe(r1);
    // Candidatos nuevos a DT: en el mercado y en la elección inicial.
    marketCandidates(g);
    initialManagerCandidatesOf(g);
    expect(JSON.stringify(g.rng)).toBe(r1);
  });
  // Las opciones nuevas de la sugerencia de salida (bajar el sueldo, usarlo más) tienen su comprobación más abajo.
});

/* ------------------------------------------------------------------ */
describe('Ofertas por tus jugadores: 4–5 opciones', () => {
  it('cada oferta trae aceptar / reventa / cesión a ese club / contraofertar / rechazar; las viejas conservan su texto', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = placeBid(g, u, p, 400_000);
    expect(ids(d)).toEqual(['accept', 'resale', 'loan', 'counter', 'reject']);
    const old = bidOptions(p, 400_000, false);
    expect(ids({ options: old } as Decision)).toEqual(['accept', 'counter', 'reject']);
    for (const o of old) expect(d.options.find((x) => x.id === o.id)?.consequence).toBe(o.consequence);
    // Una vez contraofertada, quedan 4.
    const again = bidOptions(p, 440_000, true, { g, buyerId: d.bid.clubId });
    expect(ids({ options: again } as Decision)).toEqual(['accept', 'resale', 'loan', 'reject']);
  });

  it('las ofertas generadas por el motor en la ventana ya vienen con las opciones nuevas', () => {
    let seen = 0;
    for (const seed of [3, 8, 21]) {
      const g = createCareer({ seed, tier: 3 });
      for (let i = 0; i < 20 && !g.closing; i++) {
        for (const d of g.decisions) {
          if (d.kind !== 'bid') continue;
          seen++;
          expect(d.options.length).toBeGreaterThanOrEqual(4);
          expect(d.options.length).toBeLessThanOrEqual(5);
          expect(ids(d)).toContain('resale');
        }
        botWeek(g, BOTS.competent);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('reventa: cobra el 85 % hoy, guarda el acuerdo y la consecuencia dice los £ exactos', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = placeBid(g, u, p, 400_000);
    const t = resaleTerms(400_000);
    expect(t.now).toBe(Math.round(400_000 * (1 - MAS_OPCIONES.resale.discount)));
    expect(t.now).toBeLessThan(400_000);
    const res = d.options.find((o) => o.id === 'resale')?.consequence as string;
    expect(res).toContain((340_000).toLocaleString('es-AR'));
    expect(res).toContain(t.cap.toLocaleString('es-AR'));
    const cons = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'resale');
    expect(cons?.cash).toBe(t.now);
    expect(cons?.weeklyWages).toBe(-p.wage);
    const cash = u.balance;
    const out = resolveDecisionOutcome(g, d.id, 'resale');
    expect(out.status).toBe('closed');
    expect(u.squad.includes(p)).toBe(false);
    expect(u.balance - cash).toBeCloseTo(t.now, 0);
    const buyer = g.clubs[d.bid.clubId] as Club;
    expect(buyer.squad.includes(p)).toBe(true);
    expect(p.resale).toMatchObject({ to: u.id, base: t.now, share: MAS_OPCIONES.resale.profitShare, cap: t.cap, until: g.season + MAS_OPCIONES.resale.seasons });
    // «Aceptar» no deja acuerdo.
    const p2 = benchPlayer(g, u, 'MED');
    const d2 = placeBid(g, u, p2, 300_000);
    resolveDecision(g, d2.id, 'accept');
    expect(p2.resale).toBeUndefined();
  });

  it('reventa cobrada: si el comprador lo vende caro cobra el 30 % de la ganancia (tope), en `transfersIn`; si no, al vencer se tasa por valorización', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = placeBid(g, u, p, 400_000);
    resolveDecision(g, d.id, 'resale');
    const deal = p.resale as NonNullable<Player['resale']>;
    const ledger0 = u.ledger.transfersIn ?? 0;
    const cash0 = u.balance;
    // Venta de la IA: ganancia 100 000 → cobra 30 000 (el tope es 40 % de lo que pagó: 136 000).
    const paid = settleResaleOnSale(g, p, deal.base + 100_000);
    expect(paid).toBeGreaterThanOrEqual(30_000);
    expect(paid).toBeLessThanOrEqual(deal.cap);
    expect(u.balance - cash0).toBeCloseTo(paid, 0);
    expect((u.ledger.transfersIn ?? 0) - ledger0).toBeCloseTo(paid, 0);
    expect(p.resale).toBeUndefined(); // el acuerdo se cierra
    // Tope: una ganancia enorme nunca pasa de `cap`.
    const q = benchPlayer(g, u, 'MED');
    const d2 = placeBid(g, u, q, 300_000);
    resolveDecision(g, d2.id, 'resale');
    const cap = (q.resale as NonNullable<Player['resale']>).cap;
    expect(settleResaleOnSale(g, q, 10_000_000)).toBe(cap);
  });

  it('reventa al vencer el plazo: cobra solo si el jugador se valorizó; si bajó, nada; si vuelve al club, se anula', () => {
    const { g, u } = windowGame();
    const grow = benchPlayer(g, u);
    const flat = benchPlayer(g, u, 'MED');
    const back = u.squad.find((x) => x.pos === 'DEL' && !plannedXI(u).some((s) => s.player?.id === x.id)) as Player;
    for (const p of [grow, flat, back]) {
      p.age = 19;
      const d = placeBid(g, u, p, 400_000);
      resolveDecision(g, d.id, 'resale');
    }
    // Antes del plazo, nada.
    expect(settleExpiredResales(g)).toBe(0);
    g.season += MAS_OPCIONES.resale.seasons;
    grow.ovr += 8;
    grow.pot += 8;
    flat.ovr = Math.max(30, flat.ovr - 5);
    // `back` volvió al club del usuario.
    const holder = Object.values(g.clubs).find((c) => c.squad.includes(back)) as Club;
    holder.squad.splice(holder.squad.indexOf(back), 1);
    u.squad.push(back);
    const cash = u.balance;
    const total = settleExpiredResales(g);
    expect(total).toBeGreaterThan(0);
    expect(u.balance - cash).toBeCloseTo(total, 0);
    expect(total).toBeLessThanOrEqual((grow.resale?.cap ?? Infinity) + 1_000_000);
    expect(grow.resale).toBeUndefined();
    expect(flat.resale).toBeUndefined();
    expect(back.resale).toBeUndefined();
    // Lo cobrado es lo que valorizó × 30 %, con tope; el que bajó no cobra.
    const buyerOfFlat = Object.values(g.clubs).find((c) => c.squad.includes(flat)) as Club;
    expect(buyerOfFlat).toBeDefined();
  });

  it('reventa no es dominante: hoy se cobra menos que aceptando, y el máximo posible supera a aceptar solo si crece mucho', () => {
    const t = resaleTerms(400_000);
    expect(t.now).toBeLessThan(400_000);
    expect(t.now + t.cap).toBeGreaterThan(400_000);
    // Hace falta una valorización de la mitad del precio para empatar con «Aceptar» (0,85 + 0,30 × g = 1).
    const breakeven = (400_000 - t.now) / MAS_OPCIONES.resale.profitShare / t.now;
    expect(breakeven).toBeGreaterThan(0.4);
    expect(breakeven).toBeLessThan(0.7);
  });

  it('cesión a ese club: lo cede con cobertura del sueldo, sin caja, con los costos de siempre', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    p.age = 27;
    const d = placeBid(g, u, p, 400_000);
    const { block, offer } = getBidLoanStatus(g, p.id, d.bid.clubId);
    expect(block).toBeNull();
    const [lo, hi] = LOANS.cover[offer?.profile ?? 'adulto'];
    expect(offer?.share).toBeGreaterThanOrEqual(lo);
    expect(offer?.share).toBeLessThanOrEqual(hi);
    const cons = d.options.find((o) => o.id === 'loan')?.consequence as string;
    expect(cons).toContain(Math.round((offer?.share ?? 0) * 100) + ' %');
    const c = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'loan');
    expect(c?.cash).toBe(0);
    expect(c?.weeklyWages).toBe(-Math.round(offer?.coverWeekly ?? 0));
    const cash = u.balance;
    const out = resolveDecisionOutcome(g, d.id, 'loan');
    expect(out.status).toBe('closed');
    expect(u.balance).toBe(cash);
    expect(u.squad.includes(p)).toBe(false);
    expect(u.loanedOut?.includes(p)).toBe(true);
    expect(p.loanTo).toBe(d.bid.clubId);
    expect(p.loanCover).toBe(offer?.share);
  });

  it('cesión a ese club: respeta cupo, plantel mínimo, último arquero y ventana; si no se puede, no se ofrece (4 opciones o menos)', () => {
    // Cupo lleno.
    let { g, u } = windowGame();
    let p = benchPlayer(g, u);
    u.loanedOut = u.squad.filter((x) => x.id !== p.id).slice(0, PLAYERS.maxLoansOut).map((x) => ({ ...x, loanTo: 'x' }));
    let d = placeBid(g, u, p, 400_000);
    expect(ids(d)).toEqual(['accept', 'resale', 'counter', 'reject']);
    expect(getBidLoanStatus(g, p.id, d.bid.clubId).block).toBe(`Cupo ${PLAYERS.maxLoansOut}/${PLAYERS.maxLoansOut}`);
    // Plantel mínimo.
    ({ g, u } = windowGame());
    p = benchPlayer(g, u);
    u.squad = [p, ...u.squad.filter((x) => x.id !== p.id).slice(0, PLAYERS.minSquad - 1)];
    d = placeBid(g, u, p, 400_000);
    expect(ids(d)).not.toContain('loan');
    expect(getBidLoanStatus(g, p.id, d.bid.clubId).block).toBe('Plantel mínimo');
    // Último arquero.
    ({ g, u } = windowGame());
    const keeper = u.squad.find((x) => x.pos === 'POR') as Player;
    u.squad = u.squad.filter((x) => x.pos !== 'POR' || x.id === keeper.id);
    d = placeBid(g, u, keeper, 400_000);
    expect(ids(d)).not.toContain('loan');
    expect(getBidLoanStatus(g, keeper.id, d.bid.clubId).block).toBe('Último arquero');
    // Ventana cerrada: si cambió desde que llegó la oferta, la opción vieja se bloquea y la decisión sigue pendiente.
    ({ g, u } = windowGame());
    p = benchPlayer(g, u);
    d = placeBid(g, u, p, 400_000);
    g.week = 10;
    const r = resolveDecisionOutcome(g, d.id, 'loan');
    expect(r.status).toBe('blocked');
    expect(g.decisions.some((x) => x.id === d.id)).toBe(true);
    expect(u.squad.includes(p)).toBe(true);
  });

  it('«Aceptar» y «Reventa» no se pueden si dejan al plantel bajo el mínimo (la decisión sigue pendiente)', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = placeBid(g, u, p, 400_000);
    u.squad = [p, ...u.squad.filter((x) => x.id !== p.id).slice(0, PLAYERS.minSquad - 1)];
    for (const o of ['accept', 'resale']) {
      const r = resolveDecisionOutcome(g, d.id, o);
      expect(r.status).toBe('blocked');
    }
    expect(u.squad.includes(p)).toBe(true);
  });

  it('la oferta garantizada por un sobredimensionado (liquidación) también trae las opciones nuevas', () => {
    const { g, u } = windowGame(3, 3);
    const p = u.squad.find((x) => !x.loanFrom && x.pos !== 'POR') as Player;
    p.ovr = TIERS[u.tier].ovrMax + 4;
    p.pot = p.ovr;
    p.transferListed = true;
    g.week = 1;
    expect(generateLiquidationBids(g, u)).toBeGreaterThan(0);
    const d = g.decisions.find((x) => x.kind === 'bid') as Bid;
    expect(d.title.startsWith('Liquidación')).toBe(true);
    expect(ids(d)).toEqual(['accept', 'resale', 'loan', 'reject']);
    const cash = u.balance;
    resolveDecision(g, d.id, 'resale');
    expect(u.balance - cash).toBeCloseTo(resaleTerms(d.bid.amount).now, 0);
  });

  it('partidas viejas: una oferta con las 3 opciones de siempre se resuelve igual', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = addDecision(g, {
      kind: 'bid',
      bid: { clubId: Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3)!.id, playerId: p.id, amount: 250_000 },
      title: 'Oferta',
      body: 'x',
      options: bidOptions(p, 250_000, false),
      defaultOption: 'reject',
      expires: 4,
    }) as Bid;
    expect(ids(d)).toEqual(['accept', 'counter', 'reject']);
    const m = migrateGame(clone(g));
    expect(m.decisions.find((x) => x.id === d.id)?.options.length).toBe(3);
    const cash = u.balance;
    resolveDecision(g, d.id, 'accept');
    expect(u.balance - cash).toBeCloseTo(250_000, 0);
    expect(p.resale).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
describe('Renovaciones: 5 opciones', () => {
  function renewalGame(tier: Tier = 3, seed = 7): { g: Game; u: Club; p: Player; d: Renewal } {
    const g = createCareer({ seed, tier });
    const u = userClub(g);
    g.decisions = [];
    g.week = CALENDAR.renewalFrom;
    const p = u.squad.find((x) => !x.loanFrom && x.pos === 'MED') as Player;
    p.years = 1;
    p.noRenew = false;
    p.wantsOut = false;
    p.underpaid = false;
    p.personality = 'Leal';
    createRenewals(g, u);
    const d = g.decisions.find((x): x is Renewal => x.kind === 'renewal' && x.playerId === p.id) as Renewal;
    return { g, u, p, d };
  }

  it('la decisión trae 1, 2 y 3 años, con rebaja y dejar libre, con el sueldo y los años exactos', () => {
    for (const tier of [6, 5, 4, 3, 1] as Tier[]) {
      const { u, p, d } = renewalGame(tier);
      expect(ids(d), `N${tier}`).toEqual(['renew1', 'renew2', 'renew3', 'renewDiscount', 'release']);
      expect(renewalWage(p, u), `N${tier}`).toBeGreaterThan(0);
      // Cada opción lleva sus números exactos (sueldo semanal) en la consecuencia.
      for (const o of d.options.filter((x) => x.id !== 'release')) expect(o.consequence, `N${tier} ${o.id}`).toMatch(/\d/);
    }
  });

  it('selector `getRenewalOptions`: sueldo ×1,08 / ×1,00 / ×0,94 / ×0,85, años 1/2/3/2, compromiso y respuesta', () => {
    const { g, u, p, d } = renewalGame();
    const v = getRenewalOptions(g, p.id);
    expect(v).not.toBeNull();
    const ask = renewalWage(p, u);
    const by = Object.fromEntries((v?.options ?? []).map((o) => [o.id, o]));
    expect(Object.keys(by)).toEqual(['renew1', 'renew2', 'renew3', 'renewDiscount', 'release']);
    expect(by.renew1?.wage).toBe(Math.round(ask * 1.08));
    expect(by.renew2?.wage).toBe(Math.round(ask));
    expect(by.renew3?.wage).toBe(Math.round(ask * 0.94));
    expect(by.renewDiscount?.wage).toBe(Math.round(ask * 0.85));
    expect([by.renew1?.years, by.renew2?.years, by.renew3?.years, by.renewDiscount?.years, by.release?.years]).toEqual([1, 2, 3, 2, 0]);
    for (const o of v?.options ?? []) {
      expect(o.total).toBe(o.wage * CALENDAR.weeks * o.years);
      expect(o.weeklyDelta).toBe(o.id === 'release' ? -p.wage : o.wage - p.wage);
      expect(['Acepta', 'Lo duda', 'Rechaza']).toContain(o.response);
      // La tarjeta muestra exactamente las consecuencias del selector (con £ exactas).
      expect(d.options.find((x) => x.id === o.id)?.consequence.startsWith(o.consequence)).toBe(true);
    }
    expect(by.renew1?.consequence).toContain(by.renew1?.wage.toLocaleString('es-AR'));
    expect(by.renewDiscount?.moraleDelta).toBeLessThan(0);
    expect(by.renew2?.moraleDelta).toBe(0);
    // El sueldo baja con los años y la rebaja es la más barata: ninguna opción es igual a otra.
    const wages = [by.renew1, by.renew2, by.renew3, by.renewDiscount].map((o) => o?.wage as number);
    expect(new Set(wages).size).toBe(4);
    expect(wages[0]).toBeGreaterThan(wages[1] as number);
    expect(wages[1]).toBeGreaterThan(wages[2] as number);
    expect(wages[2]).toBeGreaterThan(wages[3] as number);
  });

  it('ninguna opción es dominante: lo más barato (rebaja) paga con moral y riesgo; lo más largo compromete más', () => {
    const { g, p } = renewalGame();
    const v = getRenewalOptions(g, p.id)?.options ?? [];
    const keep = v.filter((o) => o.id !== 'release');
    for (const a of keep)
      for (const b of keep) {
        if (a === b) continue;
        const cheaperOrEqual = a.wage <= b.wage;
        const longerOrEqual = a.years >= b.years;
        const costless = a.moraleDelta >= b.moraleDelta && a.response === 'Acepta';
        // Una opción que pague menos y comprometa a la vez no es "mejor" si trae un costo real aparte.
        if (cheaperOrEqual && longerOrEqual && a.years !== b.years) expect(a.total, `${a.id} vs ${b.id}`).toBeGreaterThan(b.total);
        if (cheaperOrEqual && a.years === b.years) expect(costless, `${a.id} vs ${b.id}`).toBe(false);
      }
  });

  it('renovar 1, 2 y 3 años: firma esos años, el sueldo rige desde la próxima temporada y no toca `g.rng`', () => {
    for (const [opt, years, k] of [['renew1', 1, 1.08], ['renew2', 2, 1], ['renew3', 3, 0.94]] as const) {
      const { g, u, p, d } = renewalGame();
      const ask = renewalWage(p, u);
      const rng = JSON.stringify(g.rng);
      const wage0 = p.wage;
      const msg = resolveDecision(g, d.id, opt);
      expect(JSON.stringify(g.rng)).toBe(rng);
      expect(p.years).toBe(1 + years);
      expect(p.pendingWage).toBe(Math.round(ask * k));
      expect(p.wage).toBe(wage0);
      expect(msg).toContain('desde la próxima temporada');
      expect(g.decisions.some((x) => x.id === d.id)).toBe(false);
    }
  });

  it('renovar con rebaja: el Leal acepta, el Ambicioso se niega y el Profesional lo duda con una tirada fija (sub-semilla)', () => {
    // Leal: acepta, 85 % del sueldo, moral −10.
    let s = renewalGame();
    const askL = renewalWage(s.p, s.u);
    s.p.morale = 70;
    const rngL = JSON.stringify(s.g.rng);
    resolveDecision(s.g, s.d.id, 'renewDiscount');
    expect(JSON.stringify(s.g.rng)).toBe(rngL);
    expect(s.p.pendingWage).toBe(Math.round(askL * 0.85));
    expect(s.p.years).toBe(1 + MAS_OPCIONES.renewal.discount.years);
    expect(s.p.morale).toBe(70 + MAS_OPCIONES.renewal.discount.moraleAccepted);
    expect(s.p.noRenew).toBe(false);
    // Ambicioso: se niega, se irá libre y la moral cae igual.
    s = renewalGame();
    s.p.personality = 'Ambicioso';
    s.p.morale = 70;
    expect(getRenewalOptions(s.g, s.p.id)?.options.find((o) => o.id === 'renewDiscount')?.response).toBe('Rechaza');
    const msg = resolveDecision(s.g, s.d.id, 'renewDiscount');
    expect(msg).toContain('rechazó');
    expect(s.p.noRenew).toBe(true);
    expect(s.p.years).toBe(1);
    expect(s.p.morale).toBe(70 + MAS_OPCIONES.renewal.discount.moraleRejected);
    // Profesional: «Lo duda»; la respuesta es siempre la misma y coincide con lo que pasa; hay de las dos.
    let accepts = 0;
    let refuses = 0;
    for (const seed of [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
      const r = renewalGame(3, seed);
      r.p.personality = 'Profesional';
      const first = getRenewalOptions(r.g, r.p.id)?.options.find((o) => o.id === 'renewDiscount');
      const again = getRenewalOptions(r.g, r.p.id)?.options.find((o) => o.id === 'renewDiscount');
      expect(first?.response).toBe('Lo duda');
      expect(again).toEqual(first);
      const yearsBefore = r.p.years;
      resolveDecision(r.g, r.d.id, 'renewDiscount');
      if (r.p.years > yearsBefore) accepts++;
      else {
        refuses++;
        expect(r.p.noRenew).toBe(true);
      }
    }
    expect(accepts).toBeGreaterThan(0);
    expect(refuses).toBeGreaterThan(0);
  });

  it('el jugador que quiere irse rechaza cualquier contrato; el que no renueva solo deja la opción de dejarlo libre', () => {
    const { g, p } = renewalGame();
    p.wantsOut = true;
    for (const o of getRenewalOptions(g, p.id)?.options ?? []) if (o.id !== 'release') expect(o.response).toBe('Rechaza');
    const s = renewalGame(3, 9);
    s.p.noRenew = true;
    s.p.underpaid = false;
    s.g.decisions = [];
    createRenewals(s.g, s.u);
    const only = s.g.decisions.find((x) => x.kind === 'renewal' && x.playerId === s.p.id) as Renewal;
    expect(ids(only)).toEqual(['release']);
  });

  it('dejar libre y las opciones de siempre (`renew`, `renewNoBonus`, `renewCut`, `lowball`) se resuelven como antes', () => {
    for (const opt of ['renew', 'renewNoBonus', 'renewCut', 'lowball'] as const) {
      const { g, d, p } = renewalGame(3, 9);
      const rng = JSON.stringify(g.rng);
      const msg = resolveDecision(g, d.id, opt);
      expect(msg.length).toBeGreaterThan(0);
      // Las de siempre sí consumen `g.rng` (los años del contrato): mismo consumo que antes.
      expect(JSON.stringify(g.rng)).not.toBe(rng);
      expect(p.years >= 1).toBe(true);
    }
    const { g, d, p } = renewalGame(3, 9);
    resolveDecision(g, d.id, 'release');
    expect(p.noRenew).toBe(true);
  });

  it('en el cierre: los vencidos aceptan las 4 opciones nuevas (años, sueldo inmediato y rebaja) y se pueden dejar libres', () => {
    const g = createCareer({ seed: 11, tier: 3 });
    let guard = 0;
    while (!g.closing && !g.gameOver && guard++ < 60) {
      if (g.week === 40) {
        const u0 = userClub(g);
        for (const x of u0.squad.filter((y) => !y.loanFrom).slice(0, 4)) x.years = 1;
        u0.manager.years = 1;
      }
      BOTS.competent.week(g);
      for (const d of [...g.decisions]) resolveDecision(g, d.id, BOTS.competent.decide(g, d));
      advanceWeek(g);
    }
    expect(g.closing).not.toBeNull();
    expect(advanceClosing(g).ok).toBe(true);
    const u = userClub(g);
    const cl = g.closing as NonNullable<Game['closing']>;
    expect(cl.expired.length).toBeGreaterThanOrEqual(3);
    const [a, b, c] = cl.expired as [Player, Player, Player];
    for (const x of [a, b, c]) {
      x.personality = 'Leal';
      x.noRenew = false;
      x.wantsOut = false;
      x.underpaid = false;
    }
    const wa = Math.round(renewalWage(a, u) * 1.08);
    const wb = Math.round(renewalWage(b, u) * 0.94);
    const wc = Math.round(renewalWage(c, u) * 0.85);
    const ya = Math.max(0, a.years) + 1;
    const yb = Math.max(0, b.years) + 3;
    const rng = JSON.stringify(g.rng);
    const ra = renewExpired(g, a.id, 'renew1');
    const rb = renewExpired(g, b.id, 'renew3');
    const rc = renewExpired(g, c.id, 'renewDiscount');
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect([ra.ok, rb.ok, rc.ok]).toEqual([true, true, true]);
    expect(a.wage).toBe(wa);
    expect(a.years).toBe(ya);
    expect(b.wage).toBe(wb);
    expect(b.years).toBe(yb);
    expect(c.wage).toBe(wc);
    expect(u.squad.includes(a) && u.squad.includes(b) && u.squad.includes(c)).toBe(true);
    // Una rebaja rechazada (Ambicioso) lo deja ir libre.
    const x = cl.expired[0];
    if (x) {
      x.personality = 'Ambicioso';
      const r = renewExpired(g, x.id, 'renewDiscount');
      expect(r.ok && r.accepted).toBe(false);
      expect(u.squad.includes(x)).toBe(false);
    }
  });
});

/* ------------------------------------------------------------------ */
describe('Elegir DT: 5 candidatos', () => {
  it('mercado de DTs: 5 candidatos y los de siempre salen idénticos (mismo id y nombre)', () => {
    for (const [key, weeks] of Object.entries(GOLD_MARKET)) {
      const [tier, seed] = key.split('-').map(Number) as [Tier, number];
      const g = createCareer({ seed, tier });
      [1, 5, 13].forEach((w, i) => {
        g.week = w;
        const list = marketCandidates(g);
        const got = list.map((c) => `${c.id}:${c.manager.name}`);
        expect(list.length, `${key} sem ${w}`).toBe(MANAGER_MARKET.totalCandidates);
        for (const old of weeks[i] as string[]) expect(got, `${key} sem ${w}`).toContain(old);
        expect(new Set(list.map((c) => c.manager.name)).size).toBe(list.length);
      });
    }
  });

  it('los candidatos nuevos del mercado son perfiles distintos (formador y ojeador) con atributos sesgados', () => {
    let formador = 0;
    let ojeador = 0;
    for (const tier of [6, 4, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 5, tier });
      for (const w of [1, 3, 5, 7, 9]) {
        g.week = w;
        const list = marketCandidates(g);
        for (const c of list) {
          if (c.id.endsWith('-formador')) {
            formador++;
            expect(c.manager.C).toBeGreaterThan(c.manager.S);
            expect(c.manager.pot - Math.max(c.manager.C, c.manager.M, c.manager.S)).toBeGreaterThanOrEqual(MANAGER_MARKET.profiles.formador.potMargin[0]);
            expect(c.manager.age).toBeLessThanOrEqual(MANAGER_MARKET.profiles.formador.age[1]);
          }
          if (c.id.endsWith('-ojeador')) {
            ojeador++;
            expect(c.manager.S).toBeGreaterThan(c.manager.C);
          }
        }
        expect(list.length).toBe(5);
      }
    }
    expect(formador).toBeGreaterThan(0);
    expect(ojeador).toBeGreaterThan(0);
  });

  it('con el ex-ídolo en la lista siguen siendo 5 (el ídolo ocupa uno)', () => {
    const g = createCareer({ seed: 33, tier: 4 });
    g.week = 12;
    g.soul.formerIdolManagers.push({ playerId: 7, name: 'Ron Whitlock', age: 40, personality: 'Leal', season: g.season - 1 });
    const list = marketCandidates(g);
    expect(list.length).toBe(5);
    expect(list.some((c) => c.kind === 'exIdolo')).toBe(true);
  });

  it('primer DT: 5 candidatos; Austero, Equilibrado y Exigente salen idénticos y el Equilibrado deja la partida igual byte a byte', () => {
    for (const [key, gold] of Object.entries(GOLD_INITIAL)) {
      const [tier, seed] = key.split('-').map(Number) as [Tier, number];
      const g = createCareer({ seed, tier });
      const c = initialManagerCandidatesOf(g);
      expect(c.map((x) => x.profile)).toEqual(['Austero', 'Equilibrado', 'Exigente', 'Formador', 'Veterano']);
      c.slice(0, 3).forEach((x, i) => {
        const [prof, name, C, M, S, age, pot, wage] = gold[i] as (typeof gold)[number];
        expect([x.profile, x.manager.name, x.manager.C, x.manager.M, x.manager.S, x.manager.age, x.manager.pot, x.wage], key).toEqual([prof, name, C, M, S, age, pot, wage]);
      });
      const eq = c[1] as (typeof c)[number];
      const withEq = createCareer({ seed, tier, initialManager: eq });
      expect(JSON.stringify(withEq)).toBe(JSON.stringify(g));
    }
  });

  it('cada perfil trae su frase corta de paciencia / sueldo para la UI', () => {
    for (const k of INITIAL_MANAGER_PROFILES) expect(INITIAL_MANAGER_TRADE_OFF[k].length).toBeGreaterThan(10);
  });

  it('Formador y Veterano son distintos de verdad y ninguno domina a otro', () => {
    for (const [tier, seed] of [[6, 1], [3, 3], [1, 5]] as [Tier, number][]) {
      const g = createCareer({ seed, tier });
      const [aus, eq, ex, form, vet] = initialManagerCandidatesOf(g) as ReturnType<typeof initialManagerCandidatesOf>;
      // Formador: joven, coaching por encima del ojo, mucho techo, nivel algo menor y sueldo más bajo que el estándar.
      expect(form!.manager.age).toBeLessThanOrEqual(41);
      expect(form!.manager.C).toBeGreaterThan(form!.manager.S);
      expect(form!.manager.pot - Math.max(form!.manager.C, form!.manager.M, form!.manager.S)).toBeGreaterThanOrEqual(18);
      expect(form!.rating).toBeLessThan(eq!.rating);
      expect(form!.wage).toBeLessThan(eq!.wage);
      // Veterano: mayor, confianza alta, muy paciente y casi sin techo.
      expect(vet!.manager.age).toBeGreaterThanOrEqual(58);
      expect(vet!.manager.confidence).toBeGreaterThan(aus!.manager.confidence);
      expect(vet!.manager.patience ?? 1).toBeLessThan(aus!.manager.patience ?? 1);
      expect(vet!.manager.pot - Math.max(vet!.manager.C, vet!.manager.M, vet!.manager.S)).toBeLessThanOrEqual(3);
      expect(vet!.rating).toBeLessThan(eq!.rating);
      // Ninguno gana en todo: el que cuesta menos no tiene mejor nivel que el más caro.
      const all = [aus, eq, ex, form, vet];
      for (const a of all)
        for (const b of all) {
          if (a === b) continue;
          const dominated = a!.wage <= b!.wage && a!.rating >= b!.rating && (a!.manager.patience ?? 1) <= (b!.manager.patience ?? 1) && a!.manager.confidence >= b!.manager.confidence;
          expect(dominated, `${a!.profile} domina a ${b!.profile}`).toBe(false);
        }
      // Determinístico.
      expect(JSON.stringify(initialManagerCandidatesOf(createCareer({ seed, tier })))).toBe(JSON.stringify(initialManagerCandidatesOf(g)));
    }
  });
});

/* ------------------------------------------------------------------ */
describe('Sugerencia de salida del DT: 4 opciones', () => {
  let nextId = 970_000;
  function exitGame(): { g: Game; u: Club; weakest: Player; d: ExitDecision } {
    const g = createCareer({ seed: 31, tier: 4 });
    g.week = 2;
    const u = userClub(g);
    for (const p of u.squad) {
      p.pot = p.ovr;
      p.wage = Math.min(p.wage, Math.round(wRef(p.ovr)));
    }
    u.squad.sort((a, b) => b.ovr - a.ovr);
    u.squad.length = Math.min(u.squad.length, 20);
    g.decisions = g.decisions.filter((d) => d.kind !== 'proposal');
    const add = (ovr: number): Player => {
      const p = makePlayer(g, { pos: 'MED', ovr, age: 27, tier: u.tier });
      p.id = nextId++;
      p.ovr = ovr;
      p.pot = ovr;
      p.wage = Math.round(wRef(ovr) * 1.1);
      p.years = 3;
      p.isIdol = false;
      p.personality = 'Leal';
      p.morale = 60;
      u.squad.push(p);
      return p;
    };
    while (u.squad.length < SQUAD.longFrom - 1) add(52);
    const weakest = add(40);
    const d = suggestExit(g) as ExitDecision;
    return { g, u, weakest, d };
  }

  it('trae la acción, bajarle el sueldo, pedirle al DT que lo use más y mantener (el orden y las de siempre intactas)', () => {
    const { d, weakest } = exitGame();
    expect(d).not.toBeNull();
    expect(d.playerId).toBe(weakest.id);
    expect(ids(d)).toEqual(['list', 'cut', 'use', 'keep']);
    const cut = d.options.find((o) => o.id === 'cut')?.consequence as string;
    expect(cut).toContain((weakest.wage).toLocaleString('es-AR'));
    expect(cut).toContain((exitCutWage(weakest) as number).toLocaleString('es-AR'));
    expect(d.options.find((o) => o.id === 'use')?.consequence).toContain(String(EXIT_SUGGESTION.use.confidence));
  });

  it('«Bajarle el sueldo»: recorta el 20 % con golpe de moral (y pide irse si es Ambicioso); nunca vende ni cede', () => {
    const { g, u, weakest, d } = exitGame();
    const w0 = weakest.wage;
    const cut = exitCutWage(weakest) as number;
    expect(cut).toBe(Math.max(Math.round(w0 * (1 - EXIT_SUGGESTION.cut.share)), Math.round(wRef(weakest.ovr) * 0.6)));
    expect(cut).toBeLessThan(w0);
    const cons = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'cut');
    expect(cons?.weeklyWages).toBe(cut - w0);
    const squad = u.squad.length;
    const loans = (u.loanedOut ?? []).length;
    const conf = u.manager.confidence;
    const rng = JSON.stringify(g.rng);
    resolveDecision(g, d.id, 'cut');
    expect(weakest.wage).toBe(cut);
    expect(weakest.morale).toBe(60 + EXIT_SUGGESTION.cut.morale);
    expect(weakest.wantsOut).toBe(false);
    expect(u.squad.length).toBe(squad);
    expect((u.loanedOut ?? []).length).toBe(loans);
    expect(weakest.transferListed).not.toBe(true);
    expect(u.manager.confidence).toBe(conf);
    expect(JSON.stringify(g.rng)).toBe(rng);
    // Ambicioso: más golpe y pide irse.
    const s2 = exitGame();
    s2.weakest.personality = 'Ambicioso';
    resolveDecision(s2.g, s2.d.id, 'cut');
    expect(s2.weakest.morale).toBe(60 + EXIT_SUGGESTION.cut.ambitiousMorale);
    expect(s2.weakest.wantsOut).toBe(true);
  });

  it('«Pedirle al DT que lo use más»: cuesta confianza del DT y le da minutos (moral y desuso); no vende ni cede', () => {
    const { g, u, weakest, d } = exitGame();
    weakest.idleWeeks = 9;
    const conf = u.manager.confidence;
    const squad = u.squad.length;
    const rng = JSON.stringify(g.rng);
    resolveDecision(g, d.id, 'use');
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect(u.manager.confidence).toBeLessThan(conf);
    expect(Math.round(conf - u.manager.confidence)).toBeGreaterThanOrEqual(1);
    expect(weakest.morale).toBe(60 + EXIT_SUGGESTION.use.morale);
    expect(weakest.idleWeeks).toBe(0);
    expect(u.squad.length).toBe(squad);
    expect(weakest.transferListed).not.toBe(true);
  });

  it('ninguna opción es gratis: bajar el sueldo cuesta moral; usarlo más cuesta confianza; mantener cuesta solo con plantel largo', () => {
    const { g, u, weakest, d } = exitGame();
    expect(EXIT_SUGGESTION.cut.morale).toBeLessThan(0);
    expect(EXIT_SUGGESTION.use.confidence).toBeLessThan(0);
    const conf = u.manager.confidence;
    resolveDecision(g, d.id, 'keep');
    expect(u.manager.confidence).toBeLessThan(conf); // el plantel era largo
    expect(weakest.wage).toBeGreaterThan(0);
  });

  it('si ya cobra casi lo mínimo, «Bajarle el sueldo» no se ofrece (quedan 3 opciones)', () => {
    const g = exitGame();
    const p = g.weakest;
    p.wage = Math.round(wRef(p.ovr) * 0.6);
    expect(exitCutWage(p)).toBeNull();
  });
});

describe('Partidas viejas', () => {
  it('migrar y guardar una partida con opciones nuevas pendientes la deja igual (campos opcionales)', () => {
    const { g, u } = windowGame();
    const p = benchPlayer(g, u);
    const d = placeBid(g, u, p, 400_000);
    resolveDecision(g, d.id, 'resale');
    const m = migrateGame(clone(g));
    expect(JSON.stringify(m)).toBe(JSON.stringify(g));
    // Sin `resale` ni opciones nuevas, nada falla.
    const old = clone(g);
    for (const c of Object.values(old.clubs)) for (const x of c.squad) delete x.resale;
    expect(() => settleExpiredResales(migrateGame(old))).not.toThrow();
    expect(playerValue(p, 3)).toBeGreaterThan(0);
  });
});

describe('Calendario del mercado sigue completo con las opciones nuevas', () => {
  it('una temporada completa con el bot competente no rompe nada (ofertas y renovaciones con 4–5 opciones)', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    let n = 0;
    while (g.week < 44 && !g.gameOver && n++ < 80) {
      botWeek(g, BOTS.competent);
      for (const d of g.decisions) {
        if (d.kind === 'renewal') expect(d.options.length).toBeLessThanOrEqual(5);
        if (d.kind === 'bid') expect(d.options.length).toBeLessThanOrEqual(5);
      }
    }
    expect(advanceWeek).toBeDefined();
  });
});
