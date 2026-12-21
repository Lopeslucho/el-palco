/**
 * Selectores puros para la UI: leen el Game y no lo mutan (ni consumen RNG).
 * Las cifras de dinero son exactas; las reacciones humanas (hinchas, jugadores, DT) son etiquetas cualitativas.
 */
import { newcomerDemandText } from './exigencias';
import { counterAskFor } from './mercadoVivo';
import { APPROVAL, ATTENDANCE_LIVE, CALENDAR, ECONOMY, EXIT_SUGGESTION, LOANS, MANAGER, NO_BONUSES_FACTOR, OCCUPANCY_SCENARIOS, PLAYERS, PRICE_PERCEPTION, SOLD_OUT, SOUL, TIERS, type Tier } from './tiers.config';
import { EXPANSION_SIZES, expansionQuoteFor } from './expansion';
import { sponsorPoachConsequence } from './sponsorPoach';
import type { Club, Decision, Game, MatchResult, Player, RescueState, Result, SolvencyForecast, ExpansionQuote, GateLine } from './types';
import {
  approvalAttendance,
  clampDiscount,
  clampPrice,
  comfortFactor,
  elasticity,
  clubFanCeiling,
  leagueAttendance,
  leagueDemand,
  liveDemandFactor,
  matchIncome,
  repFactor,
  seasonTicketHolders,
  ticketPrice,
} from './economy';
import { plannedXI } from './players';
import { counterTermsFor, renewalWage, starterSaleHit, valueOf, windowBudgetPending } from './transfers';
import { roundMoney, wRef } from './valuation';
import { getFfpStatus } from './ffp';
import { convergeFanbase } from './season';
import { club as getClub, fmtExact, userClub } from './util';
import { DILEMMA_BY_ID, dilemmaAmount } from './dilemmas';
import { getIdolExitWarning } from './soul';
import { getBidLoanStatus, getLoanOutStatus } from './loans';
import { exitCutWage, exitNeeded } from './pedidoDt';
import { getRenewalOptions } from './renewalOptions';
import { resaleTerms } from './reventa';
import { computeRescueOptions, computeSolvencyForecast } from './rescue';

/* ------------------------------------------------------------------ */
/* Decisiones urgentes                                                 */
/* ------------------------------------------------------------------ */
export type Urgency = 'alta' | 'media' | 'baja';

export interface UrgentItem {
  kind: 'closing' | 'admin' | 'solvency' | 'decision' | 'preseason' | 'budget' | 'ffp' | 'squad';
  title: string;
  detail: string;
  /** Semanas que quedan para decidir (0 = esta semana); null si no vence. */
  weeksLeft: number | null;
  urgency: Urgency;
  decisionId?: number;
}

const URGENCY_ORDER: Record<Urgency, number> = { alta: 0, media: 1, baja: 2 };

export function getUrgentDecisions(g: Game): UrgentItem[] {
  const u = userClub(g);
  const out: UrgentItem[] = [];
  const cl = g.closing;
  if (cl) {
    if (cl.step === 'STEP_2_SQUAD' && cl.expired.length > 0)
      out.push({ kind: 'closing', title: 'Contratos vencidos', detail: `${cl.expired.length} jugadores esperan: renovar o dejar libre.`, weeksLeft: 0, urgency: 'alta' });
    if (cl.step === 'STEP_2_SQUAD' && cl.managerExpired)
      out.push({ kind: 'closing', title: 'Contrato del DT', detail: `Venció el contrato de ${u.manager.name}.`, weeksLeft: 0, urgency: 'alta' });
    if (cl.step === 'STEP_3_YOUTH' && cl.youth.length > 0)
      out.push({ kind: 'closing', title: 'Cantera', detail: `${cl.youth.length} juveniles esperan: promover o descartar.`, weeksLeft: 0, urgency: 'alta' });
  }
  if (u.adminWeeksLeft !== null)
    out.push({
      kind: 'admin',
      title: 'Alerta de administración',
      detail: `Quedan ${u.adminWeeksLeft} semanas para volver por encima del tope de deuda.`,
      weeksLeft: u.adminWeeksLeft,
      urgency: 'alta',
    });
  // Aviso previo de quiebra: solo sin alerta de administración (esa ya tiene su ítem).
  if (u.adminWeeksLeft === null) {
    const f = computeSolvencyForecast(g);
    if (f.level !== 'ok') out.push({ kind: 'solvency', title: 'Riesgo de quiebra', detail: f.summary, weeksLeft: f.weeksToCap, urgency: f.level === 'rojo' ? 'alta' : 'media' });
  }
  for (const d of g.decisions) {
    const left = Math.max(0, d.expires - g.week);
    out.push({ kind: 'decision', title: d.title, detail: d.body, weeksLeft: left, urgency: left === 0 ? 'alta' : left <= 2 ? 'media' : 'baja', decisionId: d.id });
  }
  if (!cl && g.week <= CALENDAR.windows[0][1]) {
    const p = g.preseason;
    if (!p.pricingDone && g.week === 1)
      out.push({ kind: 'preseason', title: 'Precios y abonos', detail: 'Confirmá precios y descuento: los abonos se venden esta semana.', weeksLeft: 0, urgency: 'alta' });
  }
  // Después del sponsor y de los abonos, para que la caja ya tenga lo cobrado al elegir el presupuesto del DT.
  if (windowBudgetPending(g))
    out.push({ kind: 'budget', title: 'Presupuesto de la ventana', detail: 'Elegí cuánto puede gastar el DT: con eso arma sus pedidos.', weeksLeft: 0, urgency: 'alta' });
  if (!cl && g.week <= CALENDAR.windows[0][1]) {
    const gk = u.squad.some((x) => x.pos === 'POR' && !x.loanFrom);
    if (u.squad.length < PLAYERS.minSquad || !gk)
      out.push({
        kind: 'squad',
        title: 'Plantel incompleto',
        detail: `Hay ${u.squad.length} jugadores${gk ? '' : ' y ningún arquero'}. Al cierre de la Sem ${CALENDAR.windows[0][1]} se completa de emergencia.`,
        weeksLeft: CALENDAR.windows[0][1] - g.week,
        urgency: 'media',
      });
  }
  const ffp = getFfpStatus(g);
  if (ffp.applies && ffp.status !== 'ok')
    out.push({
      kind: 'ffp',
      title: ffp.status === 'breach' ? 'FFP: fuera del límite' : 'FFP: cerca del límite',
      detail: `Déficit de 3 años ${Math.round(ffp.accumulatedDeficit)} sobre un límite de ${Math.round(ffp.allowedLimit)}.`,
      weeksLeft: Math.max(0, CALENDAR.playoffFinal - g.week),
      urgency: ffp.status === 'breach' ? 'alta' : 'media',
    });
  const sorted = out.sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] || (a.weeksLeft ?? 99) - (b.weeksLeft ?? 99));
  // Orden de la Sem 1: sponsor y naming, después precios y abonos, y recién ahí el presupuesto del DT.
  const bi = sorted.findIndex((x) => x.kind === 'budget');
  if (bi < 0) return sorted;
  const commercial = (x: UrgentItem): boolean =>
    x.kind === 'preseason' || (x.kind === 'decision' && ['sponsor', 'naming'].includes(g.decisions.find((d) => d.id === x.decisionId)?.kind ?? ''));
  let last = -1;
  sorted.forEach((x, i) => {
    if (commercial(x)) last = i;
  });
  if (last <= bi) return sorted;
  const [budget] = sorted.splice(bi, 1);
  sorted.splice(last, 0, budget as UrgentItem);
  return sorted;
}

/* ------------------------------------------------------------------ */
/* Techo de hinchada                                                   */
/* ------------------------------------------------------------------ */
export interface FanCapBreakdown {
  tier: Tier;
  /** Asistencia media de referencia de la división. */
  base: number;
  reputation: number;
  reputationFactor: number;
  comfort: number;
  comfortFactor: number;
  ceiling: number;
  fanbase: number;
  gap: number;
  convergence: { stay: number; promoted: number; relegated: number };
  /** Hinchada al cierre si el club sigue en la misma división (con la reputación y comodidad actuales). */
  projectedIfStay: number;
}

export function getFanCapBreakdown(g: Game): FanCapBreakdown {
  const u = userClub(g);
  const ceiling = clubFanCeiling(u);
  return {
    tier: u.tier,
    base: TIERS[u.tier].avgAttendance,
    reputation: u.reputation,
    reputationFactor: repFactor(u.reputation),
    comfort: u.stadium.comfort,
    comfortFactor: comfortFactor(u.stadium.comfort),
    ceiling: Math.round(ceiling),
    fanbase: u.fanbase,
    gap: Math.round(ceiling - u.fanbase),
    convergence: { stay: ECONOMY.fanConvergence, promoted: ECONOMY.fanConvergencePromoted, relegated: ECONOMY.fanConvergenceRelegated },
    projectedIfStay: convergeFanbase(u.fanbase, ceiling, u.tier, u.tier, u.pricing.p),
  };
}

/* ------------------------------------------------------------------ */
/* Simulador de precios                                                */
/* ------------------------------------------------------------------ */
export type FanMood = 'Contentos' | 'Conformes' | 'Quejas' | 'Enojo';

export interface PricingSimulation {
  p: number;
  d: number;
  ticketPrice: number;
  seasonTicketPrice: number;
  /** Abonados: si ya se vendieron, los reales. */
  seasonTicketHolders: number;
  seasonTicketsSold: boolean;
  /** Caja por abonos (0 si ya se cobraron). */
  seasonTicketCash: number;
  attendance: number;
  walkups: number;
  occupancy: number;
  gatePerMatch: number;
  hospitalityPerMatch: number;
  /** Abonos por cobrar + 19 partidos de liga en casa con esta asistencia. */
  seasonProjection: number;
  /** Aprobación por el descuento de abonos (se aplica al venderlos). */
  approvalFromDiscount: number;
  fanMood: FanMood;
}

export function getPricingSimulation(g: Game, p: number, d?: number): PricingSimulation {
  const u = userClub(g);
  const sold = g.preseason.pricingDone;
  const pricing = { p: clampPrice(p), d: sold ? u.pricing.d : clampDiscount(d ?? u.pricing.d) };
  const sim: Club = { ...u, pricing };
  const holders = sold ? u.seasonTickets : seasonTicketHolders(sim);
  const att = leagueAttendance({ ...sim, seasonTickets: holders });
  const gate = matchIncome(sim, att);
  const price = ticketPrice(sim);
  const stPrice = price * (1 - pricing.d);
  const stCash = sold ? 0 : holders * stPrice * CALENDAR.homeGames;
  const e = elasticity(pricing.p) * approvalAttendance(u.approval);
  const fanMood: FanMood = e >= 1.05 ? 'Contentos' : e >= 0.95 ? 'Conformes' : e >= 0.75 ? 'Quejas' : 'Enojo';
  return {
    p: pricing.p,
    d: pricing.d,
    ticketPrice: price,
    seasonTicketPrice: stPrice,
    seasonTicketHolders: holders,
    seasonTicketsSold: sold,
    seasonTicketCash: stCash,
    attendance: att.attendance,
    walkups: att.walkups,
    occupancy: u.stadium.capacity > 0 ? att.attendance / u.stadium.capacity : 0,
    gatePerMatch: gate.gate,
    hospitalityPerMatch: gate.hospitality,
    seasonProjection: stCash + CALENDAR.homeGames * (gate.gate + gate.hospitality),
    approvalFromDiscount: sold ? 0 : pricing.d * APPROVAL.discountK,
    fanMood,
  };
}

/* ------------------------------------------------------------------ */
/* Taquilla: percepción del precio y 3 escenarios de ocupación         */
/* ------------------------------------------------------------------ */
export type PricePerception = (typeof PRICE_PERCEPTION)[number]['label'];

/** Cómo ve la hinchada el precio de la entrada (p = entrada / referencia). */
export function pricePerception(p: number): PricePerception {
  return (PRICE_PERCEPTION.find((x) => p <= x.max) ?? PRICE_PERCEPTION[PRICE_PERCEPTION.length - 1]).label;
}

export type DemandLevel = 'Alta' | 'Normal' | 'Baja' | 'Muy baja';

/** Demanda por el precio (elasticidad), como etiqueta. */
export function demandLevel(p: number): DemandLevel {
  const e = elasticity(clampPrice(p));
  return e >= 1.05 ? 'Alta' : e >= 0.95 ? 'Normal' : e >= 0.75 ? 'Baja' : 'Muy baja';
}

export interface OccupancyScenario {
  key: keyof typeof OCCUPANCY_SCENARIOS;
  label: string;
  /** Ocupación esperada del estadio (0–1, nunca más de 1). */
  occupancy: number;
  /** La demanda supera la capacidad: estadio lleno. */
  full: boolean;
  attendance: number;
}

/** Forma sintética de un escenario: `streak` victorias seguidas (positivo) o partidos sin ganar (negativo). */
function scenarioForm(streak: number): Result[] {
  return streak >= 0 ? Array<Result>(streak).fill('G') : Array<Result>(-streak).fill('E');
}

/**
 * Tres escenarios de ocupación según cómo venga la campaña: la aprobación (curva continua) y, desde el Bloque 4, el
 * furor de la tribuna (racha típica de cada campaña y su situación en la recta final). La ocupación es el promedio de
 * la temporada: fechas normales con la racha y las últimas fechas con la racha y la recta final. Los abonados son los
 * vendidos o, en la pretemporada, los que se venderían a este precio. Llena (`full`) solo si se llena todo el año.
 */
export function getOccupancyScenarios(g: Game, p?: number, d?: number): OccupancyScenario[] {
  const u = userClub(g);
  const sold = g.preseason.pricingDone;
  const pricing = sold ? u.pricing : { p: clampPrice(p ?? u.pricing.p), d: clampDiscount(d ?? u.pricing.d) };
  const sim: Club = { ...u, pricing };
  const holders = sold ? u.seasonTickets : seasonTicketHolders(sim);
  const cap = Math.max(1, u.stadium.capacity);
  const stretchShare = ATTENDANCE_LIVE.stretch.matchdays / CALENDAR.matchdays;
  return (Object.keys(OCCUPANCY_SCENARIOS) as (keyof typeof OCCUPANCY_SCENARIOS)[]).map((key) => {
    const sc = OCCUPANCY_SCENARIOS[key];
    const club: Club = { ...sim, approval: sc.approval, seasonTickets: holders, form: scenarioForm(sc.streak) };
    const phases = [liveDemandFactor(club), liveDemandFactor(club, sc.stretch)].map((live) => ({
      att: Math.min(leagueAttendance(club, live).attendance, cap),
      full: Math.max(leagueDemand(club, live), holders) >= cap,
    }));
    const [regular, stretch] = phases as [{ att: number; full: boolean }, { att: number; full: boolean }];
    const full = regular.full && stretch.full;
    const attendance = Math.round((1 - stretchShare) * regular.att + stretchShare * stretch.att);
    return { key, label: sc.label, occupancy: full ? 1 : Math.min(1, attendance / cap), full, attendance: full ? Math.min(cap, u.stadium.capacity) : Math.min(cap, attendance) };
  });
}

/* ------------------------------------------------------------------ */
/* Bloque 4: entradas agotadas                                         */
/* ------------------------------------------------------------------ */
export interface SoldOutInfo {
  /** Estadio lleno: asistencia >= 98 % de la capacidad, o demanda sin tope por encima de la capacidad. */
  soldOut: boolean;
  /** Hinchas que se quedaron sin entrada: max(0, demanda − capacidad), redondeado. */
  turnedAway: number;
}

/**
 * ¿Se agotaron las entradas en este partido? Lee los campos opcionales `capacity` y `demand` del resultado (Bloque 4).
 * Partidas viejas (sin esos campos), partidos sin taquilla (visitante o cancha neutral): no agotado, nadie afuera.
 */
export function soldOutInfo(r: Pick<MatchResult, 'attendance' | 'capacity' | 'demand'>): SoldOutInfo {
  const cap = r.capacity;
  if (r.attendance === null || cap === undefined || r.demand === undefined || !(cap > 0)) return { soldOut: false, turnedAway: 0 };
  const turnedAway = Math.max(0, Math.round(r.demand - cap));
  return { soldOut: r.attendance >= SOLD_OUT.share * cap || r.demand > cap, turnedAway };
}

/** Atajo de `soldOutInfo`: true si el partido agotó las entradas. */
export const isSoldOut = (r: Pick<MatchResult, 'attendance' | 'capacity' | 'demand'>): boolean => soldOutInfo(r).soldOut;

/* ------------------------------------------------------------------ */
/* Negociación de contratos                                            */
/* ------------------------------------------------------------------ */
export type PlayerResponse = 'Acepta' | 'Lo duda' | 'Rechaza';
export type PlayerMood = 'Contento' | 'Conforme' | 'Dolido';

export interface ContractOptionPreview {
  id: 'renew' | 'renewNoBonus' | 'renewCut' | 'lowball';
  label: string;
  wage: number;
  yearsMin: number;
  yearsMax: number;
  clause: number | null;
  annualCost: number;
  /** Diferencia semanal contra el sueldo actual. */
  weeklyDelta: number;
  response: PlayerResponse;
  mood: PlayerMood;
  note: string;
}

export interface ContractNegotiationPreview {
  playerId: number;
  name: string;
  currentWage: number;
  ask: number;
  starter: boolean;
  /** Porqué pide más (club recién ascendido): texto con los números exactos; null si no aplica. */
  demand: string | null;
  options: ContractOptionPreview[];
}

function findPlayer(g: Game, id: number): Player | null {
  const u = userClub(g);
  return u.squad.find((p) => p.id === id) ?? g.closing?.expired.find((p) => p.id === id) ?? null;
}

/** Vista previa determinística de cada oferta de renovación (sin RNG: "Lo duda" es la zona con azar). */
export function getContractNegotiationPreview(g: Game, playerId: number): ContractNegotiationPreview | null {
  const u = userClub(g);
  const p = findPlayer(g, playerId);
  if (!p || p.loanFrom) return null;
  const ask = renewalWage(p, u);
  const demand = newcomerDemandText(p, u);
  const [ymin, ymax] = TIERS[u.tier].contractYears;
  const clause = TIERS[u.tier].paidTransfers ? roundMoney(valueOf(p, u) * PLAYERS.clauseFactor) : null;
  const starter = plannedXI(u).some((x) => x.player?.id === p.id);
  const [r0, r1] = PLAYERS.noBonusesRaise;
  const defs: { id: ContractOptionPreview['id']; label: string; wage: number; bonuses: boolean; cut: boolean }[] = [
    { id: 'renew', label: 'Renovar', wage: ask, bonuses: true, cut: false },
    { id: 'renewNoBonus', label: 'Renovar sin bonos', wage: ask * (1 + (r0 + r1) / 2), bonuses: false, cut: false },
    ...(TIERS[u.tier].paidTransfers ? [{ id: 'renewCut' as const, label: 'Con rebaja por descenso', wage: ask * (1 + PLAYERS.relegationCutRaise), bonuses: true, cut: true }] : []),
    { id: 'lowball', label: 'Ofrecer 65 %', wage: wRef(p.ovr) * PLAYERS.lowballShare, bonuses: true, cut: false },
  ];
  const options = defs.map((o): ContractOptionPreview => {
    const demanded = ask * (o.bonuses ? 1 : NO_BONUSES_FACTOR) * (o.cut ? 1 + PLAYERS.relegationCutRaise : 1);
    const ratio = o.wage / demanded;
    let response: PlayerResponse;
    if (p.wantsOut) response = 'Rechaza';
    else if (p.noRenew && !(p.underpaid && ratio >= 1)) response = 'Rechaza';
    else if (ratio >= PLAYERS.acceptRatio[p.personality]) response = 'Acepta';
    else if (p.personality === 'Profesional' && ratio >= PLAYERS.acceptRatio.Leal) response = 'Lo duda';
    else response = 'Rechaza';
    const underpaid = starter && o.wage < wRef(p.ovr) * PLAYERS.morale.underpaidRatio;
    // Quien rechaza no puede figurar «Conforme» ni «Contento» (auditoría F6 · U7): queda dolido.
    const mood: PlayerMood = underpaid || response === 'Rechaza' ? 'Dolido' : ratio >= 1 ? 'Contento' : 'Conforme';
    const note = p.wantsOut
      ? 'Quiere irse del club.'
      : p.noRenew && response === 'Rechaza'
        ? 'Ya avisó que no quiere renovar.'
        : underpaid
          ? 'Titular mal pago: su moral queda topeada y no vuelve a renovar.'
          : o.cut
            ? `Cobra ${Math.round(PLAYERS.relegationCut * 100)} % menos si descendemos.`
            : o.id === 'renew' && demand
              ? demand
              : '';
    const wage = Math.round(o.wage);
    return { id: o.id, label: o.label, wage, yearsMin: ymin, yearsMax: ymax, clause, annualCost: wage * CALENDAR.weeks, weeklyDelta: wage - p.wage, response, mood, note };
  });
  return { playerId: p.id, name: p.name, currentWage: p.wage, ask: Math.round(ask), starter, demand, options };
}

/* ------------------------------------------------------------------ */
/* Consecuencias de una decisión                                        */
/* ------------------------------------------------------------------ */
export interface OptionConsequence {
  id: string;
  label: string;
  /** Caja inmediata (+ entra, − sale). */
  cash: number;
  /** Cambio de masa salarial semanal. */
  weeklyWages: number;
  /** Ingreso anual comprometido (sponsors y naming). */
  annual: number;
  reaction: string;
}

export function getDecisionConsequences(g: Game, decisionId: number): { title: string; options: OptionConsequence[] } | null {
  const d = g.decisions.find((x) => x.id === decisionId) as Decision | undefined;
  if (!d) return null;
  const u = userClub(g);
  const base = (id: string): OptionConsequence => ({ id, label: d.options.find((o) => o.id === id)?.label ?? id, cash: 0, weeklyWages: 0, annual: 0, reaction: '' });
  const out = d.options.map((o): OptionConsequence => {
    const c = base(o.id);
    switch (d.kind) {
      case 'sponsor': {
        const s = d.offers[Number(o.id)];
        if (s) c.annual = s.annual;
        c.reaction =
          s?.kind === 'objective'
            ? `Premio de ${Math.round(s.bonus)} por temporada si terminás ${s.target}° o mejor.`
            : s?.kind === 'step2'
              ? `Sube ${Math.round(s.annual * ECONOMY.sponsorOffers.step2.raise)} el segundo año si ascendés${' (en la Premier, si terminás entre los ' + ECONOMY.sponsorOffers.step2.topN1 + ' primeros)'}.`
              : s?.kind === 'local'
                ? `Bono de ${Math.round(s.bonus)} por temporada si la aprobación llega a ${ECONOMY.sponsorOffers.local.minApproval} al cierre.`
                : '';
        return c;
      }
      case 'naming': {
        const n = o.id === 'accept' ? d.offer : o.id.startsWith('accept') ? d.offers?.[Number(o.id.slice(6))] : undefined;
        if (n) {
          c.annual = n.annual;
          c.cash = n.upfront ?? 0;
          const hit = n.approvalHit ?? ECONOMY.namingApprovalHit;
          c.reaction = `${hit > 0 ? `Aprobación −${hit}: a algunos hinchas no les gusta el nombre nuevo.` : 'Sin golpe de aprobación.'}${n.relegationCut ? ` Si descendés, el monto baja ${Math.round(n.relegationCut * 100)} %.` : ''}`;
        }
        return c;
      }
      case 'proposal': {
        const pr = d.proposal;
        if (o.id === 'approve') {
          c.cash = -(pr.fee + pr.signingBonus);
          c.weeklyWages = pr.wage;
          c.reaction = `El DT queda conforme (confianza +${MANAGER.approveConfidence}).`;
        } else if (o.id === 'counter') {
          const ct = counterTermsFor(pr);
          c.cash = -(roundMoney(pr.fee * ct.fee) + pr.signingBonus);
          c.weeklyWages = Math.round(pr.wage * ct.wage);
          c.reaction = pr.kind === 'transfer' ? 'El vendedor puede rechazar; el jugador también.' : 'El jugador puede rechazar.';
        }
        // Vetar: la consecuencia del motor ya dice que el DT pierde confianza (sin repetirlo como reacción).
        return c;
      }
      case 'bid': {
        const p = u.squad.find((x) => x.id === d.bid.playerId);
        if (o.id === 'accept') {
          c.cash = d.bid.amount;
          c.weeklyWages = -(p?.wage ?? 0);
          const hit = p ? starterSaleHit(g, p) : 0;
          c.reaction = p?.wantsOut ? 'El jugador se va contento.' : hit > 0 ? `Se va un titular: al DT no le gusta (confianza −${hit}).` : 'Sin drama.';
          const idol = p && !p.transferListed ? getIdolExitWarning(g, p.id) : null;
          if (idol) c.reaction = idol;
        } else if (o.id === 'counter') {
          // Se pide `counterAsk` × la oferta: el monto que se pide figura una sola vez, en la línea de dinero.
          c.cash = counterAskFor(d.bid.amount);
          c.weeklyWages = -(p?.wage ?? 0);
          c.reaction = 'El comprador acepta, rebaja o se retira.';
        } else if (o.id === 'resale') {
          // Más opciones: cobra menos hoy y un % de la ganancia si lo revenden.
          const t = resaleTerms(d.bid.amount);
          c.cash = t.now;
          c.weeklyWages = -(p?.wage ?? 0);
          const hit = p ? starterSaleHit(g, p) : 0;
          c.reaction = hit > 0 ? `Se va un titular: al DT no le gusta (confianza −${hit}). Reventa: hasta ${fmtExact(t.cap)} más.` : `Reventa: hasta ${fmtExact(t.cap)} más si lo venden en ${t.seasons} temporadas.`;
        } else if (o.id === 'loan') {
          // Más opciones: sin caja; el comprador cubre parte del sueldo (la masa baja lo que cubre).
          const { offer } = getBidLoanStatus(g, d.bid.playerId, d.bid.clubId);
          c.weeklyWages = offer ? -Math.round(offer.coverWeekly) : 0;
          c.reaction = offer ? `Vuelve al cierre de temporada. ${offer.starter ? `Al DT no le gusta (confianza −${LOANS.starterConfidenceHit}). ` : ''}Sin caja ahora.` : 'Hoy no se puede ceder.';
        } else {
          c.reaction = p && (p.wantsOut || p.personality === 'Ambicioso') ? 'El jugador se enoja: baja su moral.' : 'Sin drama.';
        }
        return c;
      }
      case 'renewal': {
        const prev = getContractNegotiationPreview(g, d.playerId);
        const opt = prev?.options.find((x) => x.id === o.id);
        const p = findPlayer(g, d.playerId);
        // Más opciones: las 4 de contrato nuevas (1, 2, 3 años y con rebaja) salen de `getRenewalOptions`.
        const fresh = getRenewalOptions(g, d.playerId)?.options.find((x) => x.id === o.id);
        if (fresh && fresh.id !== 'release') {
          c.weeklyWages = fresh.weeklyDelta;
          c.reaction = `${fresh.response}.${fresh.moraleDelta !== 0 ? ` Moral ${fresh.moraleDelta}.` : ''}`;
        } else if (opt) {
          c.weeklyWages = opt.weeklyDelta;
          c.reaction = `${opt.response}. ${opt.mood}.${opt.note ? ' ' + opt.note : ''}`;
        } else if (o.id === 'release') {
          c.weeklyWages = -(p?.wage ?? 0);
          c.reaction = getIdolExitWarning(g, d.playerId) ?? 'Se va libre al final de la temporada.';
        }
        return c;
      }
      case 'dilemma': {
        const def = DILEMMA_BY_ID[d.dilemmaId];
        const od = def?.options.find((x) => x.id === o.id);
        if (od) {
          const amount = d.amounts[o.id] ?? dilemmaAmount(od, u.tier);
          c.cash = od.cost < 0 ? amount : -amount;
          const p = d.playerId !== null ? u.squad.find((x) => x.id === d.playerId) : undefined;
          if (p && od.effects.wageRaise) c.weeklyWages = Math.round(p.wage * od.effects.wageRaise);
          c.reaction = od.tags.join(' · ');
        }
        return c;
      }
      case 'classicBonus':
        c.reaction = o.id === 'discipline' ? 'Sin premio extra.' : 'Se paga solo si ganan. Plantel motivado.';
        return c;
      case 'poaching':
        if (o.id === 'shield') c.cash = -d.shield;
        if (o.id === 'release') c.cash = d.clause;
        if (o.id === 'later') c.cash = roundMoney(d.clause * SOUL.poaching.laterShare);
        if (o.id === 'player') {
          const sp = d.swapPlayerId !== undefined ? getClub(g, d.suitorId).squad.find((x) => x.id === d.swapPlayerId) : undefined;
          if (sp) c.weeklyWages = Math.max(sp.wage, wRef(sp.ovr));
        }
        c.reaction =
          o.id === 'block'
            ? 'El DT queda muy dolido y no renueva hasta recomponer la relación.'
            : o.id === 'shield'
              ? 'El DT se queda más leal, con una promesa que cumplir.'
              : o.id === 'later'
                ? 'El DT se queda hasta el cierre con menos confianza y un leve castigo táctico; después se va.'
                : o.id === 'player'
                  ? 'Se va el DT: llega el jugador a cambio (su sueldo entra en la masa) y asume un interino.'
                  : 'Se va el DT: asume un interino y elegís el reemplazo en el mercado.';
        return c;
      case 'sponsorPoach': {
        const r = sponsorPoachConsequence(g, d, o.id);
        c.cash = r.cash;
        c.annual = r.annual;
        c.reaction = r.reaction;
        return c;
      }
      case 'exitSuggestion': {
        if (o.id === 'keep') c.reaction = exitNeeded(g, u) ? 'Al DT no le gusta: necesitaba liberar un lugar.' : 'El DT lo acepta.';
        else if (o.id === 'loan') {
          const { offer } = getLoanOutStatus(g, d.playerId);
          const dest = offer ? g.clubs[offer.destId] : undefined;
          c.reaction = dest && offer ? `Interesado esta ventana: ${dest.displayName ?? dest.name} (cubre el ${Math.round(offer.share * 100)} % del sueldo).` : 'Hoy no aparece un interesado.';
        } else if (o.id === 'list') c.reaction = TIERS[u.tier].paidTransfers ? 'Pasa a ser candidato preferido de las ofertas.' : '';
        else if (o.id === 'cut') {
          // Más opciones: «Bajarle el sueldo».
          const sp = u.squad.find((x) => x.id === d.playerId);
          const cut = sp ? exitCutWage(sp) : null;
          c.weeklyWages = sp && cut !== null ? cut - sp.wage : 0;
          c.reaction = sp?.personality === 'Ambicioso' ? `Lo toma muy mal: moral ${EXIT_SUGGESTION.cut.ambitiousMorale} y pide irse.` : `Lo toma mal: moral ${EXIT_SUGGESTION.cut.morale}.`;
        } else if (o.id === 'use') c.reaction = `Confianza del DT ${EXIT_SUGGESTION.use.confidence}; el jugador gana minutos y moral +${EXIT_SUGGESTION.use.morale}.`;
        return c;
      }
      case 'managerPick': {
        const cand = d.candidates.find((x) => x.id === o.id);
        if (cand) {
          c.cash = -cand.fee;
          const holder = cand.clubId ? g.clubs[cand.clubId] : undefined;
          c.reaction =
            cand.kind === 'exIdolo'
              ? 'Ídolo del club: la hinchada lo recibe con los brazos abiertos.'
              : cand.kind === 'interino'
                ? 'Interino de la casa, sin costo.'
                : holder
                  ? `Con contrato en ${holder.name}: se paga la compensación.`
                  : 'Libre: sin compensación.';
        }
        return c;
      }
    }
  });
  return { title: d.title, options: out };
}

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 1: aviso previo de quiebra y rescates               */
/* ------------------------------------------------------------------ */
/** Proyección semana a semana hasta el cierre más el receso (ver `rescue.ts`). Pura. */
export function getSolvencyForecast(g: Game): SolvencyForecast {
  return computeSolvencyForecast(g);
}

/** Medidas de rescate disponibles según la situación del club (ver `rescue.ts`). Pura. */
export function getRescueOptions(g: Game): RescueState {
  return computeRescueOptions(g);
}

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 2: ampliaciones y taquilla por partido (contrato)    */
/* ------------------------------------------------------------------ */
/** Las 4 ampliaciones con sus números exactos antes de confirmar (costo, butacas cerradas, mantenimiento, hinchas afuera y recupero). */
export function getExpansionQuotes(g: Game): ExpansionQuote[] {
  const u = userClub(g);
  return EXPANSION_SIZES.map((size) => expansionQuoteFor(g, u, size));
}

/** Partidos de local de la temporada actual con su taquilla (más reciente primero). */
export function getGateLines(g: Game): GateLine[] {
  return [...(g.gateLog ?? [])].reverse();
}
