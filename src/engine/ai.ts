import { aiExpansion } from './expansion';
import { int, range } from './rng';
import { AI, AI_EXPECTED_WIN_RATE, CALENDAR, ECONOMY, PLAYERS, TIERS, tierMid } from './tiers.config';
import type { AiProfile, Club, Game, Player, Pos } from './types';
import { credit, debit, infraWeekly, projectAnnual, severanceCost, sponsorOffers, namingOffer } from './economy';
import { plannedXI, makePlayer, POSITIONS, randomAge, weeklyWages } from './players';
import { playerValue, reserveOvr, wRef } from './valuation';

const EXPECTED_BONUS = 1 + PLAYERS.winBonusShare * AI_EXPECTED_WIN_RATE;
const MIN_BY_POS: Record<Pos, number> = { POR: 2, DEF: 6, MED: 6, DEL: 4 };

/** Masa salarial semanal de un plantel estándar (11 titulares en T, 9 suplentes en T−5). */
export function standardSquadWage(T: number): number {
  return PLAYERS.starters * wRef(T) + PLAYERS.reserves * wRef(reserveOvr(T));
}

/** OVR de equipo que se puede pagar con una masa salarial semanal dada. */
export function affordableOvr(weekly: number): number {
  let lo = 10;
  let hi = 99;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (standardSquadWage(mid) > weekly) hi = mid;
    else lo = mid;
  }
  return lo;
}

/**
 * Masa salarial semanal sostenible con `share` del dinero libre:
 * ingreso proyectado − infraestructura − devolución de deuda + parte del superávit.
 */
export function sustainableWage(club: Club, share: number, surplusSpend: number = AI.surplusSpend, repayPerYear: number = AI.debtRepayPerYear): number {
  const proj = projectAnnual(club).total;
  const infra = infraWeekly(club) * CALENDAR.weeks;
  const debtRepay = club.balance < 0 ? -club.balance * repayPerYear : 0;
  const floor = proj * AI.surplusFloor;
  const surplus = club.balance > floor ? (club.balance - floor) * surplusSpend : 0;
  const free = Math.max(0, proj - infra - debtRepay + surplus);
  return (free * share) / CALENDAR.weeks / EXPECTED_BONUS;
}

/** Perfil de riesgo del dueño IA (partidas viejas sin perfil: Equilibrado). */
export const aiProfileOf = (club: Club): AiProfile => club.aiProfile ?? 'Equilibrado';

/** Tope salarial de la IA según el perfil de su dueño (% del dinero libre, sin tocar reservas). */
export function aiWageTarget(club: Club): number {
  const prof = AI.profiles[aiProfileOf(club)];
  return Math.max(sustainableWage(club, prof.wageShare, AI.aiSurplusSpend, prof.debtRepay), TIERS[club.tier].weeklyWageBill * AI.minWageBill);
}

/** Los dueños de la IA retiran el excedente por encima del tope de reservas. */
export function aiDividend(club: Club): void {
  if (club.isUser) return;
  const cap = TIERS[club.tier].annualRevenue * AI.reserveCap;
  if (club.balance > cap) club.balance = cap;
}

function sign(g: Game, club: Club, pos: Pos, ovr: number, reserve: boolean): Player {
  const p = makePlayer(g, { pos, ovr, age: randomAge(g.rng), tier: club.tier, squad: club.squad });
  if (reserve) p.ovr = Math.min(p.ovr, Math.round(ovr));
  debit(club, 'signing', p.wage * CALENDAR.weeks * AI.signingFee);
  club.squad.push(p);
  return p;
}

/** Deshace un fichaje de `sign` recién hecho: sale del plantel y recupera la prima, sin cobrar una "venta" inexistente. */
function revertSign(club: Club, p: Player): void {
  const i = club.squad.indexOf(p);
  if (i < 0) return;
  club.squad.splice(i, 1);
  // `debit` suma el gasto al libro: revertirlo lo resta (un `credit` lo duplicaría) y devuelve la caja.
  const fee = p.wage * CALENDAR.weeks * AI.signingFee;
  club.balance += fee;
  club.ledger.signing = (club.ledger.signing ?? 0) - fee;
}

/** La IA gestiona el plantel entre temporadas: las rescisiones se calculan con el contrato completo de la temporada nueva. */
const AI_MARKET_WEEK = 1;

function dropPlayer(club: Club, p: Player): void {
  const i = club.squad.indexOf(p);
  if (i < 0) return;
  club.squad.splice(i, 1);
  // Un recién descendido todavía vende en el mercado de su división anterior, y sus sobredimensionados tienen compradores.
  const market = club.parachute ?? club.tier;
  const share = club.parachute && p.ovr > TIERS[club.tier].ovrMax ? AI.relegatedSellShare : AI.sellShare;
  if (TIERS[club.tier].paidTransfers || TIERS[market].paidTransfers) credit(club, 'transfersIn', playerValue(p, market) * share);
  else if (p.years > 0) debit(club, 'severance', severanceCost(p, AI_MARKET_WEEK));
}

/**
 * Recién descendido: acepta ofertas por los jugadores sobredimensionados para la nueva división
 * (los más caros primero) hasta acercar la masa salarial a su tope.
 */
function sellOversized(g: Game, club: Club, WT: number, T: number): void {
  if (!club.parachute) return;
  const max = TIERS[club.tier].ovrMax;
  const over = club.squad.filter((p) => !p.loanFrom && p.ovr > max).sort((a, b) => b.wage - a.wage);
  for (const p of over) {
    if (weeklyWages(club) <= WT * AI.overTolerance) break;
    const starter = new Set(plannedXI(club).map((x) => x.player?.id)).has(p.id);
    dropPlayer(club, p);
    sign(g, club, p.pos, (starter ? T : reserveOvr(T)) + range(g.rng, -1.5, 1), !starter);
  }
}

/** Garantiza el mínimo por posición (y 16 jugadores) para cualquier club. */
export function ensureMinimumSquad(g: Game, club: Club, T?: number): void {
  const level = T ?? Math.max(TIERS[club.tier].ovrMin - 6, tierMid(club.tier) - 10);
  for (const pos of POSITIONS) {
    const need = club.isUser ? (pos === 'POR' ? 1 : 0) : MIN_BY_POS[pos];
    while (club.squad.filter((p) => p.pos === pos && !p.loanFrom).length < need) {
      const p = makePlayer(g, { pos, ovr: level, age: randomAge(g.rng), tier: club.tier, years: 1, squad: club.squad });
      club.squad.push(p);
    }
  }
  while (club.squad.length < PLAYERS.minSquad) {
    const counts = POSITIONS.map((pos) => [pos, club.squad.filter((p) => p.pos === pos).length / MIN_BY_POS[pos]] as const);
    const pos = [...counts].sort((a, b) => a[1] - b[1])[0]?.[0] ?? 'MED';
    club.squad.push(makePlayer(g, { pos, ovr: level, age: randomAge(g.rng), tier: club.tier, years: 1, squad: club.squad }));
  }
}

/** Homeostasis de la IA: ajusta el plantel a su tope salarial. */
export function aiManageSquad(g: Game, club: Club, maxChanges: number = AI.maxChanges): void {
  if (club.isUser) return;
  // Igual que el usuario: un titular que cobra menos del 70 % de W_ref exige mejora (la IA la concede).
  const xiIds = new Set(plannedXI(club).map((x) => x.player?.id));
  for (const p of club.squad) {
    if (!p.loanFrom && xiIds.has(p.id) && p.wage < wRef(p.ovr) * PLAYERS.morale.underpaidRatio) p.wage = Math.round(wRef(p.ovr));
  }
  const WT = aiWageTarget(club);
  const T = affordableOvr(WT);
  const R = reserveOvr(T);
  ensureMinimumSquad(g, club, R);
  sellOversized(g, club, WT, T);
  let changes = 0;
  // Muy por encima del tope (típico tras descender): ajuste sin límite de cambios.
  if (weeklyWages(club) > WT * AI.overspendLimit) maxChanges = PLAYERS.maxSquad;
  // Exceso de plantel: soltar los peores.
  while (club.squad.length > PLAYERS.aiSquad + 1) {
    const worst = [...club.squad].sort((a, b) => a.ovr - b.ovr || b.age - a.age)[0];
    if (!worst) break;
    dropPlayer(club, worst);
  }
  // Sobre el tope: vender caros y reemplazar por más baratos.
  while (weeklyWages(club) > WT * AI.overTolerance && changes < maxChanges) {
    const xiIds = new Set(plannedXI(club).map((x) => x.player?.id));
    const pricey = [...club.squad]
      .filter((p) => !p.loanFrom)
      .sort((a, b) => b.wage - wRef(xiIds.has(b.id) ? T : R) - (a.wage - wRef(xiIds.has(a.id) ? T : R)))[0];
    if (!pricey) break;
    const starter = xiIds.has(pricey.id);
    dropPlayer(club, pricey);
    sign(g, club, pricey.pos, (starter ? T : R) + range(g.rng, -1.5, 1), !starter);
    changes++;
  }
  // Bajo el tope: mejorar el titular más flojo (no con sanción FFP grave: gasto neto <= £0).
  const ffpBlocked = club.ffpRestrictionSeason !== null && club.ffpRestrictionSeason >= g.season;
  while (!ffpBlocked && weeklyWages(club) < WT * AI.underTolerance && changes < maxChanges) {
    const xi = plannedXI(club);
    const weakest = [...xi].sort((a, b) => a.eff - b.eff)[0];
    if (!weakest || weakest.eff >= T - 1) break;
    const p = sign(g, club, weakest.pos, T + range(g.rng, -1, 1.5), false);
    if (weeklyWages(club) > WT * AI.overTolerance) {
      revertSign(club, p);
      break;
    }
    if (club.squad.length > PLAYERS.aiSquad && weakest.player) dropPlayer(club, weakest.player);
    changes++;
  }
}

/** Renovaciones de la IA al vencer contratos (paso 2 de la transición). */
export function aiRenewOrRelease(g: Game, club: Club, p: Player): boolean {
  const T = affordableOvr(aiWageTarget(club));
  if (p.age <= 32 && p.ovr >= T - 7) {
    const [ymin, ymax] = TIERS[club.tier].contractYears;
    p.wage = Math.round(wRef(p.ovr));
    p.years = int(g.rng, ymin, ymax);
    p.underpaid = false;
    p.noRenew = false;
    return true;
  }
  return false;
}

/** Decisiones comerciales y de estadio de la IA al empezar temporada. */
export function aiPreseason(g: Game, club: Club): void {
  if (club.isUser) return;
  club.pricing = { p: ECONOMY.defaultPrice, d: ECONOMY.defaultDiscount };
  if (!club.sponsor) club.sponsor = sponsorOffers(g.rng, club, club.expectedRank)[1] ?? null;
  if (!club.naming && TIERS[club.tier].namingEnabled) club.naming = namingOffer(g.rng, club);
  aiExpansion(g, club);
  if (club.manager.confidence < 20) club.manager.confidence = 50;
}
