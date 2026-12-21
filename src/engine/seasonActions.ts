import { createRng, hashSeed, int } from './rng';
import { CALENDAR, ECONOMY, LOANS, MANAGER, MANAGER_MARKET, PLAYERS, TIERS, PITCH } from './tiers.config';
import { type Club, type Decision, type Directive, type Game, type Player, type Style, type WeekReport, type WorkKind, type PitchCare, type VenueKind, type RescueKind, type ExpansionSize } from './types';
import { clampDiscount, clampPrice, credit, debit, loanWeeklyPayment, clubDebtCap, severanceCost, worksQuote, pitchCareOf, pitchOf, reseedQuote, forcedReseedCost, venueOf, isFacilityKind } from './economy';
import { upgradeFacility } from './facilities';
import { loansOut } from './players';
import { expansionStartedMessage, startExpansionFor } from './expansion';
import { resolveSponsorPoach } from './sponsorPoach';
import { canSpend, windowBudgetPending, improveContract, resolveBid, resolveBidSpecial, resolveProposal, resolveRenewal, type ProposalStatus } from './transfers';
import { applyRescueMeasure } from './rescue';
import { applyManagerConfidence, addNews, clamp, club as getClub, dropPlayerDecisions, fmtExact, userClub } from './util';
import { confirmInterim, getHirePreview, managerFireCost, managerSearchBlocker, signFromMarket } from './managerMarket';
import { getLoanOutStatus, loanBlockMessage } from './loans';
import { resolveDilemma } from './dilemmas';
import { resolveExitSuggestion } from './pedidoDt';
import { contradictionPenalty, idolExitPenalty, idolLoanPenalty, resolveClassicBonus, resolveManagerPick, resolvePoaching } from './soul';
import { WORK_NAMES, replaceManager, advanceWeek } from './seasonWeek';
import { decisionMemo, noteManager, remember } from './press';

export type SkipStop = 'budget' | 'proposal' | 'bid' | 'admin' | 'manager' | 'closing' | 'gameOver' | null;

/**
 * Avanza la pretemporada hasta la fecha 1. Se detiene (sin avanzar más) si hay pedidos del DT,
 * ofertas entrantes, una alerta de administración o la elección obligatoria del DT.
 */
export function skipToMatchday1(g: Game): { reports: WeekReport[]; stoppedBy: SkipStop } {
  const reports: WeekReport[] = [];
  const u = userClub(g);
  const blocker = (): SkipStop =>
    g.gameOver
      ? 'gameOver'
      : g.closing
        ? 'closing'
        : windowBudgetPending(g)
          ? 'budget'
          : g.decisions.some((d) => d.kind === 'proposal')
          ? 'proposal'
          : g.decisions.some((d) => d.kind === 'bid')
            ? 'bid'
            : u.adminWeeksLeft !== null
              ? 'admin'
              : managerSearchBlocker(g)
                ? 'manager'
                : null;
  let stop = blocker();
  while (stop === null && g.week < CALENDAR.leagueStart) {
    reports.push(advanceWeek(g));
    stop = blocker();
  }
  return { reports, stoppedBy: stop };
}

/* ------------------------------------------------------------------ */
/* Acciones del presidente                                             */
/* ------------------------------------------------------------------ */
export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Resultado de resolver una decisión. `closed`: ya no está en `g.decisions`. `blocked`: solo los pedidos del DT
 * (aprobar o contraofertar falló por una restricción recuperable: el pedido SIGUE en `g.decisions`, idéntico, y
 * `message` dice por qué). `renegotiating`: rechazaron la contraoferta y el pedido sigue con la ronda siguiente.
 */
export interface DecisionOutcome {
  message: string;
  status: ProposalStatus;
}

export function resolveDecisionOutcome(g: Game, id: number, option: string, expired = false): DecisionOutcome {
  const memo = decisionMemo(g, id, option, expired); // antes de resolver: el jugador vendido ya no estará después
  const out = resolveDecisionCore(g, id, option);
  if (memo && out.status === 'closed') remember(g, memo.kind, memo.text);
  return out;
}

function resolveDecisionCore(g: Game, id: number, option: string): DecisionOutcome {
  const i = g.decisions.findIndex((d) => d.id === id);
  if (i < 0) return { message: 'La decisión ya no está.', status: 'closed' };
  const d = g.decisions[i] as Decision;
  // Los pedidos del DT se quitan solo si la operación se cierra (o se veta, vence o se rompe la negociación).
  if (d.kind === 'proposal') return resolveProposal(g, d, option);
  // Ofertas por tus jugadores (Fase 3): tope de titulares y contraoferta; la decisión puede seguir pendiente.
  if (d.kind === 'bid') {
    const special = resolveBidSpecial(g, d, option);
    if (special) return special;
  }
  // Blindar sin caja se bloquea: la tarjeta queda en pantalla para elegir otra opción.
  if (d.kind === 'poaching' && option === 'shield' && !canSpend(userClub(g), d.shield))
    return { message: `No hay caja para blindar al DT (${fmtExact(d.shield)}): superaría el piso de gasto.`, status: 'blocked' };
  g.decisions.splice(i, 1);
  return { message: resolveClosing(g, d, option), status: 'closed' };
}

/**
 * Resuelve una decisión y devuelve el mensaje. Para saber si se cerró, mirar si `id` sigue en `g.decisions`
 * (un pedido del DT que no se pudo concretar queda ahí), o usar `resolveDecisionOutcome`.
 */
/** `expired`: la decisión venció y se resolvió sola (el periodista no se la atribuye al presidente). */
export function resolveDecision(g: Game, id: number, option: string, expired = false): string {
  return resolveDecisionOutcome(g, id, option, expired).message;
}

function resolveClosing(g: Game, d: Exclude<Decision, { kind: 'proposal' }>, option: string): string {
  const u = userClub(g);
  switch (d.kind) {
    case 'sponsor': {
      const o = d.offers[Number(option)] ?? d.offers[1];
      if (!o) return 'Sin sponsor.';
      u.sponsor = { ...o };
      g.preseason.sponsorDone = true;
      return `Firmaste con ${o.name}: ${fmtExact(o.annual)} por año.`;
    }
    case 'naming': {
      // 'accept' = la oferta de siempre; 'accept1' y 'accept2' = las ofertas extra (decisiones viejas: solo 'accept').
      const o = option === 'accept' ? d.offer : option.startsWith('accept') ? d.offers?.[Number(option.slice(6))] : undefined;
      if (!o) return 'Rechazaste el naming del estadio.';
      u.naming = { ...o };
      u.approval = clamp(u.approval - (o.approvalHit ?? ECONOMY.namingApprovalHit), 0, 100);
      if (o.upfront) credit(u, 'naming', o.upfront);
      return `El estadio lleva el nombre de ${o.name}.${o.upfront ? ` Cobrás ${fmtExact(o.upfront)} de adelanto.` : ''}`;
    }
    case 'bid':
      return resolveBid(g, d, option);
    case 'renewal':
      return resolveRenewal(g, d, option);
    case 'dilemma':
      return resolveDilemma(g, d, option);
    case 'classicBonus':
      return resolveClassicBonus(g, d, option);
    case 'poaching':
      return resolvePoaching(g, d, option);
    case 'managerPick':
      return resolveManagerPick(g, d, option);
    case 'exitSuggestion':
      return resolveExitSuggestion(g, d, option);
    case 'sponsorPoach':
      return resolveSponsorPoach(g, d, option);
  }
}

/** Bloque 5 · Fase 2: ampliación de tribunas por tamaño (una a la vez; el costo y las butacas cerradas salen de la cotización). */
export function startExpansion(g: Game, size: ExpansionSize): ActionResult {
  const u = userClub(g);
  const r = startExpansionFor(g, u, size);
  if (!r.ok) return { ok: false, message: r.message };
  return { ok: true, message: expansionStartedMessage(r.quote) };
}

export function setPricing(g: Game, p: number, d?: number): ActionResult {
  const u = userClub(g);
  // Precio congelado: una vez vendidos los abonos, entrada y descuento quedan fijos hasta la próxima pretemporada.
  if (g.preseason.pricingDone) return { ok: false, message: 'Los precios quedan fijos hasta la próxima pretemporada.' };
  u.pricing.p = clampPrice(p);
  if (d !== undefined) {
    if (g.week !== 1) return { ok: false, message: 'El descuento de abonos solo se define en la pretemporada, antes de la semana 1.' };
    if (g.preseason.pricingDone) return { ok: false, message: 'Los abonos de esta temporada ya se vendieron.' };
    u.pricing.d = clampDiscount(d);
  }
  return { ok: true, message: 'Precios actualizados.' };
}

export function setDirective(g: Game, directive: Directive): ActionResult {
  const u = userClub(g);
  if (directive === 'Ganar Ya' && u.manager.confidence < MANAGER.ganarYaMin)
    return { ok: false, message: `Ganar Ya requiere confianza del DT de ${MANAGER.ganarYaMin} o más.` };
  u.directive = directive;
  return { ok: true, message: `Directiva: ${directive}.` };
}

export function setBudgets(g: Game, transfer: number, wageWeekly: number): ActionResult {
  const u = userClub(g);
  // Con presupuesto de ventana (4 escalones) el techo de traspasos lo fija el escalón; acá solo se edita la masa salarial.
  if (!u.windowBudget) u.transferBudget = Math.max(0, Math.round(transfer));
  u.wageBudget = Math.max(0, Math.round(wageWeekly));
  return { ok: true, message: 'Presupuestos actualizados.' };
}

export function courseCost(c: Club): number {
  return TIERS[c.tier].annualRevenue * ECONOMY.managerCourseCost;
}

/** Por qué no se puede mandar al DT a capacitación ahora (null = se puede). */
export function courseBlocker(g: Game): string | null {
  const m = userClub(g).manager;
  if (g.closing) return 'Primero terminá el cierre de temporada.';
  if (m.interim) return 'El interino no hace cursos: primero elegí DT.';
  if (m.course) return `${m.name} ya está en capacitación.`;
  if (m.lastCourseSeason === g.season) return 'El DT ya hizo un curso esta temporada.';
  return null;
}

/**
 * Capacitación diferida: se paga al inscribirlo y termina en 1–2 semanas (sub-semilla: no mueve `g.rng`).
 * Una activa a la vez y una por temporada. Si el DT se va antes de terminarla, se pierde la inversión.
 */
export function sendManagerToCourse(g: Game): ActionResult {
  const u = userClub(g);
  const m = u.manager;
  const blocked = courseBlocker(g);
  if (blocked) return { ok: false, message: blocked };
  const cost = courseCost(u);
  if (!canSpend(u, cost)) return { ok: false, message: `No hay caja para la capacitación (${fmtExact(cost)}): superaría el piso de gasto.` };
  debit(u, 'course', cost);
  m.lastCourseSeason = g.season;
  // La mejora se sortea al inscribirlo con el RNG de la partida (las mismas tiradas que el curso instantáneo de
  // antes, así la secuencia no cambia) y se aplica al completarlo. La duración sale de una sub-semilla.
  const [a, b] = MANAGER.courseGain;
  const gain = { C: int(g.rng, a, b), M: int(g.rng, a, b), S: int(g.rng, a, b) };
  const [w1, w2] = MANAGER_MARKET.course.weeks;
  const weeks = int(createRng(hashSeed(g.seed, g.season, g.week, 'curso-dt-semanas', m.name)), w1, w2);
  m.course = { season: g.season, weeksLeft: weeks, cost, gain };
  return { ok: true, message: `${m.name} empieza la capacitación (${fmtExact(cost)}): termina en ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}.` };
}

export function requestStyleChange(g: Game, style: Style): ActionResult {
  const u = userClub(g);
  const m = u.manager;
  if (m.style === style) return { ok: false, message: `Ya juega ${style}.` };
  m.style = style;
  applyManagerConfidence(m, MANAGER.styleChangeConfidence);
  m.styleAdaptLeft = MANAGER.styleAdaptMatches;
  return { ok: true, message: `Nuevo estilo: ${style}. Seis partidos de adaptación.` };
}

export function startWorks(g: Game, kind: WorkKind): ActionResult {
  if (isFacilityKind(kind)) return upgradeFacility(g, kind) as ActionResult;
  const u = userClub(g);
  if (u.stadium.works.some((w) => w.kind === kind)) return { ok: false, message: 'Ya hay una obra de ese tipo en curso.' };
  const q = worksQuote(u, kind);
  if (!q.available) return { ok: false, message: 'No se puede mejorar más.' };
  if (u.balance - q.cost < -clubDebtCap(u) * ECONOMY.spendFloorShare) return { ok: false, message: 'No alcanza la caja para esa obra.' };
  debit(u, 'works', q.cost);
  u.stadium.works.push({ kind, weeksLeft: q.weeks, cost: q.cost, amount: q.amount, ...(q.opex !== undefined ? { opex: q.opex } : {}) });
  return { ok: true, message: `Obra iniciada: ${WORK_NAMES[kind]} (${q.weeks} semanas).` };
}

/** Cuidado del césped: cambia el costo semanal de mantenimiento y la recuperación semanal del campo. */
export function setPitchCare(g: Game, care: PitchCare): ActionResult {
  const u = userClub(g);
  if (pitchCareOf(u) === care) return { ok: false, message: 'Ya es el cuidado actual.' };
  u.stadium.pitchCare = care;
  return { ok: true, message: `Cuidado del césped: ${PITCH_CARE_NAMES[care]}.` };
}

/** Resiembra: pago único que levanta el estado del campo. */
export function reseedPitch(g: Game): ActionResult {
  const u = userClub(g);
  const q = reseedQuote(u);
  if (!q.available) return { ok: false, message: 'El césped ya está en muy buen estado.' };
  if (u.balance - q.cost < -clubDebtCap(u) * ECONOMY.spendFloorShare) return { ok: false, message: 'No alcanza la caja para resembrar.' };
  debit(u, 'infra', q.cost); // mantenimiento: cuenta en FFP (las obras 'works' no)
  u.stadium.pitch = q.after;
  return { ok: true, message: 'Césped resembrado.' };
}

/**
 * Césped en el piso: la liga obliga a resembrar a `forcedReseedMult` veces el precio (cualquier club; la IA con
 * cuidado estándar nunca llega). Y un aviso único al usuario cuando baja de `warnBelow`.
 */
export function pitchUpkeep(g: Game, c: Club): void {
  if (pitchOf(c) <= PITCH.min + 1e-9) {
    const cost = forcedReseedCost(c);
    debit(c, 'fines', cost); // multa de la liga: cuenta en FFP
    c.stadium.pitch = Math.min(PITCH.reseed.cap, pitchOf(c) + PITCH.reseed.gain);
    if (c.isUser) addNews(g, `La liga obligó a resembrar el césped (estaba en ${Math.round(PITCH.min * 100)} %): ${fmtExact(cost)}.`);
  }
  const low = pitchOf(c) < PITCH.warnBelow;
  if (low && !c.stadium.pitchLow && c.isUser)
    addNews(g, `El césped bajó del ${Math.round(PITCH.warnBelow * 100)} %. Si llega al ${Math.round(PITCH.min * 100)} %, la liga obliga a resembrar por ${fmtExact(forcedReseedCost(c))}.`);
  if (low) c.stadium.pitchLow = true;
  else delete c.stadium.pitchLow;
}

/** Cierra la gastronomía o la tienda: vuelve al nivel base y deja de pagar su gasto semanal. Sin reintegro. */
export function closeVenue(g: Game, kind: VenueKind): ActionResult {
  const u = userClub(g);
  if (venueOf(u, kind).level <= 0) return { ok: false, message: 'No hay nada que cerrar.' };
  if (u.stadium.works.some((w) => w.kind === kind)) return { ok: false, message: 'Hay una obra en curso.' };
  u.stadium[kind] = { level: 0, opex: 0 };
  return { ok: true, message: `Cerraste la ${WORK_NAMES[kind]}: vuelve al nivel base.` };
}

export const PITCH_CARE_NAMES: Record<PitchCare, string> = { reducido: 'reducido', estandar: 'estándar', intensivo: 'intensivo' };

export function takeLoan(g: Game, amount: number): ActionResult {
  const u = userClub(g);
  if (!TIERS[u.tier].bankLoans) return { ok: false, message: `Los bancos prestan desde la ${TIERS[4].name}.` };
  const max = TIERS[u.tier].annualRevenue * ECONOMY.loanMaxRatio - u.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
  // Auditoría F6 · A10: un monto no numérico (NaN) nunca llega a la caja. Infinity se acota al máximo, como siempre.
  if (Number.isNaN(amount)) return { ok: false, message: 'Monto de préstamo inválido.' };
  const principal = Math.min(amount, max);
  if (principal <= 0) return { ok: false, message: 'El banco no presta más.' };
  const weekly = loanWeeklyPayment(principal);
  u.loans.push({ principal, weekly, weeksLeft: ECONOMY.loanWeeks });
  // El capital recibido es financiación: entra en la caja, no en los ingresos ni en el FFP.
  credit(u, 'loanIn', principal);
  return { ok: true, message: `Préstamo de ${fmtExact(principal)}: ${fmtExact(weekly)} por semana durante 2 años.` };
}

export function releasePlayer(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'El jugador no está en el plantel.' };
  if (p.loanFrom) return { ok: false, message: 'Es un cedido: vuelve solo a fin de temporada.' };
  if (u.squad.length <= PLAYERS.minSquad) return { ok: false, message: `El plantel no puede bajar de ${PLAYERS.minSquad}.` };
  // Nunca se queda sin arquero propio (el emergencia no es un plantel).
  if (p.pos === 'POR' && !u.squad.some((x) => x.id !== p.id && x.pos === 'POR' && !x.loanFrom))
    return { ok: false, message: 'Es el único arquero del plantel: no se puede rescindir.' };
  const cost = severanceCost(p, g.week);
  if (!canSpend(u, cost)) return { ok: false, message: `No hay caja para rescindirlo (${fmtExact(cost)}): superaría el piso de gasto.` };
  debit(u, 'severance', cost);
  idolExitPenalty(g, p, 'libre');
  u.squad.splice(u.squad.indexOf(p), 1);
  dropPlayerDecisions(g, p.id);
  return { ok: true, message: `Rescindiste a ${p.name}: ${fmtExact(cost)}.` };
}

/** Cesiones salientes en curso del club. */
export function loanOutCount(c: Club): number {
  return loansOut(c).length;
}

/**
 * Cede a un jugador del plantel (cualquier edad) hasta el cierre de la temporada, si hay un club interesado en la ventana.
 * No ocupa cupo del plantel; el club sigue pagando la parte del sueldo que no cubre el destino. Sin repesca.
 * Costos: titular → confianza del DT; mayor de 22 → su moral; ídolo → la mitad del golpe a la hinchada de venderlo.
 */
export function loanOutPlayer(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const { block, offer } = getLoanOutStatus(g, playerId);
  if (block || !offer) return { ok: false, message: loanBlockMessage(block ?? 'Sin interesados') };
  const p = u.squad.find((x) => x.id === playerId) as Player;
  u.squad.splice(u.squad.indexOf(p), 1);
  p.loanTo = offer.destId;
  p.loanCover = offer.share;
  p.transferListed = false;
  delete p.loanListed;
  u.loanedOut = [...loansOut(u), p];
  dropPlayerDecisions(g, p.id);
  if (offer.starter) applyManagerConfidence(u.manager, -LOANS.starterConfidenceHit);
  if (offer.moraleDrop) p.morale = clamp(p.morale - LOANS.adultMoraleHit, 0, 100);
  if (offer.idol) idolLoanPenalty(g, p);
  const dest = getClub(g, offer.destId).name;
  return { ok: true, message: `${p.name} sale cedido a ${dest} hasta fin de temporada: cubren el ${Math.round(offer.share * 100)} % del sueldo.` };
}

export function improvePlayerContract(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return { ok: false, message: 'Jugador no disponible.' };
  const before = p.wage;
  if (!improveContract(g, u, p)) return { ok: false, message: `${p.name} no acepta o ya cobra lo justo.` };
  return { ok: true, message: `${p.name} pasa de ${fmtExact(before)} a ${fmtExact(p.wage)} por semana.` };
}

/** Por qué no se puede despedir al DT ahora (null = se puede). */
function fireBlocker(g: Game): string | null {
  if (g.closing) return 'Primero terminá el cierre de temporada.';
  if (userClub(g).manager.interim) return 'El interino no tiene contrato: elegí DT en el mercado o confirmalo.';
  return null;
}

/** Despide al DT: paga la indemnización, asume un interino y se abre el mercado de DTs. */
export function fireManager(g: Game): ActionResult {
  const blocked = fireBlocker(g);
  if (blocked) return { ok: false, message: blocked };
  const u = userClub(g);
  const cost = managerFireCost(u);
  debit(u, 'managerOut', cost); // gestión del DT, no multa
  const contradiction = contradictionPenalty(g);
  const firedName = u.manager.name;
  replaceManager(g, u, 'fue despedido');
  noteManager(g, false, firedName);
  return { ok: true, message: `Indemnización: ${fmtExact(cost)}.${contradiction ? ' La hinchada lo vive como una contradicción.' : ''}` };
}

/**
 * Contrata a un candidato del mercado de DTs (o confirma al interino con `'interino'`). Con un DT de verdad en
 * el banco, primero lo despide (indemnización y contradicción, igual que `fireManager`). Las consecuencias exactas
 * salen de `getHirePreview` antes de confirmar.
 */
export function hireManager(g: Game, candidateId: string): ActionResult {
  const u = userClub(g);
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  if (candidateId === 'interino') return confirmInterim(g);
  const pv = getHirePreview(g, candidateId);
  if (!pv) return { ok: false, message: 'Ese candidato ya no está en el mercado.' };
  if (!pv.affordable) return { ok: false, message: `No alcanza la caja: hacen falta ${fmtExact(pv.total)}.` };
  if (!u.manager.interim) {
    const fired = fireManager(g);
    if (!fired.ok) return fired;
  }
  const signed = signFromMarket(g, candidateId);
  if (signed.ok) noteManager(g, true, pv.candidate.manager.name);
  return signed;
}

/** Avanza hasta terminar la temporada actual (para tests y simulación rápida). */
export function advanceSeason(g: Game, onWeek?: (g: Game) => void): void {
  const s = g.season;
  while (!g.gameOver && g.season === s) {
    onWeek?.(g);
    advanceWeek(g, { auto: true });
  }
}


/** Bloque 5 · Fase 1: aplica una medida de rescate (la lógica vive en `rescue.ts`). */
export function applyRescue(g: Game, kind: RescueKind, playerId?: number): ActionResult {
  return applyRescueMeasure(g, kind, playerId);
}
