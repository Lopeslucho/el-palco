/**
 * Bloque 5 · Fase 3 — Mercado vivo.
 *
 * - Tandas de pedidos del DT en cada semana de la ventana (el presupuesto elegido es el techo total; la primera
 *   tanda gasta ~la mitad). La cantidad depende del DT (scouting, confianza, perfil) y del escalón; los límites reales
 *   (plantel, techo, masa salarial, cesiones) los pone `generateProposals`. Vetar libera ese puesto una semana.
 * - Ofertas por tus jugadores según la NECESIDAD del comprador y su caja; contraoferta; tope de titulares vendidos.
 * - N6–N5: traspasos chicos entre clubes IA ("compensación"), con tope por jugador como % del ingreso anual.
 *
 * Todo el azar sale de sub-semillas (partida + temporada + semana + etiqueta): nunca consume `g.rng`.
 */
import { createRng, hashSeed, chance, int, next, range, type RngState } from './rng';
import { AI, CALENDAR, LOANS, MAS_OPCIONES, MERCADO_VIVO, PLAYERS, SQUAD, TIERS, TRANSFERS, WINDOW_BUDGET, type BudgetTier, type Tier } from './tiers.config';
import type { Bid, Club, Decision, Game, MercadoVivoState, Player, Pos } from './types';
import { approvalBand } from './economy';
import { aiWageTarget } from './ai';
import { plannedXI, weeklyWages } from './players';
import { classicKind, markLegendExit } from './soul';
import { stdManagerLevel } from './managerMarket';
import { ffpTransferRoom } from './ffp';
import { resaleTerms, settleResaleOnSale } from './reventa';
import { getBidLoanStatus, loanBlockMessage } from './loans';
import { playerValue, roundMoney, wRef } from './valuation';
import { addDecision, addNews, club as getClub, fmtExact, fmtExactWeekly, userClub } from './util';
import { activeWindowBudget, canSellWithoutBreakingSquad, currentWindow, generateProposals, inWindow, returnSaleToCeiling, sellPlayer, squadSaleBlock, valueOf, windowEnd } from './transfers';

const MIN_BY_POS: Record<Pos, number> = { POR: 2, DEF: 6, MED: 6, DEL: 4 };
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * clamp01(t);

/** Sub-semilla del mercado vivo (nunca toca `g.rng`). */
export function mercadoRng(g: Game, tag: string, extra: string | number = 0): RngState {
  return createRng(hashSeed(g.seed, g.season, g.week, 'mercado-vivo', tag, extra));
}

/* ------------------------------------------------------------------ */
/* Estado de la ventana                                                */
/* ------------------------------------------------------------------ */

/** Estado del mercado de la ventana en curso (se crea o reinicia al entrar en una ventana nueva). Fuera de ventana: null. */
export function mercadoState(g: Game): MercadoVivoState | null {
  const w = currentWindow(g.week);
  if (w === null) return null;
  const cur = g.mercado;
  if (cur && cur.season === g.season && cur.window === w) return cur;
  const [a, b] = CALENDAR.windows[w];
  g.mercado = { season: g.season, window: w, tandas: 0, totalTandas: b - a + 1, vetoes: 0, freed: [], startersSold: 0, replace: [], aiSwaps: 0 };
  return g.mercado;
}

/** Lo que muestra la franja de Mercado. */
export interface MercadoStatus {
  open: boolean;
  tanda: number;
  totalTandas: number;
  pendingRequests: number;
  startersSold: number;
  maxStartersSold: number;
}

export function getMercadoStatus(g: Game): MercadoStatus {
  const cur = g.mercado;
  const w = currentWindow(g.week);
  const st = cur && w !== null && cur.season === g.season && cur.window === w ? cur : null;
  return {
    open: w !== null,
    tanda: st?.tandas ?? 0,
    totalTandas: st?.totalTandas ?? (w !== null ? (CALENDAR.windows[w][1] - CALENDAR.windows[w][0] + 1) : 0),
    pendingRequests: g.decisions.filter((d) => d.kind === 'proposal').length,
    startersSold: st?.startersSold ?? 0,
    maxStartersSold: MERCADO_VIVO.bids.maxStartersSold,
  };
}

/** Veto de un pedido: el DT no vuelve a pedir ese puesto hasta pasada esta semana, y desde el 3.er veto pide menos. */
export function noteVeto(g: Game, pos: Pos): void {
  const st = mercadoState(g);
  if (!st) return;
  st.vetoes++;
  st.freed.push({ pos, week: g.week });
}

/* ------------------------------------------------------------------ */
/* Tandas del DT                                                       */
/* ------------------------------------------------------------------ */

/** Perfil del DT según su paciencia: Exigente (impaciente) pide más; Austero (paciente) pide menos. */
export function dtProfileFactor(club: Club): number {
  const k = club.manager.patience ?? 1;
  return k >= 1.3 ? MERCADO_VIVO.profile.exigente : k <= 0.8 ? MERCADO_VIVO.profile.austero : 1;
}

/** Cuánto pide el DT frente a uno estándar: scouting, confianza y perfil (1 = estándar). */
export function dtBatchFactor(club: Club): number {
  const m = club.manager;
  const M = MERCADO_VIVO;
  const scouting = Math.max(M.scoutingMin, Math.min(M.scoutingMax, 1 + M.scoutingK * (m.S - stdManagerLevel(club.tier))));
  const confidence = M.confidenceBase + M.confidenceSlope * clamp01(m.confidence / 100);
  return scouting * confidence * dtProfileFactor(club);
}

/** Pedidos esperados en una tanda (sin el azar del redondeo). */
export function expectedBatchSize(g: Game, club: Club, first: boolean): number {
  const tier: BudgetTier = club.windowBudget?.tier ?? WINDOW_BUDGET.standard;
  const st = mercadoState(g);
  const vetoes = st && st.vetoes >= MERCADO_VIVO.vetoesBeforeLess ? MERCADO_VIVO.vetoFactor : 1;
  const weight = first ? MERCADO_VIVO.firstBatchWeight : MERCADO_VIVO.laterBatchWeight;
  return MERCADO_VIVO.batchBase[tier] * weight * dtBatchFactor(club) * vetoes;
}

export interface BatchPlan {
  count: number;
  /** Fracción del techo sin comprometer que puede usar esta tanda. */
  share: number;
  /** Puestos que hay que reponer primero (venta de un titular). */
  replace: Pos[];
  /** Plazo de cada pedido: semana (siempre >= semana actual + 1). */
  expiresFor: (index: number) => number;
}

/**
 * Plan de la tanda: `visible` es la semana en que el presidente la ve (la actual si fijó el presupuesto hoy; la
 * siguiente si se genera al avanzar). Todo pedido vence en 1–2 semanas y siempre en w+1 o después.
 */
export function planBatch(g: Game, club: Club, o: { first: boolean; visible: number; replaceOnly?: boolean }): BatchPlan {
  const st = mercadoState(g);
  const replace = st ? [...st.replace] : [];
  const rng = mercadoRng(g, 'tanda', st?.tandas ?? 0);
  const e = o.replaceOnly ? 0 : expectedBatchSize(g, club, o.first);
  let count = Math.floor(e) + (chance(rng, e - Math.floor(e)) ? 1 : 0);
  // Austeridad solo pide si hay necesidad (titulares bajo el piso de la división o plantel corto): entonces, al menos 1 en la primera tanda.
  if (club.windowBudget?.tier === 'Austeridad') {
    const floor = TIERS[club.tier].ovrMin + 1;
    const needy = club.squad.length < PLAYERS.minSquad || plannedXI(club).some((x) => x.eff < floor);
    count = needy ? Math.max(count, o.first ? 1 : 0) : 0;
  }
  count = Math.max(count, replace.length);
  const left = st ? Math.max(1, st.totalTandas - st.tandas) : 1;
  const share = o.first ? MERCADO_VIVO.firstBatchShare : o.replaceOnly ? 0.5 : 1 / left;
  const [wmin, wmax] = MERCADO_VIVO.proposalWeeks;
  const cap = Math.max(g.week + 1, windowEnd(g.week));
  const expiresFor = (i: number): number => {
    const r = mercadoRng(g, 'plazo', `${st?.tandas ?? 0}-${i}`);
    return Math.min(cap, Math.max(g.week + 1, o.visible + int(r, wmin, wmax) - 1));
  };
  return { count, share, replace, expiresFor };
}

/** Anota que la tanda se hizo (y cuándo se ve). Los puestos de reemplazo ya pedidos se dan por atendidos. */
export function noteBatch(g: Game, visible: number, replaced: Pos[], counts = true): void {
  const st = mercadoState(g);
  if (!st) return;
  if (counts) st.tandas++;
  st.lastVisible = Math.max(st.lastVisible ?? 0, visible);
  for (const pos of replaced) {
    const i = st.replace.indexOf(pos);
    if (i >= 0) st.replace.splice(i, 1);
  }
}

/** Puestos que el DT no debe pedir hoy: los vetados esta semana o la anterior (queda libre una semana). */
export function freedPositions(g: Game): Pos[] {
  const st = mercadoState(g);
  return st ? st.freed.filter((f) => f.week >= g.week).map((f) => f.pos) : [];
}

/** El DT pide el reemplazo de un titular vendido: hoy mismo si la ventana sigue abierta (y queda tiempo para decidir). */
function requestReplacement(g: Game, club: Club, pos: Pos): void {
  const st = mercadoState(g);
  if (!st) return;
  st.replace.push(pos);
  if (!activeWindowBudget(g, club) || windowEnd(g.week) <= g.week) return;
  generateProposals(g, club, { first: false, visible: g.week, replaceOnly: true });
}

/** Tandas siguientes (semanas 2.. de la ventana): se generan al avanzar y se ven la semana siguiente. */
function laterBatch(g: Game, club: Club): void {
  const st = mercadoState(g);
  if (!st || !activeWindowBudget(g, club) || windowEnd(g.week) <= g.week) return;
  // Si la tanda anterior ya se ve la semana que viene (presupuesto estándar), esta semana no suma otra.
  if (st.lastVisible !== undefined && st.lastVisible >= g.week + 1) return;
  if (st.tandas >= st.totalTandas) return;
  generateProposals(g, club, { first: false, visible: g.week + 1 });
}

/* ------------------------------------------------------------------ */
/* Necesidad del comprador                                             */
/* ------------------------------------------------------------------ */

interface ClubNeedProfile {
  /** OVR efectivo del titular más flojo de cada puesto. */
  weak: Record<Pos, number>;
  count: Record<Pos, number>;
}

function needProfile(club: Club): ClubNeedProfile {
  const weak: Record<Pos, number> = { POR: Infinity, DEF: Infinity, MED: Infinity, DEL: Infinity };
  for (const x of plannedXI(club)) weak[x.pos] = Math.min(weak[x.pos], x.eff);
  const count: Record<Pos, number> = { POR: 0, DEF: 0, MED: 0, DEL: 0 };
  for (const p of club.squad) if (!p.loanFrom) count[p.pos]++;
  return { weak, count };
}

export interface BuyerNeed {
  need: number;
  kind: 'titular' | 'cobertura' | 'promesa';
}

/**
 * Cuánto necesita el comprador a este jugador: sería titular (mejora el XI), le falta cobertura en el puesto o es una
 * promesa con potencial para su división. 0 = no oferta.
 */
export function buyerNeed(buyer: Club, p: Player, prof: ClubNeedProfile = needProfile(buyer), sellerTier: Tier = buyer.tier): BuyerNeed {
  const B = MERCADO_VIVO.bids;
  const t = TIERS[buyer.tier];
  if (!servesBuyer(buyer, p, sellerTier)) return { need: 0, kind: 'titular' };
  let best: BuyerNeed = { need: 0, kind: 'titular' };
  const gain = p.ovr - prof.weak[p.pos];
  if (gain >= 1) best = { need: lerp(B.starterNeedMin, 1, (gain - 1) / 6), kind: 'titular' };
  if (prof.count[p.pos] <= MIN_BY_POS[p.pos] && p.ovr >= t.ovrMin - 3 && B.depthNeed > best.need) best = { need: B.depthNeed, kind: 'cobertura' };
  if (p.age <= 21 && p.pot >= t.ovrMin - 4 && p.pot - p.ovr >= 8 && B.prospectNeed > best.need) best = { need: B.prospectNeed, kind: 'promesa' };
  return best;
}

/**
 * ¿Le sirve el jugador a un comprador de división superior a la del vendedor? Solo si está cerca del nivel de su
 * división (OVR ≥ mínimo − `aboveMargin`) o es joven (≤ `prospectAge`) con potencial que llegue a su división.
 * Los compradores de la misma división del vendedor no tienen este filtro.
 */
export function servesBuyer(buyer: Club, p: Player, sellerTier: Tier): boolean {
  if (buyer.tier >= sellerTier || TIERS[sellerTier].paidTransfers) return true;
  const min = TIERS[buyer.tier].ovrMin;
  const B = MERCADO_VIVO.bids;
  return p.ovr >= min - B.aboveMargin || (p.age <= B.prospectAge && p.pot >= min);
}

/** Divisiones compradoras para un club de `tier`: la misma y hasta `tiersAbove` por encima, solo con traspasos pagos. */
export function buyerTiers(tier: Tier): Tier[] {
  const out: Tier[] = [];
  for (let d = 0; d <= MERCADO_VIVO.bids.tiersAbove; d++) {
    const t = tier - d;
    if (t >= 1 && TIERS[t as Tier].paidTransfers) out.push(t as Tier);
  }
  return out;
}

interface BuyerOption {
  buyer: Club;
  need: BuyerNeed;
  amount: number;
  reserve: number;
}

/**
 * Precio base de la oferta: el valor del jugador en la división del VENDEDOR (antes N6–N5 lo valuaban con los precios
 * de la división del comprador; N4–N1 no cambian) y, en N6–N5, con un plus por la calidad del comprador (por división de
 * diferencia). La necesidad y la caja del comprador entran después, en el múltiplo (`bidMin`..`bidMax`).
 */
function baseValue(club: Club, buyer: Club, p: Player): number {
  if (TIERS[club.tier].paidTransfers) return valueOf(p, club);
  return valueOf(p, club) * (1 + MERCADO_VIVO.bids.buyerQualityPlus * Math.max(0, club.tier - buyer.tier));
}

/**
 * Tope de una oferta de N6–N5 (en N4–N1 no hay): fracción del ingreso anual de la división del vendedor y `maxWageYears` años del sueldo de mercado
 * de su OVR (así un juvenil con sueldo mínimo no se vende por 13 años de sueldo).
 */
export const bidCap = (club: Club, p: Player): number =>
  TIERS[club.tier].paidTransfers
    ? Infinity
    : roundMoney(Math.min(TIERS[club.tier].annualRevenue * (MERCADO_VIVO.bids.revenueCap[club.tier] ?? 0.06), wRef(p.ovr) * CALENDAR.weeks * MERCADO_VIVO.bids.maxWageYears));

function buyerOptions(g: Game, club: Club, p: Player, profiles: Map<string, ClubNeedProfile>, rng: RngState): BuyerOption[] {
  const B = MERCADO_VIVO.bids;
  const out: BuyerOption[] = [];
  for (const t of buyerTiers(club.tier)) {
    for (const id of g.divisions[t]) {
      const buyer = getClub(g, id);
      if (buyer.isUser || buyer.balance <= 0 || !buyerHasRoom(buyer, p)) continue;
      let prof = profiles.get(id);
      if (!prof) {
        prof = needProfile(buyer);
        profiles.set(id, prof);
      }
      const need = buyerNeed(buyer, p, prof, club.tier);
      if (need.need < B.minNeed) continue;
      const base = baseValue(club, buyer, p);
      const cash = clamp01(buyer.balance / Math.max(1, base * 6));
      // Monto: de la necesidad y de la caja del comprador (con algo de regateo propio).
      const mult = lerp(TRANSFERS.bidMin, TRANSFERS.bidMax, need.need * 0.65 + cash * 0.35 + range(rng, -0.06, 0.06));
      const amount = Math.min(bidCap(club, p), roundMoney(base * mult * approvalBand(club.approval).offers));
      if (amount <= 0 || buyer.balance < amount * TRANSFERS.bidBuyerCash) continue;
      const reserve = roundMoney(amount * (1 + lerp(B.reserveExtra[0], B.reserveExtra[1], need.need * 0.7 + cash * 0.3)));
      if (ffpTransferRoom(g, buyer) < reserve) continue;
      out.push({ buyer, need, amount, reserve });
    }
  }
  return out;
}

/**
 * La IA compra con la misma regla de plantel que el usuario: sin tamaño fijo. Le sirve el jugador (necesidad, ya
 * filtrada aparte) y puede pagar su sueldo dentro de su tope salarial; solo frena el máximo técnico (`PLAYERS.maxSquad`).
 */
export function buyerHasRoom(buyer: Club, p: Player): boolean {
  if (buyer.squad.length >= PLAYERS.maxSquad) return false;
  // Con plantel corto compra sin más trámite; con plantel largo (desde `SQUAD.aiBuyMax`) exige margen de sueldos.
  if (buyer.squad.length < SQUAD.aiBuyMax) return true;
  return aiWageTarget(buyer) * AI.overspendLimit - weeklyWages(buyer) >= Math.max(p.wage, wRef(p.ovr));
}

const isStarter = (club: Club, p: Player): boolean => plannedXI(club).some((x) => x.player?.id === p.id);

/** Motivo por el que no se puede vender a `p` por el tope de titulares de la ventana (`null` si se puede). */
export function starterCapBlock(g: Game, club: Club, p: Player): string | null {
  const st = mercadoState(g);
  if (!st || st.startersSold < MERCADO_VIVO.bids.maxStartersSold) return null;
  return isStarter(club, p) ? `Ya vendiste ${MERCADO_VIVO.bids.maxStartersSold} titulares en esta ventana: no se puede vender otro.` : null;
}

export const counterAskFor = (amount: number): number => roundMoney(amount * MERCADO_VIVO.bids.counterAsk);

const NEED_TEXT: Record<BuyerNeed['kind'], string> = {
  titular: 'lo quiere de titular',
  cobertura: 'le falta ese puesto',
  promesa: 'apuesta por su potencial',
};

/**
 * Ofertas de la semana por jugadores del club (cualquiera, también suplentes y juveniles con potencial), según la
 * necesidad de los compradores. Máximo `perWeek` nuevas y `pending` abiertas a la vez. No se generan en la última
 * semana de la ventana (vencerían sin verse).
 */
export function generateMarketBids(g: Game, club: Club): Decision[] {
  const B = MERCADO_VIVO.bids;
  // Un solo número de `g.rng` por semana de ventana (como antes) siembra todo el sorteo de las ofertas de la semana.
  const rng = createRng(hashSeed(Math.floor(next(g.rng) * 2 ** 31), g.season, g.week, 'ofertas-vivas'));
  if (!inWindow(g.week) || windowEnd(g.week) <= g.week) return [];
  const pendingBids = g.decisions.filter((d) => d.kind === 'bid');
  const withBid = new Set(pendingBids.map((d) => (d as BidDecision).bid.playerId));
  const profiles = new Map<string, ClubNeedProfile>();
  const hits: { p: Player; w: number; opts: BuyerOption[] }[] = [];
  for (const p of [...club.squad].sort((a, b) => a.id - b.id)) {
    if (p.loanFrom || withBid.has(p.id)) continue;
    if (!canSellWithoutBreakingSquad(club, p)) continue;
    if (starterCapBlock(g, club, p)) continue;
    const opts = buyerOptions(g, club, p, profiles, rng);
    const total = opts.reduce((s, o) => s + o.need.need, 0);
    if (total <= 0) continue;
    const boost = p.wantsOut || p.transferListed ? B.listedBoost : (p.valueBoost ?? 1) > 1 ? 1.5 : 1;
    const odds = 1 - Math.exp(-B.interestK * total * boost * (TIERS[club.tier].paidTransfers ? 1 : B.unpaidBoost));
    if (chance(rng, odds)) hits.push({ p, w: odds, opts });
  }
  const out: Decision[] = [];
  for (const h of hits.sort((a, b) => b.w - a.w || a.p.id - b.p.id)) {
    if (out.length >= B.perWeek) break;
    // El comprador sale ponderado por su necesidad.
    const total = h.opts.reduce((s, o) => s + o.need.need, 0);
    let roll = range(rng, 0, total);
    const chosen = h.opts.find((o) => (roll -= o.need.need) <= 0) ?? (h.opts[h.opts.length - 1] as BuyerOption);
    const full = pendingBids.length + out.length >= B.pending;
    const d = placeBid(g, club, h.p, chosen, full);
    if (d) out.push(d);
  }
  return out;
}

/** `full`: ya hay demasiadas ofertas abiertas (solo se concreta el pago de una cláusula, que no es una decisión). */
function placeBid(g: Game, club: Club, p: Player, o: BuyerOption, full: boolean): Decision | null {
  const { buyer, amount } = o;
  // Una oferta que alcanza la cláusula se paga sola, sin decisión (la cláusula nunca deja al plantel bajo el mínimo ni sin arquero).
  if (p.clause !== null && amount >= p.clause) {
    if (ffpTransferRoom(g, buyer) < p.clause) return null;
    if (club.isUser) markLegendExit(g, p, 'venta');
    const { starter } = noteBidSale(g, club, p, buyer);
    sellPlayer(club, p, buyer, p.clause, g.season);
    returnSaleToCeiling(g, club, p.clause);
    addNews(g, `${buyer.name} pagó la cláusula de ${p.name}: ${fmtExact(p.clause)}.`);
    if (starter && club.isUser) afterStarterSold(g, club, p.pos);
    return null;
  }
  if (full) return null;
  const bid: Bid = { clubId: buyer.id, playerId: p.id, amount, reserve: o.reserve, need: o.need.kind };
  return addDecision(g, {
    kind: 'bid',
    bid,
    title: `Oferta por ${p.name}`,
    body: `${buyer.name} (${TIERS[buyer.tier].code}) ofrece ${fmtExact(amount)} por ${p.name} (${p.pos}, OVR ${p.ovr}, valor ${fmtExact(valueOf(p, club))}): ${NEED_TEXT[o.need.kind]}.`,
    options: bidOptions(p, amount, false, { g, buyerId: buyer.id }),
    defaultOption: 'reject',
    // Se genera al avanzar la semana w: se ve en w+1 y dura hasta w+2 como máximo.
    expires: Math.min(Math.max(g.week + 1, windowEnd(g.week)), g.week + 2),
  });
}

/**
 * Opciones de una oferta (más opciones: hasta 5): aceptar, «Vender con % de reventa», «Cederlo a ese club» (solo si la
 * cesión es posible hoy: ventana abierta, cupo, plantel mínimo, último arquero), contraofertar (una sola vez) y rechazar.
 * Sin `ctx` (decisiones viejas, tests de texto) quedan las 3 de siempre.
 */
export function bidOptions(p: Player, amount: number, countered: boolean, ctx?: { g: Game; buyerId: string; liquidation?: boolean }): Decision['options'] {
  const opts: Decision['options'] = [{ id: 'accept', label: 'Aceptar', consequence: `Caja +${fmtExact(amount)}. Masa salarial −${fmtExactWeekly(p.wage)}.` }];
  if (ctx) {
    const t = resaleTerms(amount);
    const buyer = ctx.g.clubs[ctx.buyerId];
    opts.push({
      id: 'resale',
      label: 'Vender con % de reventa',
      consequence: `Caja +${fmtExact(t.now)} (−${Math.round(MAS_OPCIONES.resale.discount * 100)} %) y ${Math.round(t.share * 100)} % de la ganancia si ${buyer?.name ?? 'el comprador'} lo revende en ${t.seasons} temporadas (hasta ${fmtExact(t.cap)}). Masa salarial −${fmtExactWeekly(p.wage)}.`,
    });
    const { offer } = getBidLoanStatus(ctx.g, p.id, ctx.buyerId);
    if (offer) {
      const costs = [offer.starter ? `confianza del DT −${LOANS.starterConfidenceHit}` : '', offer.moraleDrop ? `moral −${LOANS.adultMoraleHit}` : '', offer.idol ? 'la hinchada lo siente' : ''].filter(Boolean);
      opts.push({
        id: 'loan',
        label: 'Cederlo a ese club',
        consequence: `Cedido a ${buyer?.name ?? 'ese club'} hasta fin de temporada: cubren ${Math.round(offer.share * 100)} % del sueldo (${fmtExactWeekly(offer.coverWeekly)}); vos pagás ${fmtExactWeekly(offer.userWeekly)}. Sin caja ahora${costs.length ? `; ${costs.join(', ')}` : ''}.`,
      });
    }
  }
  if (!countered)
    opts.push({
      id: 'counter',
      label: 'Contraofertar',
      consequence: `Pedís un ${Math.round((MERCADO_VIVO.bids.counterAsk - 1) * 100)} % más. Se puede una sola vez.`,
    });
  opts.push({
    id: 'reject',
    label: 'Rechazar',
    consequence: ctx?.liquidation
      ? 'Sigue en el club. Si sigue en venta, la semana próxima llega otra oferta.'
      : p.wantsOut || p.personality === 'Ambicioso' ? 'El jugador se enoja: moral −10.' : 'Sigue en el club.',
  });
  return opts;
}

/* ------------------------------------------------------------------ */
/* Resolver ofertas: contraoferta, tope de titulares y efectos         */
/* ------------------------------------------------------------------ */

export type BidDecision = Extract<Decision, { kind: 'bid' }>;

/** Aceptar o contraofertar una oferta que hoy no se puede cerrar (tope de titulares): la decisión sigue pendiente. */
export function bidBlock(g: Game, club: Club, d: BidDecision, option: string): string | null {
  if (option !== 'accept' && option !== 'counter' && option !== 'resale' && option !== 'loan') return null;
  const p = club.squad.find((x) => x.id === d.bid.playerId);
  if (!p) return null;
  // Más opciones: la cesión al comprador sigue las reglas de `loans.ts` (la ventana puede haberse cerrado o el cupo llenado).
  if (option === 'loan') {
    const { block } = getBidLoanStatus(g, p.id, d.bid.clubId);
    return block ? loanBlockMessage(block) : null;
  }
  // Auditoría A2: vender nunca deja al plantel con menos de `minSquad` ni sin arquero (la decisión sigue pendiente).
  return squadSaleBlock(club, p) ?? starterCapBlock(g, club, p);
}

export interface CounterResult {
  outcome: 'accepted' | 'lowered' | 'left';
  amount: number;
  message: string;
}

/**
 * Contraoferta (una sola vez): se pide `counterAsk` × el monto. Hasta el máximo del comprador (`reserve`) acepta; hasta
 * `haggle` × `reserve` rebaja a su máximo; más allá se va.
 */
export function counterBid(g: Game, d: BidDecision): CounterResult | null {
  const club = userClub(g);
  const bid = d.bid;
  const p = club.squad.find((x) => x.id === bid.playerId);
  const buyer = getClub(g, bid.clubId);
  if (!p || bid.countered) return null;
  const B = MERCADO_VIVO.bids;
  const ask = counterAskFor(bid.amount);
  const reserve = bid.reserve ?? roundMoney(bid.amount * (1 + B.reserveExtra[0]));
  bid.countered = true;
  if (ask <= reserve + 0.5) return { outcome: 'accepted', amount: ask, message: `${buyer.name} acepta tu contraoferta por ${p.name}: ${fmtExact(ask)}.` };
  if (ask <= reserve * B.haggle) {
    const lowered = Math.max(bid.amount, reserve);
    return { outcome: 'lowered', amount: lowered, message: `${buyer.name} rebaja: ofrece ${fmtExact(lowered)} por ${p.name}. Es su última oferta.` };
  }
  return { outcome: 'left', amount: 0, message: `${buyer.name} se retira: no paga ${fmtExact(ask)} por ${p.name}.` };
}

/** Efectos de vender a `player` (justo antes de sacarlo del plantel): clásico y titular vendido. */
export function noteBidSale(g: Game, club: Club, player: Player, buyer: Club): { starter: boolean; classic: boolean } {
  const starter = isStarter(club, player);
  const classic = classicKind(g, club.id, buyer.id) !== null;
  if (classic) club.approval = Math.max(0, club.approval - MERCADO_VIVO.bids.classicSaleApprovalHit);
  if (starter) {
    const st = mercadoState(g);
    if (st) {
      st.startersSold++;
      // Con el tope alcanzado, las otras ofertas por titulares se retiran solas (no se pueden aceptar).
      if (st.startersSold >= MERCADO_VIVO.bids.maxStartersSold) {
        const xi = new Set(plannedXI(club).map((x) => x.player?.id));
        const out = g.decisions.filter((d) => d.kind === 'bid' && d.bid.playerId !== player.id && xi.has(d.bid.playerId));
        if (out.length > 0) {
          g.decisions = g.decisions.filter((d) => !out.includes(d));
          addNews(g, `Ya vendiste ${MERCADO_VIVO.bids.maxStartersSold} titulares en la ventana: ${out.length === 1 ? 'se retiró otra oferta' : 'se retiraron otras ofertas'} por titulares.`);
        }
      }
    }
  }
  return { starter, classic };
}

/** Después de sacar al titular del plantel: el DT pide un reemplazo. */
export function afterStarterSold(g: Game, club: Club, pos: Pos): void {
  requestReplacement(g, club, pos);
}

/* ------------------------------------------------------------------ */
/* N6–N5: traspasos chicos entre clubes IA                             */
/* ------------------------------------------------------------------ */

/** Tope por jugador de una compensación entre clubes IA: fracción del ingreso anual del comprador. */
export const aiSwapCap = (tier: Tier): number => roundMoney(TIERS[tier].annualRevenue * MERCADO_VIVO.aiSwaps.revenueCap);

/**
 * Cada semana de ventana, en N6 y N5 los clubes IA se mueven entre sí: un comprador al que le falta cobertura (o
 * mejora un titular) se lleva a un jugador sobrante de un club de su división o de la de arriba por una compensación
 * chica (tope `aiSwapCap`). Aparece en Noticias. Devuelve cuántos traspasos hubo.
 */
export function aiSmallTransfers(g: Game): number {
  const S = MERCADO_VIVO.aiSwaps;
  if (!inWindow(g.week)) return 0;
  const st = mercadoState(g);
  const rng = mercadoRng(g, 'ia-compensacion');
  let made = 0;
  for (const tier of [6, 5] as Tier[]) {
    const n = Math.floor(S.perWeek) + (chance(rng, S.perWeek - Math.floor(S.perWeek)) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const buyers = g.divisions[tier].map((id) => getClub(g, id)).filter((c) => !c.isUser && c.balance > 0 && c.squad.length <= PLAYERS.aiSquad);
      if (buyers.length === 0) break;
      const buyer = buyers[int(rng, 0, buyers.length - 1)] as Club;
      const prof = needProfile(buyer);
      // Puestos del más al menos necesitado (menor cobertura frente al mínimo); toma el primero con un vendedor posible.
      const order = (['POR', 'DEF', 'MED', 'DEL'] as Pos[]).sort((x, y) => prof.count[x] / MIN_BY_POS[x] - prof.count[y] / MIN_BY_POS[y]);
      const pool = [...g.divisions[tier], ...(tier > 1 ? g.divisions[(tier - 1) as Tier] : [])].filter((id) => id !== buyer.id);
      const sellers = pool.map((id) => getClub(g, id)).filter((c) => !c.isUser && c.squad.length > PLAYERS.minSquad + 1);
      const info = new Map(sellers.map((c) => [c.id, { prof: needProfile(c), xi: new Set(plannedXI(c).map((x) => x.player?.id)) }] as const));
      // Es una compensación con intercambio: el comprador entrega a un suplente prescindible (de un puesto que le sobra) y
      // la masa salarial de ninguno de los dos sube más que la tolerancia (el plantel de cada uno queda del mismo tamaño).
      const xiBuyer = new Set(plannedXI(buyer).map((x) => x.player?.id));
      const outs = buyer.squad.filter((x) => !x.loanFrom && !xiBuyer.has(x.id) && x.pos !== 'POR').sort((a, b2) => a.ovr - b2.ovr || a.id - b2.id);
      const buyerBill = weeklyWages(buyer);
      let best = null as { seller: Club; p: Player; out: Player; gain: number } | null;
      for (const cand of order) {
        const lacks = prof.count[cand] <= MIN_BY_POS[cand];
        for (const seller of sellers) {
          const si = info.get(seller.id);
          if (!si || si.prof.count[cand] <= MIN_BY_POS[cand]) continue;
          const sellerBill = weeklyWages(seller);
          for (const p of seller.squad) {
            if (p.pos !== cand || p.loanFrom || p.injury > 0 || si.xi.has(p.id) || p.age < 18) continue;
            const gain = p.ovr - prof.weak[cand];
            if (!lacks && gain < 1) continue;
            const out = outs.find(
              (x) =>
                prof.count[x.pos] > MIN_BY_POS[x.pos] + (x.pos === cand ? 1 : 0) &&
                p.wage - x.wage <= buyerBill * (S.wageTolerance - 1) &&
                x.wage - p.wage <= sellerBill * (S.wageTolerance - 1),
            );
            if (!out) continue;
            if (!best || gain > best.gain || (gain === best.gain && p.id < best.p.id)) best = { seller, p, out, gain };
          }
        }
        if (best) break;
      }
      if (!best) continue;
      const fee = Math.min(roundMoney(playerValue(best.p, buyer.tier) * S.valueShare), aiSwapCap(buyer.tier));
      if (fee <= 0 || buyer.balance < fee * 2) continue;
      const out = best.out;
      // Cada uno conserva su contrato (`sellPlayer` sube el sueldo al de referencia: acá no, o la masa salarial se inflaría).
      const wages: [number, number] = [best.p.wage, out.wage];
      if (best.p.resale) settleResaleOnSale(g, best.p, fee); // «Vender con % de reventa»
      if (out.resale) settleResaleOnSale(g, out, 0);
      sellPlayer(best.seller, best.p, buyer, fee, g.season);
      sellPlayer(buyer, out, best.seller, 0, g.season);
      best.p.wage = wages[0];
      out.wage = wages[1];
      made++;
      if (st) st.aiSwaps++;
      addNews(g, `${buyer.name} se llevó a ${best.p.name} (${best.p.pos}, OVR ${best.p.ovr}) de ${best.seller.name} por ${fmtExact(fee)} y ${out.name} (OVR ${out.ovr}) de vuelta.`);
    }
  }
  return made;
}

/** Lo que pasa cada semana de ventana (después de las ofertas): tandas siguientes del DT y traspasos entre clubes IA. */
export function mercadoWeek(g: Game, club: Club): void {
  if (!inWindow(g.week)) return;
  mercadoState(g);
  laterBatch(g, club);
  aiSmallTransfers(g);
}
