import { aiExpansion } from './expansion';
import { int, range } from './rng';
import { AI, AI_BUILD, LATE_GAME, AI_EXPECTED_WIN_RATE, AI_SQUAD, CALENDAR, ECONOMY, PLAYERS, SQUAD, TIERS, tierMid } from './tiers.config';
import type { AiProfile, Club, FacilityKind, Game, Player, Pos, VenueKind, WorkKind } from './types';
import { credit, debit, facilitiesOpex, infraWeekly, projectAnnual, severanceCost, sponsorOffers, namingOffer, venueOf, venueProjection, venuesOpex, worksQuote, facilityOf } from './economy';
import { facilityQuoteFor, startFacilityFor } from './facilities';
import { settleResaleOnSale } from './reventa';
import { plannedXI, makePlayer, POSITIONS, randomAge, weeklyWages } from './players';
import { playerValue, reserveOvr, wRef } from './valuation';
import { lateRaise, rivalWageFactor } from './lateGame';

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
  // Contrapeso del juego tardío: contra el campeón vigente de su división, el rival con caja sube su tope (`lateGame.ts`).
  return Math.max(sustainableWage(club, prof.wageShare, AI.aiSurplusSpend, prof.debtRepay) * rivalWageFactor(club), TIERS[club.tier].weeklyWageBill * AI.minWageBill);
}

/** Los dueños de la IA retiran el excedente por encima del tope de reservas. */
export function aiDividend(club: Club): void {
  if (club.isUser) return;
  const cap = TIERS[club.tier].annualRevenue * AI.reserveCap;
  if (club.balance > cap) club.balance = cap;
}

/**
 * La IA construye con las mismas reglas y costos que el usuario (gastronomía, tienda y las 4 instalaciones), pero solo con
 * excedente: la caja por encima del tope de reservas que hoy retira como dividendo. Una vez por temporada, al cierre y antes
 * del dividendo (sin azar). Primero lo que se recupera en su división (menor recupero primero, dentro del máximo que acepta su
 * perfil, con tope de mantenimiento semanal); con lo que sobra, un poco de entrenamiento y área médica según el perfil.
 */
export function aiBuild(g: Game, club: Club): string[] {
  const built: string[] = [];
  if (club.isUser) return built;
  const prof = aiProfileOf(club);
  const A = TIERS[club.tier].annualRevenue;
  const excess = club.balance - A * AI.reserveCap;
  if (excess <= 0) return built;
  let money = excess * AI_BUILD.share[prof];
  let sportMoney = Math.min(money, excess * AI_BUILD.sportingShare[prof]);
  const busy = (kind: WorkKind): boolean => club.stadium.works.some((w) => w.kind === kind);
  const pendingOpex = (): number => club.stadium.works.reduce((s, w) => s + (w.opex ?? 0), 0);
  const opexRoom = (): number => (AI_BUILD.opexCap[prof] * A) / CALENDAR.weeks - venuesOpex(club) - facilitiesOpex(club) - pendingOpex();
  interface Cand { kind: WorkKind; cost: number; opex: number; payback: number; sporting: boolean; start: () => boolean }
  const earners = (): Cand[] => {
    const out: Cand[] = [];
    for (const kind of ['catering', 'shop'] as VenueKind[]) {
      if (busy(kind)) continue;
      const q = venueProjection(club, kind);
      if (!q.available || q.paybackSeasons === null) continue;
      out.push({
        kind, cost: q.cost, opex: q.opexWeekly, payback: q.paybackSeasons, sporting: false,
        start: () => {
          const w = worksQuote(club, kind);
          debit(club, 'works', w.cost);
          club.stadium.works.push({ kind, weeksLeft: w.weeks, cost: w.cost, amount: w.amount, ...(w.opex !== undefined ? { opex: w.opex } : {}) });
          return true;
        },
      });
    }
    for (const kind of ['museum', 'parking'] as FacilityKind[]) {
      const q = facilityQuoteFor(g, club, kind);
      if (!q.available || q.paybackSeasons === null) continue;
      out.push({ kind, cost: q.cost, opex: q.opexWeekly, payback: q.paybackSeasons, sporting: false, start: () => startFacilityFor(g, club, kind).ok });
    }
    return out;
  };
  const sportings = (): Cand[] => {
    const out: Cand[] = [];
    for (const kind of ['training', 'medical'] as FacilityKind[]) {
      const q = facilityQuoteFor(g, club, kind);
      if (!q.available || q.level >= AI_BUILD.sportingMaxLevel[prof] || club.tier > AI_BUILD.sportingFromTier) continue;
      out.push({ kind, cost: q.cost, opex: q.opexWeekly, payback: q.level, sporting: true, start: () => startFacilityFor(g, club, kind).ok });
    }
    return out;
  };
  const level = (kind: WorkKind): number => (kind === 'catering' || kind === 'shop' ? venueOf(club, kind).level : facilityOf(club, kind as FacilityKind).level);
  const maxBuilds = AI_BUILD.maxBuilds[prof];
  const earnerLevels = (): number => (['catering', 'shop', 'museum', 'parking'] as const).reduce((n, k) => n + level(k) + (busy(k) ? 1 : 0), 0);
  while (built.length < maxBuilds) {
    const room = opexRoom();
    const pick = earners()
      .filter((c) => c.cost <= money && c.opex <= room && c.payback <= AI_BUILD.maxPayback[prof] && level(c.kind) < AI_BUILD.maxLevel[prof] && earnerLevels() < AI_BUILD.maxEarnerLevels[prof])
      .sort((a, b) => a.payback - b.payback)[0];
    if (!pick) break;
    if (!pick.start()) break;
    money -= pick.cost;
    sportMoney = Math.min(sportMoney, money);
    built.push(pick.kind);
  }
  while (built.length < maxBuilds) {
    const room = opexRoom();
    // Lo que menos nivel tiene primero (entrenamiento antes que área médica en el empate).
    const pick = sportings()
      .filter((c) => c.cost <= sportMoney && c.opex <= room)
      .sort((a, b) => a.payback - b.payback)[0];
    if (!pick) break;
    if (!pick.start()) break;
    money -= pick.cost;
    sportMoney -= pick.cost;
    built.push(pick.kind);
  }
  return built;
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

function dropPlayer(g: Game, club: Club, p: Player): void {
  const i = club.squad.indexOf(p);
  if (i < 0) return;
  club.squad.splice(i, 1);
  // Un recién descendido todavía vende en el mercado de su división anterior, y sus sobredimensionados tienen compradores.
  const market = club.parachute ?? club.tier;
  const share = club.parachute && p.ovr > TIERS[club.tier].ovrMax ? AI.relegatedSellShare : AI.sellShare;
  if (TIERS[club.tier].paidTransfers || TIERS[market].paidTransfers) {
    credit(club, 'transfersIn', playerValue(p, market) * share);
    if (p.resale) settleResaleOnSale(g, p, playerValue(p, market) * share); // «Vender con % de reventa»
  } else if (p.years > 0) debit(club, 'severance', severanceCost(p, AI_MARKET_WEEK));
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
    dropPlayer(g, club, p);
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

/**
 * Jugadores que la IA no convoca: los que quedan fuera del XI y de los mejores suplentes sanos hasta `SQUAD.matchday`
 * (la misma convocatoria con la que la moral de desuso cuenta a los que no juegan).
 */
function outsidersOf(club: Club): Player[] {
  const xiIds = new Set(plannedXI(club).map((x) => x.player?.id));
  const called = new Set<number>([...xiIds].filter((id): id is number => id !== undefined));
  for (const p of [...club.squad].filter((x) => !xiIds.has(x.id) && !x.loanFrom && x.injury <= 0).sort((a, b) => b.ovr - a.ovr || a.id - b.id)) {
    if (called.size >= SQUAD.matchday) break;
    called.add(p.id);
  }
  return club.squad.filter((p) => !p.loanFrom && !called.has(p.id));
}

/**
 * Plantel sin tamaño fijo: la IA conserva fuera de la convocatoria solo lo que sus sueldos permiten (parte de la masa
 * salarial objetivo según el perfil del dueño) y lo que necesita para cubrir cada puesto; el resto se libera o se vende.
 * El que pidió irse por falta de minutos sale primero. Los más baratos y mejores (o con proyección) se quedan.
 */
function trimSquad(g: Game, club: Club, WT: number): void {
  // Sin presión salarial (por debajo del piso de su tope) no hay motivo para soltar a nadie: solo sale el que pidió irse.
  const pressure = weeklyWages(club) >= WT * AI.underTolerance;
  let budget = pressure ? WT * AI_SQUAD.outsiderShare[aiProfileOf(club)] : Number.POSITIVE_INFINITY;
  const out = outsidersOf(club).sort((a, b) => Number(a.wantsOut) - Number(b.wantsOut) || b.ovr + (b.age <= SQUAD.idle.youthMaxAge ? 3 : 0) - (a.ovr + (a.age <= SQUAD.idle.youthMaxAge ? 3 : 0)));
  const keep = new Set<number>();
  for (const p of out) {
    if (p.wantsOut || p.wage > budget) continue;
    budget -= p.wage;
    keep.add(p.id);
  }
  for (const p of out) {
    if (keep.has(p.id)) continue;
    if (club.squad.filter((x) => x.pos === p.pos && !x.loanFrom).length <= MIN_BY_POS[p.pos]) continue; // el puesto quedaría sin cobertura
    dropPlayer(g, club, p);
  }
}

/** Homeostasis de la IA: ajusta el plantel a su tope salarial y a su necesidad (sin tamaño fijo; freno técnico `PLAYERS.maxSquad`). */
export function aiManageSquad(g: Game, club: Club, maxChanges: number = AI.maxChanges): void {
  if (club.isUser) return;
  // Igual que el usuario: un titular que cobra menos del 70 % de W_ref exige mejora (la IA la concede).
  const xiIds = new Set(plannedXI(club).map((x) => x.player?.id));
  for (const p of club.squad) {
    if (!p.loanFrom && xiIds.has(p.id) && p.wage < wRef(p.ovr) * PLAYERS.morale.underpaidRatio) p.wage = Math.round(wRef(p.ovr));
  }
  // Contrapeso del juego tardío: el rival que reacciona al campeón también es más agresivo en el mercado (más cambios por temporada).
  if (club.rivalBoost) maxChanges += LATE_GAME.react.extraChanges;
  const WT = aiWageTarget(club);
  const T = affordableOvr(WT);
  const R = reserveOvr(T);
  ensureMinimumSquad(g, club, R);
  sellOversized(g, club, WT, T);
  let changes = 0;
  // Muy por encima del tope (típico tras descender): ajuste sin límite de cambios.
  if (weeklyWages(club) > WT * AI.overspendLimit) maxChanges = PLAYERS.maxSquad;
  // Lo que sobra por plata y por necesidad se libera antes de tocar a los titulares.
  trimSquad(g, club, WT);
  // Sobre el tope: vender caros y reemplazar por más baratos.
  while (weeklyWages(club) > WT * AI.overTolerance && changes < maxChanges) {
    const xiIds = new Set(plannedXI(club).map((x) => x.player?.id));
    const pricey = [...club.squad]
      .filter((p) => !p.loanFrom)
      .sort((a, b) => b.wage - wRef(xiIds.has(b.id) ? T : R) - (a.wage - wRef(xiIds.has(a.id) ? T : R)))[0];
    if (!pricey) break;
    const starter = xiIds.has(pricey.id);
    dropPlayer(g, club, pricey);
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
    changes++;
  }
  // El titular desplazado queda de suplente: si ya no cabe en lo que permiten los sueldos, se libera.
  trimSquad(g, club, WT);
  // Freno técnico: nunca se ve en un juego normal.
  while (club.squad.length > PLAYERS.maxSquad) {
    const count = (pos: Pos): number => club.squad.filter((x) => x.pos === pos && !x.loanFrom).length;
    const worst = [...club.squad].filter((p) => !p.loanFrom && count(p.pos) > MIN_BY_POS[p.pos]).sort((a, b) => a.ovr - b.ovr || b.age - a.age)[0];
    if (!worst) break;
    dropPlayer(g, club, worst);
  }
}

/** Renovaciones de la IA al vencer contratos (paso 2 de la transición). */
export function aiRenewOrRelease(g: Game, club: Club, p: Player): boolean {
  const T = affordableOvr(aiWageTarget(club));
  if (p.age <= 32 && p.ovr >= T - 7) {
    const [ymin, ymax] = TIERS[club.tier].contractYears;
    p.wage = Math.round(wRef(p.ovr) * lateRaise(club));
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
