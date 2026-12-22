/**
 * Pedido del DT: textos claros de la tarjeta de fichaje y sugerencia acotada de salidas.
 *
 * - Rótulos de la tarjeta (`proposalHeadline`, `proposalKindLabel`, `getProposalCostBreakdown`): puros, sin RNG.
 * - Sugerencia de salidas: como máximo `EXIT_SUGGESTION.perWindow` por ventana y solo con un motivo real del motor
 *   (plantel cerca del tope, juvenil con potencial sin minutos o suplente caro fuera del XI). No es un pedido de
 *   fichaje: no ocupa lugar en el tope de 25 ni usa el presupuesto de la ventana. Sus opciones marcan al jugador
 *   (lista de transferibles o disponible para cesión), le bajan el sueldo o piden que juegue más: nunca venden ni ceden solas. Es determinística y no consume `g.rng`.
 */
import { getLoanOutStatus } from './loans';
import { usualXI } from './players';
import { EXIT_SUGGESTION, SQUAD, TIERS } from './tiers.config';
import { currentWindow, setTransferListed, windowEnd } from './transfers';
import type { Club, Decision, DecisionOption, ExitReason, ExitRoute, Game, Player, ProposalKind, TransferProposal } from './types';
import { applyManagerConfidence, addDecision, club as getClub, fmtExactWeekly, userClub } from './util';
import { wRef } from './valuation';

/* ------------------------------------------------------------------ */
/* Rótulos de la tarjeta de pedido                                     */
/* ------------------------------------------------------------------ */
/** Línea de cabecera inequívoca: qué propone el DT (va antes del nombre del jugador). */
export function proposalHeadline(kind: ProposalKind): string {
  if (kind === 'loan') return 'El DT pide traer a préstamo a';
  if (kind === 'free') return 'El DT pide fichar libre a';
  return 'El DT pide comprar a';
}

/** Tipo de operación: «Agente libre + prima» solo si hay prima de firma. */
export function proposalKindLabel(prop: Pick<TransferProposal, 'kind' | 'signingBonus'>): string {
  if (prop.kind === 'free') return prop.signingBonus > 0 ? 'Agente libre + prima' : 'Agente libre';
  return prop.kind === 'loan' ? 'Cesión' : 'Pase';
}

/** Cifra de costo de un pedido (dinero exacto). `wide`: ocupa dos columnas de la grilla. */
export interface ProposalCostFigure {
  label: string;
  amount: number;
  /** Monto semanal (sueldo) en vez de un pago único. */
  weekly: boolean;
  sub: string;
  wide: boolean;
}

/**
 * Desglose directo del costo de un pedido, sin bloques engañosos:
 * - Pase: traspaso (y la prima, si la hubiera).
 * - Agente libre: la prima de firma (o £0 sin prima).
 * - Cesión: cargo £0 y el sueldo semanal real que paga el club.
 */
export function getProposalCostBreakdown(prop: TransferProposal): ProposalCostFigure[] {
  if (prop.kind === 'loan')
    return [
      { label: 'Cargo', amount: 0, weekly: false, sub: 'sin traspaso', wide: false },
      { label: 'Sueldo', amount: prop.wage, weekly: true, sub: 'lo paga el club', wide: false },
    ];
  if (prop.kind === 'free')
    return [
      {
        label: proposalKindLabel(prop),
        amount: prop.signingBonus,
        weekly: false,
        sub: prop.signingBonus > 0 ? 'prima de firma' : 'sin traspaso ni prima',
        wide: true,
      },
    ];
  const out: ProposalCostFigure[] = [{ label: 'Traspaso', amount: prop.fee, weekly: false, sub: '', wide: prop.signingBonus <= 0 }];
  if (prop.signingBonus > 0) out.push({ label: 'Prima', amount: prop.signingBonus, weekly: false, sub: 'de firma', wide: false });
  return out;
}

/* ------------------------------------------------------------------ */
/* Disponible para cesión                                              */
/* ------------------------------------------------------------------ */
export type PedidoActionResult = { ok: boolean; message: string };

/**
 * Marca (o desmarca) a un jugador como disponible para cesión. Solo marca: la cesión se confirma desde su ficha
 * (`loanOutPlayer`, con destino y reparto del sueldo a la vista) mientras la ventana esté abierta.
 */
export function setLoanListed(g: Game, playerId: number, listed: boolean): PedidoActionResult {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'El jugador no está en el plantel.' };
  if (p.loanFrom) return { ok: false, message: 'Es un cedido: vuelve a su club al cierre.' };
  if (!listed) {
    delete p.loanListed;
    return { ok: true, message: `${p.name} ya no está disponible para cesión.` };
  }
  p.loanListed = true;
  return { ok: true, message: `${p.name} queda disponible para cesión: confirmala desde su ficha (Ceder) mientras la ventana esté abierta.` };
}

/* ------------------------------------------------------------------ */
/* Sugerencia de salidas                                               */
/* ------------------------------------------------------------------ */
export interface ExitCandidate {
  player: Player;
  reason: ExitReason;
  route: ExitRoute;
}

const pendingProposals = (g: Game): number => g.decisions.filter((d) => d.kind === 'proposal').length;

/** Lugares ocupados del plantel: jugadores más pedidos de fichaje pendientes (cada pedido reserva un lugar). */
export function exitOccupancy(g: Game, club: Club = userClub(g)): number {
  return club.squad.length + pendingProposals(g);
}

/** El descarte es necesario: el plantel ya es largo (desde `SQUAD.longFrom` contando los pedidos pendientes). */
export function exitNeeded(g: Game, club: Club = userClub(g)): boolean {
  return exitOccupancy(g, club) >= SQUAD.longFrom;
}

/** Titulares habituales: el mejor XI sin contar lesiones. */
function usualStarters(c: Club): Set<number> {
  const healthy = { ...c, squad: c.squad.map((p) => ({ ...p, injury: 0 })) };
  return new Set(usualXI(healthy).flatMap((s) => (s.player ? [s.player.id] : [])));
}

const hasProspect = (p: Player): boolean => p.age <= EXIT_SUGGESTION.youthMaxAge && p.pot - p.ovr >= EXIT_SUGGESTION.youthPotGap;

/** Salida posible para el jugador, empezando por la preferida (null si ninguna se puede hoy). */
function routeFor(g: Game, club: Club, p: Player, prefer: ExitRoute, strict = false): ExitRoute | null {
  const canList = TIERS[club.tier].paidTransfers;
  const canLoan = getLoanOutStatus(g, p.id).block === null;
  const order: ExitRoute[] = prefer === 'loan' ? ['loan', 'transfer'] : ['transfer', 'loan'];
  for (const r of strict ? [prefer] : order) if (r === 'loan' ? canLoan : canList) return r;
  return null;
}

/**
 * Candidato a salida según el motor (puro, sin RNG). Motivos, en este orden:
 * 1. Plantel largo (desde `SQUAD.longFrom` contando pedidos): el suplente más flojo.
 * 2. Juvenil (<= 21) con potencial y sin minutos: el de más margen, a cesión.
 * 3. Suplente caro fuera del XI (sueldo >= 1,3 × W_ref): el que más se pasa.
 * Nunca propone a un titular habitual, a un ídolo, a un cedido, a quien ya está marcado o tiene una oferta
 * pendiente, ni deja al club con menos de 2 arqueros. Sin motivo real → null.
 */
export function getExitSuggestionCandidate(g: Game): ExitCandidate | null {
  if (g.closing || g.gameOver || currentWindow(g.week) === null) return null;
  const u = userClub(g);
  const starters = usualStarters(u);
  const keepers = u.squad.filter((p) => p.pos === 'POR' && !p.loanFrom).length;
  const withBid = new Set(g.decisions.flatMap((d) => (d.kind === 'bid' ? [d.bid.playerId] : [])));
  const pool = u.squad.filter(
    (p) =>
      !p.loanFrom &&
      !p.transferListed &&
      !p.loanListed &&
      !p.isIdol &&
      !p.wantsOut &&
      !starters.has(p.id) &&
      !withBid.has(p.id) &&
      !(p.pos === 'POR' && keepers <= EXIT_SUGGESTION.minKeepers),
  );
  if (exitOccupancy(g, u) >= EXIT_SUGGESTION.fullSquadFrom) {
    const weakest = [...pool].sort((a, b) => a.ovr - b.ovr || b.wage - a.wage || a.id - b.id);
    for (const p of weakest) {
      const route = routeFor(g, u, p, hasProspect(p) ? 'loan' : 'transfer');
      if (route) return { player: p, reason: 'plantelLleno', route };
    }
  }
  const played = g.tables[u.tier]?.[u.id]?.p ?? 0;
  const youth = pool
    .filter((p) => hasProspect(p) && p.apps <= EXIT_SUGGESTION.youthMaxAppsShare * played)
    .sort((a, b) => b.pot - b.ovr - (a.pot - a.ovr) || b.pot - a.pot || a.id - b.id);
  for (const p of youth) if (routeFor(g, u, p, 'loan', true)) return { player: p, reason: 'juvenilSinMinutos', route: 'loan' };
  const excess = (p: Player): number => p.wage - wRef(p.ovr);
  const expensive = pool
    .filter((p) => p.age > EXIT_SUGGESTION.youthMaxAge && p.wage >= EXIT_SUGGESTION.expensiveRatio * wRef(p.ovr))
    .sort((a, b) => excess(b) - excess(a) || a.id - b.id);
  for (const p of expensive) {
    const route = routeFor(g, u, p, 'transfer');
    if (route) return { player: p, reason: 'suplenteCaro', route };
  }
  return null;
}

/** Rótulo corto del motivo (insignia de la tarjeta). */
export function exitReasonLabel(reason: ExitReason): string {
  if (reason === 'plantelLleno') return 'Plantel largo';
  if (reason === 'juvenilSinMinutos') return 'Juvenil sin minutos';
  return 'Suplente caro';
}

function exitBody(u: Club, c: ExitCandidate): string {
  const m = u.manager.name;
  const p = c.player;
  const what = c.route === 'transfer' ? 'ponerlo en transferibles' : 'buscarle una cesión';
  if (c.reason === 'plantelLleno')
    return `${m} pide aliviar el plantel: ya es largo contando sus pedidos y cada jugador cobra sueldo. ${p.name} no entra en el XI; sugiere ${what}.`;
  if (c.reason === 'juvenilSinMinutos') return `${m} quiere que ${p.name} sume minutos: tiene potencial y no entra en el XI. Sugiere ${what}.`;
  return `${p.name} cobra muy por encima de su nivel y no entra en el XI. ${m} sugiere ${what}.`;
}

/** Más opciones: sueldo nuevo de «Bajarle el sueldo» (nunca por debajo de 0,6 × W_ref); null si ya no hay de dónde recortar. */
export function exitCutWage(p: Player): number | null {
  const w = Math.max(Math.round(p.wage * (1 - EXIT_SUGGESTION.cut.share)), Math.round(wRef(p.ovr) * 0.6));
  return w < p.wage ? w : null;
}

function exitOptions(c: ExitCandidate): DecisionOption[] {
  const act: DecisionOption =
    c.route === 'transfer'
      ? { id: 'list', label: 'Poner en transferibles', consequence: 'Queda en venta: cada oferta llega al Mercado y decidís vos.' }
      : { id: 'loan', label: 'Buscar cesión', consequence: 'Queda disponible para cesión: la confirmás desde su ficha, con destino y sueldo a la vista.' };
  const p = c.player;
  const cut = exitCutWage(p);
  const out: DecisionOption[] = [act];
  if (cut !== null)
    out.push({
      id: 'cut',
      label: 'Bajarle el sueldo',
      consequence: `Pasa de ${fmtExactWeekly(p.wage)} a ${fmtExactWeekly(cut)} (ahorrás ${fmtExactWeekly(p.wage - cut)}). Moral ${EXIT_SUGGESTION.cut.morale}${p.personality === 'Ambicioso' ? `; es Ambicioso: moral ${EXIT_SUGGESTION.cut.ambitiousMorale} y pide irse` : ''}.`,
    });
  out.push({
    id: 'use',
    label: 'Pedirle al DT que lo use más',
    consequence: `Al DT no le gusta (confianza ${EXIT_SUGGESTION.use.confidence}). El jugador suma minutos (moral +${EXIT_SUGGESTION.use.morale}) y se le borra el desuso. No vende ni cede.`,
  });
  out.push({ id: 'keep', label: 'Mantener en el plantel', consequence: 'Sigue en el plantel.' });
  return out;
}

/**
 * El DT sugiere una salida si hay motivo real y no usó su cupo de la ventana. No cuenta como pedido de fichaje.
 * Vence al cerrar la ventana (sin efecto). Devuelve la decisión creada o null.
 */
export function suggestExit(g: Game): Decision | null {
  const w = currentWindow(g.week);
  if (w === null || g.closing || g.gameOver) return null;
  const u = userClub(g);
  const mark = u.exitSuggestions;
  const used = mark && mark.season === g.season && mark.window === w ? mark.count : 0;
  if (used >= EXIT_SUGGESTION.perWindow) return null;
  if (g.decisions.some((d) => d.kind === 'exitSuggestion')) return null;
  const c = getExitSuggestionCandidate(g);
  if (!c) return null;
  u.exitSuggestions = { season: g.season, window: w, count: used + 1 };
  return addDecision(g, {
    kind: 'exitSuggestion',
    playerId: c.player.id,
    reason: c.reason,
    route: c.route,
    title: `Salida sugerida: ${c.player.name}`,
    body: exitBody(u, c),
    options: exitOptions(c),
    defaultOption: 'expire',
    expires: windowEnd(g.week),
  });
}

/** Resuelve la sugerencia: las opciones solo marcan al jugador; «Mantener» molesta al DT solo si el descarte era necesario. */
export function resolveExitSuggestion(g: Game, d: Extract<Decision, { kind: 'exitSuggestion' }>, option: string): string {
  const u = getClub(g, g.userId);
  const p = u.squad.find((x) => x.id === d.playerId);
  if (option === 'expire') return `Venció la sugerencia del DT${p ? ` sobre ${p.name}` : ''}.`;
  if (!p) return 'El jugador ya no está en el plantel.';
  if (option === 'list') return setTransferListed(g, p.id, true).message;
  if (option === 'loan') return setLoanListed(g, p.id, true).message;
  if (option === 'cut') {
    const cut = exitCutWage(p);
    if (cut === null) return `${p.name} ya cobra lo mínimo posible: sigue igual.`;
    const before = p.wage;
    p.wage = cut;
    if (p.pendingWage !== undefined) p.pendingWage = Math.min(p.pendingWage, cut);
    const amb = p.personality === 'Ambicioso';
    p.morale = Math.max(0, p.morale + (amb ? EXIT_SUGGESTION.cut.ambitiousMorale : EXIT_SUGGESTION.cut.morale));
    if (amb) p.wantsOut = true;
    return `${p.name} cobra ${fmtExactWeekly(cut)} en lugar de ${fmtExactWeekly(before)}.${amb ? ' Se siente destratado y pide irse.' : ' Lo toma mal.'}`;
  }
  if (option === 'use') {
    applyManagerConfidence(u.manager, EXIT_SUGGESTION.use.confidence);
    p.morale = Math.min(100, p.morale + EXIT_SUGGESTION.use.morale);
    p.idleWeeks = 0;
    return `Le pedís al DT que use más a ${p.name}: confianza del DT ${EXIT_SUGGESTION.use.confidence}.`;
  }
  if (exitNeeded(g, u)) {
    applyManagerConfidence(u.manager, EXIT_SUGGESTION.keepConfidence);
    return `${p.name} sigue en el plantel. Al DT no le gusta: necesitaba liberar un lugar.`;
  }
  return `${p.name} sigue en el plantel.`;
}
