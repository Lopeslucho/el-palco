import { sponsorFormFactor } from './sponsorForma';
import { next, pick, range, type RngState } from './rng';
import {
  APPROVAL_BANDS,
  ATTENDANCE_LIVE,
  CALENDAR,
  CITY_CAMPAIGN,
  ECONOMY,
  FACILITIES,
  FAN_MATCH,
  INJURIES,
  MANAGER,
  PITCH,
  SEASON_TICKET_CURVE,
  SHOP_MOMENT,
  SOUL,
  TIERS,
  VENUES,
  type ApprovalBand,
  type Tier,
} from './tiers.config';
import type { Club, Contract, FacilityKind, Ledger, LedgerKey, Loan, PitchCare, VenueKind } from './types';
import { weeklyWages } from './players';
import { clamp, winStreak, winlessRun } from './util';
import { roundMoney } from './valuation';
import { academyCostShare, academyMax, managerAsk } from './lateGame';

/* ------------------------------------------------------------------ */
/* Aprobación                                                          */
/* ------------------------------------------------------------------ */
export function approvalBand(approval: number): ApprovalBand {
  for (const b of APPROVAL_BANDS) if (approval >= b.min) return b;
  return APPROVAL_BANDS[APPROVAL_BANDS.length - 1] as ApprovalBand;
}

/* ------------------------------------------------------------------ */
/* Precios y demanda                                                   */
/* ------------------------------------------------------------------ */
export const clampPrice = (p: number): number => Math.max(ECONOMY.priceMin, Math.min(ECONOMY.priceMax, p));
export const clampDiscount = (d: number): number => Math.max(ECONOMY.discountMin, Math.min(ECONOMY.discountMax, d));

/** E(p) = 1 + 0.35·(1 − p) si p ≤ 1; si no p^−2.2. */
export function elasticity(p: number): number {
  return p <= 1 ? 1 + ECONOMY.elasticityBelow * (1 - p) : Math.pow(p, ECONOMY.elasticityAbove);
}

export const repFactor = (rep: number): number => ECONOMY.repBase + ECONOMY.repSlope * rep;
export const comfortFactor = (comfort: number): number => ECONOMY.comfortBase + ECONOMY.comfortSlope * comfort;

/** Techo visible de hinchada: BaseDiv × (0.70 + 0.60·Rep) × (0.85 + 0.30·Comodidad). */
export function fanCeiling(tier: Tier, rep: number, comfort: number): number {
  return TIERS[tier].avgAttendance * repFactor(rep) * comfortFactor(comfort);
}

/** Techo de hinchada de un club hoy (el mismo que muestra `getFanCapBreakdown`): su división, reputación y comodidad. */
export const clubFanCeiling = (club: Club): number => fanCeiling(club.tier, club.reputation, club.stadium.comfort);

/**
 * Hinchas por partido: mueve la hinchada del club tras un partido de liga (victoria ×(1+paso), derrota ×(1−paso),
 * empate igual) sin salir de [piso, tope] × el techo; si ya estaba fuera de la banda (p. ej. tras un descenso) solo
 * se frena el movimiento que la alejaría más. Devuelve el cambio en hinchas (con signo). No consume `g.rng`.
 */
export function applyFanMatch(club: Club, points: 0 | 1 | 3): number {
  if (points === 1 || !(club.fanbase > 0)) return 0;
  const ceiling = clubFanCeiling(club);
  const before = club.fanbase;
  const after = points === 3 ? Math.min(before * (1 + FAN_MATCH.step), Math.max(before, ceiling * FAN_MATCH.cap)) : Math.max(before * (1 - FAN_MATCH.step), Math.min(before, ceiling * FAN_MATCH.floor));
  club.fanbase = after;
  return after - before;
}

export function stdCapacity(tier: Tier): number {
  return Math.round(TIERS[tier].avgAttendance * ECONOMY.stdCapacityFactor);
}

/** Fase 2: butacas de la tribuna temporal alquilada (0 sin ella). */
export const tempSeatsOf = (club: Club): number => club.stadium.tempSeats ?? 0;
/** Fase 2: butacas cerradas hoy por obras de ampliación en curso. */
export const closedSeatsOf = (club: Club): number => club.stadium.works.reduce((s, w) => s + (w.closed ?? 0), 0);
/**
 * Fase 2: capacidad base del estadio, sin la tribuna temporal y con las butacas cerradas por obras contadas. Es la que
 * manda en el mantenimiento y en el tamaño de las ampliaciones (cerrar butacas o alquilar tribuna no cambia el estadio).
 */
export const baseCapacity = (club: Club): number => club.stadium.capacity - tempSeatsOf(club) + closedSeatsOf(club);

/** Consumo por asistente (incluye palcos): consumoBase × (0.85 + 0.30·comodidad). */
export function consumptionPerHead(tier: Tier, comfort: number): number {
  return TIERS[tier].consumption * comfortFactor(comfort);
}

export function ticketPrice(club: Club): number {
  return TIERS[club.tier].refTicket * club.pricing.p;
}

/** Precio efectivo del abono estándar: entrada de referencia con el descuento por defecto. */
const STANDARD_SEASON_TICKET_PRICE = ECONOMY.defaultPrice * (1 - ECONOMY.defaultDiscount);
const convenienceBuyers = (pst: number): number =>
  1 / (1 + Math.exp((pst - SEASON_TICKET_CURVE.convenienceMidpoint) / SEASON_TICKET_CURVE.convenienceWidth));
const dealHunters = (pst: number): number =>
  1 / (1 + Math.exp((pst - SEASON_TICKET_CURVE.dealMidpoint) / SEASON_TICKET_CURVE.dealWidth));

/**
 * Conversión de abonos C(p_st), con p_st = p·(1−d) (precio efectivo, nunca d aislado), relativa al abono estándar
 * (C = 1 exacto): núcleo duro de elasticidad constante + abonado por conveniencia (logística). Ver `SEASON_TICKET_CURVE`.
 */
export function seasonTicketConversion(pst: number): number {
  const { coreShare, coreElasticity, dealShare } = SEASON_TICKET_CURVE;
  const core = Math.pow(pst / STANDARD_SEASON_TICKET_PRICE, -coreElasticity);
  const convenience = convenienceBuyers(pst) / convenienceBuyers(STANDARD_SEASON_TICKET_PRICE);
  const deals = dealHunters(pst) - dealHunters(STANDARD_SEASON_TICKET_PRICE);
  return 1 + coreShare * (core - 1) + (1 - coreShare) * (convenience - 1) + dealShare * deals;
}

/** Interpolación lineal por tramos de puntos [x, y] ordenados por x; fija fuera del rango (en un ancla devuelve su y exacto). */
export function interpolate(pts: ReadonlyArray<readonly [number, number]>, x: number): number {
  const first = pts[0] as readonly [number, number];
  const last = pts[pts.length - 1] as readonly [number, number];
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i] as readonly [number, number];
    const [x0, y0] = pts[i - 1] as readonly [number, number];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return last[1];
}

/** Asistencia extra por abonado de más (fidelidad) según la aprobación: interpolación de `loyaltyByApproval`. */
export function seasonTicketLoyalty(approval: number): number {
  return interpolate(SEASON_TICKET_CURVE.loyaltyByApproval, approval);
}

/* ------------------------------------------------------------------ */
/* Bloque 4: asistencia viva (curva de aprobación, racha y recta final) */
/* ------------------------------------------------------------------ */
/**
 * Multiplicador de la demanda por aprobación: curva continua (`ATTENDANCE_LIVE.approvalCurve`), sin saltos en 40 ni
 * en 75. Coincide con las bandas viejas en el centro de cada una (30 → 0,8; 45–65 → 1,0; 80 → 1,1).
 */
export const approvalAttendance = (approval: number): number => interpolate(ATTENDANCE_LIVE.approvalCurve, approval);

/** Situación en la recta final de la liga: peleando arriba, mitad de tabla sin nada en juego o zona de descenso. */
export type StretchStatus = 'pelea' | 'mitad' | 'abajo';

/** Valor de una escala [umbral, valor] para `n` (el del mayor umbral alcanzado; 0 si no llega al primero). */
function stepValue(steps: ReadonlyArray<readonly [number, number]>, n: number): number {
  let v = 0;
  for (const [min, val] of steps) if (n >= min) v = val;
  return v;
}

/** Racha de la tribuna (`ATTENDANCE_LIVE`): +8 / +12 / +15 % con 2 / 3 / 4+ victorias seguidas; −6 / −8 / −10 % con 3 / 4 / 5 sin ganar. */
export function streakDemand(club: Club): number {
  const w = winStreak(club);
  return w > 0 ? stepValue(ATTENDANCE_LIVE.winStreak, w) : stepValue(ATTENDANCE_LIVE.winless, winlessRun(club));
}

/** Recta final (`ATTENDANCE_LIVE.stretch`): +18 % peleando arriba, −12 % sin nada en juego o en descenso (null: fuera de la recta). */
export function stretchDemand(status: StretchStatus | null): number {
  const S = ATTENDANCE_LIVE.stretch;
  return status === 'pelea' ? S.fighting : status === 'mitad' ? S.mid : status === 'abajo' ? S.bottom : 0;
}

/** Furor de la tribuna (multiplicador de la demanda de liga): racha × recta final, con topes. */
export function liveDemandFactor(club: Club, stretch: StretchStatus | null = null): number {
  return clamp((1 + streakDemand(club)) * (1 + stretchDemand(stretch)), ATTENDANCE_LIVE.min, ATTENDANCE_LIVE.max);
}

/**
 * Fase 2 · Cancha llena: factor de demanda por posición en la tabla (lineal de 1,24 el 1.º a 0,76 el último, media 1).
 * Antes de `position.fromMatchday` (o sin tabla) vale 1.
 */
export function positionDemand(position: number | null, matchday: number, teams = 20): number {
  const P = ATTENDANCE_LIVE.position;
  if (position === null || matchday < P.fromMatchday || teams < 2) return 1;
  const t = (clamp(position, 1, teams) - 1) / (teams - 1);
  return P.first + (P.last - P.first) * t;
}

/** Abonados: hinchada × cuota × E(p_std) × C(p·(1−d)) × multiplicador de aprobación (p_std: abono estándar). */
export function seasonTicketHolders(club: Club): number {
  const pst = club.pricing.p * (1 - club.pricing.d);
  const rate = elasticity(STANDARD_SEASON_TICKET_PRICE) * seasonTicketConversion(pst);
  const h = club.fanbase * ECONOMY.seasonTicketShare * rate * approvalBand(club.approval).seasonTickets * (1 + (club.euphoria?.tickets ?? 0));
  return Math.round(Math.min(h, club.stadium.capacity * ECONOMY.seasonTicketCapShare));
}

/**
 * Demanda de liga: hinchada × E(p) × aprobación, más la fidelidad de los abonados. Cada abonado de más (o de menos)
 * respecto de los que habría con el descuento estándar, al mismo precio de entrada, suma (o resta) la fidelidad de la
 * aprobación actual (`seasonTicketLoyalty`) de
 * asistencia: es el hincha que con abono va a todos los partidos y sin abono iría solo a algunos. Con el descuento
 * estándar no cambia nada (la IA y las anclas quedan exactas). `live` es el furor de la tribuna (`liveDemandFactor`).
 */
export function leagueDemand(club: Club, live = 1): number {
  const { p, d } = club.pricing;
  // Bloque 4: curva continua de aprobación y furor de la tribuna (racha y recta final; 1 = sin contexto).
  const base = club.fanbase * elasticity(p) * approvalAttendance(club.approval) * live * parkingFactor(club);
  const standardHolders = (club.seasonTickets * seasonTicketConversion(p * (1 - ECONOMY.defaultDiscount))) / seasonTicketConversion(p * (1 - d));
  return Math.max(0, base + seasonTicketLoyalty(club.approval) * (club.seasonTickets - standardHolders)) + campaignDemand(club, live);
}

/**
 * Campaña «Llenar la cancha» en marcha: gente extra de entrada suelta, como fracción de la hinchada (sin pasar el techo:
 * un club recién descendido no recibe de más), con el mismo precio, aprobación, furor y accesos que el resto.
 */
export function campaignDemand(club: Club, live = 1): number {
  const k = club.campaign;
  if (!k || k.kind !== 'cancha' || k.weeksLeft <= 0) return 0;
  const fans = Math.min(club.fanbase, clubFanCeiling(club));
  return CITY_CAMPAIGN.cancha.pull * fans * elasticity(club.pricing.p) * approvalAttendance(club.approval) * live * parkingFactor(club);
}

export interface Attendance {
  attendance: number;
  holdersPresent: number;
  walkups: number;
  /**
   * Bloque 4: demanda sin el tope de capacidad (redondeada). Incluye a los abonados, que van siempre: nunca es menor
   * que los abonados presentes. Si supera la capacidad del estadio, hubo gente que se quedó afuera.
   */
  demand: number;
}

/**
 * Asistencia de liga: los abonados ocupan su lugar (van siempre); la entrada suelta es solo para el resto. `live` (furor
 * de la tribuna) mueve solo la entrada suelta; nunca pasa la capacidad ni el techo del Boicot.
 */
export function leagueAttendance(club: Club, live = 1): Attendance {
  const band = approvalBand(club.approval);
  let cap = club.stadium.capacity;
  if (band.attendanceCap !== null) cap = Math.min(cap, club.fanbase * band.attendanceCap);
  const demand = leagueDemand(club, live);
  const holdersPresent = Math.min(club.seasonTickets, cap);
  const walkups = Math.max(0, Math.min(demand - club.seasonTickets, cap - holdersPresent));
  return {
    attendance: Math.round(holdersPresent + walkups),
    holdersPresent: Math.round(holdersPresent),
    walkups: Math.round(walkups),
    demand: Math.round(Math.max(demand, holdersPresent)),
  };
}

/**
 * Fase 3: semana de clásico. Ignora la penalización de Crisis/Boicot y la demanda empuja fuerte
 * hasta la capacidad del estadio. En copa (`cup`) el abono no cubre. Bloque 4: el furor solo suma (sin castigo).
 */
export function classicAttendance(club: Club, cup = false, live = 1): Attendance {
  const cap = club.stadium.capacity;
  const demand = club.fanbase * elasticity(club.pricing.p) * Math.max(1, approvalAttendance(club.approval)) * SOUL.classic.demand * Math.max(1, live) * parkingFactor(club) + campaignDemand(club);
  const holders = cup ? 0 : Math.min(club.seasonTickets, cap);
  const walkups = Math.max(0, Math.min(demand - holders, cap - holders));
  return { attendance: Math.round(holders + walkups), holdersPresent: Math.round(holders), walkups: Math.round(walkups), demand: Math.round(Math.max(demand, holders)) };
}

/** Copa: el abono no cubre, todos pagan entrada. */
export function cupAttendance(club: Club): Attendance {
  const band = approvalBand(club.approval);
  let cap = club.stadium.capacity;
  if (band.attendanceCap !== null) cap = Math.min(cap, club.fanbase * band.attendanceCap);
  const demand = club.fanbase * elasticity(club.pricing.p) * approvalAttendance(club.approval) * parkingFactor(club) + campaignDemand(club);
  const a = Math.round(Math.min(cap, demand));
  return { attendance: a, holdersPresent: 0, walkups: a, demand: Math.round(demand) };
}

export interface GateIncome extends Attendance {
  gate: number;
  hospitality: number;
}

export function matchIncome(club: Club, att: Attendance): GateIncome {
  return {
    ...att,
    gate: att.walkups * ticketPrice(club),
    hospitality: att.attendance * consumptionPerHead(club.tier, club.stadium.comfort) * (1 + (club.consumptionBoost ?? 0)) * venueFactor(club, 'catering'),
  };
}

/* ------------------------------------------------------------------ */
/* Bloque no-taquilla                                                  */
/* ------------------------------------------------------------------ */
export const tvAnnual = (tier: Tier): number => TIERS[tier].nonGateBlock * ECONOMY.tvShare;
export const tvFixedPerMatchday = (tier: Tier): number => (tvAnnual(tier) * ECONOMY.tvFixed) / CALENDAR.matchdays;

/** Mérito por puesto: lineal de (1 + `tvMeritSpread`) el 1.º a (1 − spread) el último, media exacta 1.0 (el pozo no cambia). */
export function tvMerit(tier: Tier, position: number, teams = 20): number {
  const mid = (teams + 1) / 2;
  const f = 1 + (ECONOMY.tvMeritSpread * (mid - position)) / (mid - 1);
  return tvAnnual(tier) * ECONOMY.tvMerit * f;
}

export function sponsorBase(tier: Tier): number {
  return TIERS[tier].nonGateBlock * TIERS[tier].sponsorShare;
}

export function namingBase(tier: Tier): number {
  return TIERS[tier].namingEnabled ? TIERS[tier].nonGateBlock * ECONOMY.namingShare : 0;
}

/**
 * Camisetas: 10 % × Hinchada/Base × factorAprobación × factorReputación × ídolos × tienda. Bloque 4: `moment` (momento
 * deportivo, `SHOP_MOMENT`) multiplica solo el extra de la tienda construida; `merchBoost` es la tanda extra del dilema
 * de camisetas agotadas (vale hasta el cierre de la temporada).
 */
export function merchAnnual(club: Club, moment = 0): number {
  const t = TIERS[club.tier];
  return (
    t.nonGateBlock *
    ECONOMY.merchShare *
    (club.fanbase / t.avgAttendance) *
    approvalBand(club.approval).merch *
    repFactor(club.reputation) *
    idolMerchFactor(club) *
    shopFactor(club, moment) *
    (1 + (club.merchBoost ?? 0)) *
    (1 + (club.euphoria?.merch ?? 0)) *
    (1 - (club.merchCut ?? 0)) *
    (1 + (club.campaign?.merch ?? 0))
  );
}

/** Factor de la tienda con el momento deportivo: 1 + nivel × uplift × (1 + momento). Sin tienda, 1 (no hay extra que mover). */
export const shopFactor = (club: Club, moment = 0): number =>
  1 + venueOf(club, 'shop').level * VENUES.shop.uplift * (1 + clamp(moment, -SHOP_MOMENT.down, SHOP_MOMENT.maxUp));

/* ------------------------------------------------------------------ */
/* Bloque 2: césped, gastronomía y tienda                              */
/* ------------------------------------------------------------------ */
/** Estado del césped (0–1). Partidas viejas: el estándar. */
export const pitchOf = (club: Club): number => club.stadium.pitch ?? PITCH.start;

/** Césped después de un efecto (dilemas y su vista previa): sube hasta el tope de la resiembra sin bajar un campo que ya está más alto, o baja hasta el piso. */
export function pitchAfterEffect(club: Club, delta: number): number {
  const now = pitchOf(club);
  return delta > 0 ? Math.max(now, Math.min(PITCH.reseed.cap, now + delta)) : Math.max(PITCH.min, now + delta);
}
export const pitchCareOf = (club: Club): PitchCare => club.stadium.pitchCare ?? 'estandar';

/** Costo semanal extra (o ahorro, negativo) del cuidado del césped frente al estándar incluido en infraestructura. */
export const pitchCareWeekly = (club: Club, care: PitchCare = pitchCareOf(club)): number => TIERS[club.tier].weeklyInfraStaff * PITCH.care[care].cost;

/** Recuperación semanal del césped (y desgaste de un partido de local). Valores siempre dentro de [min, max]. */
export function pitchRecover(club: Club, weeks = 1): void {
  const care = PITCH.care[pitchCareOf(club)];
  const now = pitchOf(club);
  // Cada cuidado recupera hasta su techo; si el campo ya está arriba (resiembra, intensivo), no lo recorta.
  if (now < care.cap) club.stadium.pitch = Math.min(care.cap, now + care.recovery * weeks);
}
export function pitchWear(club: Club): void {
  club.stadium.pitch = Math.max(PITCH.min, pitchOf(club) - PITCH.wearPerHomeMatch);
}

/** Resiembra: costo exacto y estado del césped después. */
export function reseedQuote(club: Club): { cost: number; after: number; available: boolean } {
  const now = pitchOf(club);
  const after = Math.max(now, Math.min(PITCH.reseed.cap, now + PITCH.reseed.gain));
  return { cost: roundMoney(TIERS[club.tier].annualRevenue * PITCH.reseed.cost), after, available: after > now + 1e-9 };
}

/** Resiembra obligatoria al tocar el piso: `forcedReseedMult` veces el precio normal. */
export function forcedReseedCost(club: Club): number {
  return roundMoney(TIERS[club.tier].annualRevenue * PITCH.reseed.cost * PITCH.forcedReseedMult);
}

/** Factor sobre la localía: 1 desde `homeFull`, baja lineal hasta `homeMinFactor` con el césped en el piso. */
export function pitchHomeFactor(club: Club, pitch: number = pitchOf(club)): number {
  const t = (pitch - PITCH.min) / (PITCH.homeFull - PITCH.min);
  return Math.min(1, Math.max(PITCH.homeMinFactor, PITCH.homeMinFactor + (1 - PITCH.homeMinFactor) * t));
}

/** Factor de riesgo de lesión que pone el césped a quienes juegan en este estadio (1 = estado de referencia). */
export const pitchRiskFactor = (club: Club, pitch: number = pitchOf(club)): number =>
  Math.max(0.2, 1 + INJURIES.pitchK * (INJURIES.pitchRef - pitch));

/** Cambio neto del césped cada dos semanas (un partido de local) con un cuidado dado: positivo mejora. */
export const pitchTrend = (care: PitchCare): number => 2 * PITCH.care[care].recovery - PITCH.wearPerHomeMatch;

export const venueOf = (club: Club, kind: VenueKind): { level: number; opex: number } => club.stadium[kind] ?? { level: 0, opex: 0 };

/** Multiplicador del ingreso base del rubro (consumo por asistente o camisetas) por el nivel construido. */
export const venueFactor = (club: Club, kind: VenueKind): number => 1 + venueOf(club, kind).level * VENUES[kind].uplift;

/** Ingreso base anual del rubro en la división (ancla de inversión y OpEx): gastronomía o camisetas estándar. */
export function venueTierBase(tier: Tier, kind: VenueKind): number {
  const t = TIERS[tier];
  return kind === 'catering' ? t.avgAttendance * t.consumption * CALENDAR.homeGames : t.nonGateBlock * ECONOMY.merchShare;
}

/** OpEx semanal fijo de un nivel nuevo construido en esta división. */
export const venueLevelOpex = (tier: Tier, kind: VenueKind): number =>
  VENUES[kind].opexFixed + (VENUES[kind].opexShare * venueTierBase(tier, kind)) / CALENDAR.weeks;

/** Inversión de un nivel nuevo en esta división. */
export const venueLevelCost = (tier: Tier, kind: VenueKind): number => roundMoney(VENUES[kind].investShare * venueTierBase(tier, kind));

/** OpEx semanal total de gastronomía y tienda (se debita con infraestructura). */
export const venuesOpex = (club: Club): number => venueOf(club, 'catering').opex + venueOf(club, 'shop').opex;

/* ------------------------------------------------------------------ */
/* Bloque 5: instalaciones (centro de entrenamiento, área médica, museo, estacionamiento) */
/* ------------------------------------------------------------------ */
export const FACILITY_KINDS: readonly FacilityKind[] = ['training', 'medical', 'museum', 'parking'];
export const isFacilityKind = (k: string): k is FacilityKind => (FACILITY_KINDS as readonly string[]).includes(k);

/** Valor acumulado de una tabla por nivel (nivel 0 = 0; por encima del máximo se queda en el último). */
export const cum = (table: readonly number[], level: number): number => (level > 0 ? (table[Math.min(Math.floor(level), table.length) - 1] ?? 0) : 0);

/** Nivel construido y gasto semanal fijo de una instalación (ausente = nivel 0, como en partidas viejas y en la IA). */
export const facilityOf = (club: Club, kind: FacilityKind): { level: number; opex: number } => club.stadium[kind] ?? { level: 0, opex: 0 };

/** Gasto semanal fijo de todas las instalaciones construidas (se suma a infraestructura). */
export const facilitiesOpex = (club: Club): number => FACILITY_KINDS.reduce((s, k) => s + facilityOf(club, k).opex, 0);

/** Ingreso semanal fijo del museo y tour del estadio con `level` niveles: escala con la hinchada y la reputación. Nivel 0 = 0. */
export function museumWeekly(club: Club, level: number = facilityOf(club, 'museum').level): number {
  if (!(level > 0)) return 0;
  const F = FACILITIES.museum;
  const t = TIERS[club.tier];
  const ratio = Number.isFinite(club.fanbase) ? clamp(club.fanbase / t.avgAttendance, F.fanMin, F.fanMax) : 1;
  const rep = Number.isFinite(club.reputation) ? clamp(club.reputation, 0, 1) : 0;
  return (cum(F.incomeShare, level) * t.annualRevenue * ratio * repFactor(rep)) / CALENDAR.weeks;
}

/** Puntos de coaching extra que suma el centro de entrenamiento a la evolución anual de los jugadores (nivel 0 = 0). */
export const trainingCoachBonus = (club: Club, level: number = facilityOf(club, 'training').level): number => cum(FACILITIES.training.coachBonus, level);

/** Multiplicador del riesgo de lesión por el centro de entrenamiento (nivel 0 = exactamente 1). */
export const trainingInjuryFactor = (club: Club, level: number = facilityOf(club, 'training').level): number => 1 - cum(FACILITIES.training.injuryCut, level);

/** Multiplicador de la duración de las lesiones por el área médica (nivel 0 = exactamente 1). */
export const medicalDurationFactor = (club: Club, level: number = facilityOf(club, 'medical').level): number => 1 - cum(FACILITIES.medical.durationCut, level);

/**
 * Semanas de baja de una lesión con el área médica del club: `weeks × factor` con redondeo al azar (de la misma tirada
 * propia de la lesión, nunca de `g.rng`), así el efecto vale también para las lesiones cortas; nunca menos de 1.
 * Nivel 0 = las mismas semanas y no consume nada de `r`.
 */
export function medicalWeeks(club: Club, weeks: number, r: RngState, level: number = facilityOf(club, 'medical').level): number {
  if (!(level > 0)) return weeks;
  const x = weeks * medicalDurationFactor(club, level);
  const lo = Math.floor(x);
  return Math.max(1, lo + (next(r) < x - lo ? 1 : 0));
}

/** Multiplicador de la demanda de los partidos de local por el estacionamiento y los accesos (nivel 0 = exactamente 1). */
export const parkingFactor = (club: Club, level: number = facilityOf(club, 'parking').level): number => 1 + cum(FACILITIES.parking.demandBonus, level);

/** Proyección exacta de gastronomía o tienda al público y la hinchada de hoy (temporada = 19 partidos de local / 52 semanas). */
export interface VenueProjection {
  kind: VenueKind;
  level: number;
  levels: number;
  /** Inversión del próximo nivel (se paga al iniciar la obra). */
  cost: number;
  /** OpEx semanal fijo que suma el próximo nivel. */
  opexWeekly: number;
  /** Ingreso extra por temporada que suma el próximo nivel. */
  extraSeason: number;
  /** Neto por temporada del próximo nivel (extra − OpEx). */
  netSeason: number;
  /** Temporadas para recuperar la inversión; null si el neto no es positivo (da pérdida). */
  paybackSeasons: number | null;
  /** Lo ya construido: ingreso extra y OpEx por temporada frente al nivel base. */
  builtExtraSeason: number;
  builtOpexSeason: number;
  available: boolean;
}

function venueExtra(club: Club, kind: VenueKind, from: number, to: number): number {
  const at = (level: number): Club => ({ ...club, stadium: { ...club.stadium, [kind]: { level, opex: 0 } } });
  if (kind === 'shop') return merchAnnual(at(to)) - merchAnnual(at(from));
  const att = leagueAttendance(club);
  return (matchIncome(at(to), att).hospitality - matchIncome(at(from), att).hospitality) * CALENDAR.homeGames;
}

export function venueProjection(club: Club, kind: VenueKind): VenueProjection {
  const q = worksQuote(club, kind);
  const v = venueOf(club, kind);
  const extraSeason = venueExtra(club, kind, v.level, v.level + 1);
  const opexWeekly = q.opex ?? 0;
  const netSeason = extraSeason - opexWeekly * CALENDAR.weeks;
  return {
    kind,
    level: v.level,
    levels: VENUES[kind].levels,
    cost: q.cost,
    opexWeekly,
    extraSeason,
    netSeason,
    paybackSeasons: netSeason > 0 ? q.cost / netSeason : null,
    builtExtraSeason: venueExtra(club, kind, 0, v.level),
    builtOpexSeason: v.opex * CALENDAR.weeks,
    available: q.available,
  };
}

/** Fase 3: +10 % de venta de camisetas por ídolo activo, con tope de +25 %. */
export function idolMerchFactor(club: Club): number {
  const n = club.squad.filter((p) => p.isIdol).length;
  return 1 + Math.min(SOUL.idols.merchCap, n * SOUL.idols.merchPerIdol);
}

export const SPONSOR_NAMES = [
  'Halden Freight', 'Corvex Telecom', 'Brightwell Bank', 'Marlo Motors', 'Tessaline Energy', 'Quarry & Finch',
  'Northgate Ales', 'Pemberley Foods', 'Orbis Insurance', 'Vantor Logistics', 'Greystone Homes', 'Kestle Cars',
  'Redfern Bakery', 'Aldwick Builders', 'Lumora Tech', 'Copperline Rail',
] as const;

export function sponsorOffers(rng: RngState, club: Club, expectedRank: number): Contract[] {
  const base = sponsorBase(club.tier) * repFactor(club.reputation) * approvalBand(club.approval).sponsors * (1 + (club.brandPull ?? 0));
  const o = ECONOMY.sponsorOffers;
  const names = [pick(rng, SPONSOR_NAMES), pick(rng, SPONSOR_NAMES), pick(rng, SPONSOR_NAMES)];
  const target = Math.max(1, Math.min(18, Math.round(expectedRank)));
  return [
    { name: names[0] as string, kind: 'high1', annual: roundMoney(base * o.high1.mult * sponsorFormFactor(club, 'high1')), yearsLeft: o.high1.years, bonus: 0, target: null },
    { name: names[1] as string, kind: 'fixed3', annual: roundMoney(base * o.fixed3.mult * sponsorFormFactor(club, 'fixed3')), yearsLeft: o.fixed3.years, bonus: 0, target: null },
    {
      name: names[2] as string,
      kind: 'objective',
      annual: roundMoney(base * o.objective.mult * sponsorFormFactor(club, 'objective')),
      yearsLeft: o.objective.years,
      bonus: roundMoney(base * o.objective.bonus * sponsorFormFactor(club, 'objective')),
      target,
    },
  ];
}

/**
 * Más opciones (2026-12-21): las 2 ofertas de sponsor extra de la pretemporada del usuario. Salen de una sub-semilla
 * propia (`rng`), así las 3 ofertas de siempre y el `g.rng` quedan idénticos. `taken`: nombres ya usados por las otras.
 * - `step2`: 2 años, `mult` menor, pero el segundo año sube `raise` si se asciende (ver `stepRaiseEarned`).
 * - `local`: sponsor del barrio, más chico, con un bono anual si la aprobación al cierre llega a `minApproval`.
 */
export function sponsorExtraOffers(rng: RngState, club: Club, taken: readonly string[]): Contract[] {
  const base = sponsorBase(club.tier) * repFactor(club.reputation) * approvalBand(club.approval).sponsors * (1 + (club.brandPull ?? 0));
  const o = ECONOMY.sponsorOffers;
  const used = new Set<string>(taken);
  const nameFor = (): string => {
    let n: string = pick(rng, SPONSOR_NAMES);
    for (let i = 0; i < 12 && used.has(n); i++) n = pick(rng, SPONSOR_NAMES);
    used.add(n);
    return n;
  };
  const fStep = sponsorFormFactor(club, 'step2');
  const fLocal = sponsorFormFactor(club, 'local');
  return [
    { name: nameFor(), kind: 'step2', annual: roundMoney(base * o.step2.mult * fStep), yearsLeft: o.step2.years, bonus: 0, target: null },
    { name: nameFor(), kind: 'local', annual: roundMoney(base * o.local.mult * fLocal), yearsLeft: o.local.years, bonus: roundMoney(base * o.local.bonus * fLocal), target: null },
  ];
}

/** ¿El sponsor escalonado cobra el aumento al cerrar la temporada? Ascenso o, en N1, terminar entre los primeros. */
export const stepRaiseEarned = (tier: Tier, promoted: boolean, position: number): boolean =>
  promoted || (tier === 1 && position <= ECONOMY.sponsorOffers.step2.topN1);

/** ¿El sponsor local paga su bono? La hinchada está contenta (aprobación al cierre ≥ mínimo). */
export const localBonusEarned = (approval: number): boolean => approval >= ECONOMY.sponsorOffers.local.minApproval;

/**
 * Más opciones: las 2 ofertas de naming extra (sub-semilla propia). Con `base` = la oferta de siempre sin tocar
 * (`namingOffer`), mismas condiciones del club pero con su propio ruido. `taken`: nombres ya usados.
 */
export function namingExtraOffers(rng: RngState, club: Club, taken: readonly string[]): Contract[] {
  const b = namingBase(club.tier);
  if (b <= 0) return [];
  const O = ECONOMY.namingOffers;
  const used = new Set<string>(taken);
  const amount = (): number => b * repFactor(club.reputation) * approvalBand(club.approval).sponsors * range(rng, 1 - ECONOMY.offerNoise, 1 + ECONOMY.offerNoise);
  const nameFor = (): string => {
    let n: string = pick(rng, SPONSOR_NAMES);
    for (let i = 0; i < 12 && used.has(n); i++) n = pick(rng, SPONSOR_NAMES);
    used.add(n);
    return n;
  };
  const short = roundMoney(amount() * O.short.mult);
  const cash = roundMoney(amount() * O.cash.mult);
  return [
    { name: nameFor(), kind: 'naming', annual: short, yearsLeft: O.short.years, bonus: 0, target: null, relegationCut: O.short.relegationCut, approvalHit: O.short.approvalHit },
    { name: nameFor(), kind: 'naming', annual: cash, yearsLeft: O.cash.years, bonus: 0, target: null, approvalHit: O.cash.approvalHit, upfront: roundMoney(cash * O.cash.upfront) },
  ];
}

/** Cierre con descenso: el naming con cláusula recorta su monto (una sola vez). Devuelve el recorte anual o 0. */
export function applyNamingRelegationCut(c: Club): number {
  const n = c.naming;
  if (!n || !n.relegationCut) return 0;
  const cut = roundMoney(n.annual * n.relegationCut);
  n.annual -= cut;
  delete n.relegationCut;
  return cut;
}

export function namingOffer(rng: RngState, club: Club): Contract | null {
  const b = namingBase(club.tier);
  if (b <= 0) return null;
  const amt = b * repFactor(club.reputation) * approvalBand(club.approval).sponsors * range(rng, 1 - ECONOMY.offerNoise, 1 + ECONOMY.offerNoise);
  return { name: pick(rng, SPONSOR_NAMES), kind: 'naming', annual: roundMoney(amt), yearsLeft: ECONOMY.namingYears, bonus: 0, target: null };
}

/* ------------------------------------------------------------------ */
/* Costos                                                              */
/* ------------------------------------------------------------------ */
export function infraWeekly(club: Club): number {
  const t = TIERS[club.tier];
  const comfort = ECONOMY.infraComfortBase + ECONOMY.infraComfortSlope * club.stadium.comfort;
  // Sin tope: un estadio sobredimensionado paga su mantenimiento real aunque el club baje de división.
  const ratio = baseCapacity(club) / stdCapacity(club.tier);
  const cap = ECONOMY.infraFixed + (1 - ECONOMY.infraFixed) * ratio;
  return (
    t.weeklyInfraStaff * comfort * cap * (1 + club.stadium.academy * ECONOMY.infraAcademy) +
    managerWageExtra(club) +
    pitchCareWeekly(club) +
    venuesOpex(club) +
    facilitiesOpex(club)
  );
}

/** Sueldo estándar semanal del DT en una división (ya incluido en infraestructura y staff). */
export const stdManagerWage = (tier: Tier): number => TIERS[tier].weeklyInfraStaff * MANAGER.wageShareOfStaff;

/** Sueldo semanal del DT del club: el fijado en su contrato; sin contrato fijado, el estándar de la división × su factor. */
export const managerWage = (club: Club): number => club.manager.contractWage ?? stdManagerWage(club.tier) * (club.manager.wageFactor ?? 1);

/**
 * Fase 4.5: fija el sueldo del DT al estándar de la división × su factor (al firmar o al renovar). Al renovar en el
 * cierre se pasa la división de la temporada que viene (todavía no se aplicó el ascenso o descenso).
 */
export function repriceManagerWage(club: Club, tier: Tier = club.tier): void {
  club.manager.contractWage = stdManagerWage(tier) * (club.manager.wageFactor ?? 1) * managerAsk(club);
}

/** Diferencia semanal del sueldo del DT contra el estándar (positiva = gasto extra; negativa = ahorro). */
export const managerWageExtra = (club: Club): number => managerWage(club) - stdManagerWage(club.tier);

export const debtCap = (tier: Tier): number => TIERS[tier].annualRevenue * ECONOMY.debtCapRatio;

/** Tope de deuda del club: −35 % del ingreso de su división; la temporada siguiente a un descenso, −50 % (paracaídas). */
export function clubDebtCap(club: Club): number {
  return TIERS[club.tier].annualRevenue * (club.parachute ? ECONOMY.parachuteDebtRatio : ECONOMY.debtCapRatio);
}

/* ------------------------------------------------------------------ */
/* Obras                                                               */
/* ------------------------------------------------------------------ */
export interface WorksQuote {
  /** Las instalaciones nuevas (`FacilityKind`) se cotizan en `facilities.ts`. */
  kind: 'capacity' | 'comfort' | 'academy' | VenueKind;
  cost: number;
  weeks: number;
  amount: number;
  available: boolean;
  /** Gastronomía y tienda: OpEx semanal fijo que suma el nivel nuevo. */
  opex?: number;
}

export function worksQuote(club: Club, kind: WorksQuote['kind']): WorksQuote {
  const W = ECONOMY.works;
  const rev = TIERS[club.tier].annualRevenue;
  if (kind === 'capacity') {
    const seats = Math.round(Math.max(stdCapacity(club.tier) * W.capacity.minStep, baseCapacity(club) * W.capacity.step));
    const cost = roundMoney(seats * TIERS[club.tier].refTicket * ECONOMY.capacityCostGames * W.capacity.costPerSeatFactor);
    return { kind, cost, weeks: W.capacity.weeks, amount: seats, available: true };
  }
  if (kind === 'comfort') {
    return { kind, cost: roundMoney(rev * W.comfort.cost), weeks: W.comfort.weeks, amount: W.comfort.step, available: club.stadium.comfort < 1 - 1e-9 };
  }
  if (kind === 'catering' || kind === 'shop') {
    const v = venueOf(club, kind);
    const building = club.stadium.works.filter((w) => w.kind === kind).length;
    return { kind, cost: venueLevelCost(club.tier, kind), weeks: VENUES[kind].weeks, amount: 1, available: v.level + building < VENUES[kind].levels, opex: venueLevelOpex(club.tier, kind) };
  }
  return { kind, cost: roundMoney(rev * academyCostShare(club)), weeks: W.academy.weeks, amount: 1, available: club.stadium.academy < academyMax(club) };
}

/* ------------------------------------------------------------------ */
/* Libro mayor                                                         */
/* ------------------------------------------------------------------ */
export const INCOME_KEYS: readonly LedgerKey[] = [
  'tv', 'tvMerit', 'promoPrize', 'sponsor', 'merch', 'naming', 'seasonTickets', 'gate', 'hospitality', 'museum', 'cup', 'prizes', 'transfersIn', 'continental', 'managerIn', 'fanFund',
];
export const EXPENSE_KEYS: readonly LedgerKey[] = [
  'wages', 'bonuses', 'infra', 'interest', 'transfersOut', 'signing', 'severance', 'loans', 'fines', 'works', 'course', 'managerOut', 'campaign', 'agenda', 'relegationCost',
];

export function credit(club: Club, key: LedgerKey, amount: number): void {
  if (!Number.isFinite(amount) || amount === 0) return;
  club.balance += amount;
  club.ledger[key] = (club.ledger[key] ?? 0) + amount;
}

export function debit(club: Club, key: LedgerKey, amount: number): void {
  if (!Number.isFinite(amount) || amount === 0) return;
  club.balance -= amount;
  club.ledger[key] = (club.ledger[key] ?? 0) + amount;
}

/**
 * Financiación: el capital de un préstamo bancario (recibido y devuelto) mueve la caja pero no es ingreso ni egreso.
 * Queda fuera del resultado, del FFP y del neto de la temporada; los intereses van en `loans` (egreso operativo).
 */
export const FINANCING_KEYS: readonly LedgerKey[] = ['loanIn', 'loanCapital'];

export const sumKeys = (l: Ledger, keys: readonly LedgerKey[]): number => keys.reduce((s, k) => s + (l[k] ?? 0), 0);
export const ledgerIncome = (l: Ledger): number => sumKeys(l, INCOME_KEYS);
export const ledgerExpense = (l: Ledger): number => sumKeys(l, EXPENSE_KEYS);
/** Flujo neto de financiación: capital recibido menos capital devuelto. */
export const ledgerFinancing = (l: Ledger): number => (l.loanIn ?? 0) - (l.loanCapital ?? 0);
/** Movimiento de caja del libro: resultado más financiación (igual a la variación de la caja). */
export const ledgerCash = (l: Ledger): number => ledgerIncome(l) - ledgerExpense(l) + ledgerFinancing(l);

/* ------------------------------------------------------------------ */
/* Préstamos bancarios                                                 */
/* ------------------------------------------------------------------ */
/** Cuota fija semanal de un préstamo: capital más interés simple anual por el plazo, en `ECONOMY.loanWeeks` cuotas. */
export function loanWeeklyPayment(principal: number): number {
  return (principal * (1 + ECONOMY.loanAnnualRate * (ECONOMY.loanWeeks / CALENDAR.weeks))) / ECONOMY.loanWeeks;
}

/** Parte de capital de cualquier cuota (la misma en todos los préstamos: cuota fija con interés simple). */
export function loanCapitalShare(): number {
  return 1 / (1 + ECONOMY.loanAnnualRate * (ECONOMY.loanWeeks / CALENDAR.weeks));
}

/** Capital que amortiza cada cuota (partes iguales sobre el plazo del préstamo). Vale también para partidas viejas. */
export function loanWeeklyCapital(l: Loan): number {
  const weeks = l.weeks !== undefined && l.weeks > 0 ? l.weeks : ECONOMY.loanWeeks;
  return Math.min(l.weekly, l.principal / weeks);
}

/** Interés de cada cuota: lo que no es capital. */
export function loanWeeklyInterest(l: Loan): number {
  return l.weekly - loanWeeklyCapital(l);
}

export interface LoanWeekly {
  /** Cuota total (lo que sale de la caja). */
  total: number;
  /** Intereses (egreso operativo: resultado y FFP). */
  interest: number;
  /** Devolución de capital (financiación: fuera del resultado y del FFP). */
  capital: number;
}

/** Cuota semanal de todos los préstamos vigentes, separada en intereses y capital. */
export function loansWeekly(club: Club): LoanWeekly {
  let total = 0;
  let capital = 0;
  for (const l of club.loans) {
    total += l.weekly;
    capital += loanWeeklyCapital(l);
  }
  return { total, interest: total - capital, capital };
}

/** Intereses de préstamos de las próximas `weeks` semanas (las cuotas que quedan dentro de ese plazo). */
export function loanInterestAhead(club: Club, weeks: number = CALENDAR.weeks): number {
  return club.loans.reduce((s, l) => s + loanWeeklyInterest(l) * Math.min(weeks, l.weeksLeft), 0);
}

/* ------------------------------------------------------------------ */
/* Flujos                                                              */
/* ------------------------------------------------------------------ */
export function collectSeasonTickets(club: Club): number {
  club.seasonTickets = seasonTicketHolders(club);
  const amount = club.seasonTickets * ticketPrice(club) * (1 - club.pricing.d) * CALENDAR.homeGames;
  credit(club, 'seasonTickets', amount);
  return amount;
}

export function weeklyCommercial(club: Club): number {
  return ((club.sponsor?.annual ?? 0) + (club.naming?.annual ?? 0)) / CALENDAR.weeks + merchAnnual(club) / CALENDAR.weeks + museumWeekly(club);
}

/** Ahorro semanal de la rebaja de sueldos en curso: porcentaje sobre el sueldo de los que aceptaron y siguen en el plantel (0 sin rebaja). */
export function wageCutWeekly(club: Club): number {
  const cut = club.wageCut;
  if (!cut) return 0;
  const ids = new Set(cut.ids);
  return club.squad.reduce((s, p) => (ids.has(p.id) && !p.loanFrom ? s + p.wage * cut.pct : s), 0);
}

/**
 * Cuotas de los préstamos de `weeks` semanas (el receso paga las 8 en bloque). La caja paga la cuota completa, igual que
 * siempre; el libro la separa en intereses (`loans`, egreso operativo) y devolución de capital (`loanCapital`,
 * financiación fuera del resultado y del FFP).
 */
function payLoans(club: Club, weeks: number): void {
  let loanPay = 0;
  let capital = 0;
  for (const l of club.loans) {
    const n = Math.min(weeks, l.weeksLeft);
    loanPay += l.weekly * n;
    capital += loanWeeklyCapital(l) * n;
    l.weeksLeft -= n;
  }
  club.loans = club.loans.filter((l) => l.weeksLeft > 0);
  if (!(loanPay > 0)) return;
  // Un solo movimiento de caja por la cuota completa (mismo redondeo que antes de separar los rubros).
  club.balance -= loanPay;
  club.ledger.loans = (club.ledger.loans ?? 0) + (loanPay - capital);
  club.ledger.loanCapital = (club.ledger.loanCapital ?? 0) + capital;
}

/**
 * Ingresos y costos recurrentes de una semana (sin taquilla). `shopMoment`: momento deportivo para la tienda.
 * Con `weeks > 1` (receso) avanza semana a semana: el interés de descubierto se cobra sobre el saldo de cada semana,
 * no 8 veces sobre el saldo final (que ya incluye todos los gastos del receso).
 */
export function weeklyRecurring(club: Club, week: number, weeks = 1, shopMoment = 0): void {
  if (weeks > 1) {
    for (let i = 0; i < weeks; i++) weeklyRecurring(club, week, 1, shopMoment);
    return;
  }
  if (week >= CALENDAR.leagueStart && week <= CALENDAR.leagueEnd) credit(club, 'tv', tvFixedPerMatchday(club.tier));
  credit(club, 'sponsor', (club.sponsor?.annual ?? 0) / CALENDAR.weeks);
  credit(club, 'naming', (club.naming?.annual ?? 0) / CALENDAR.weeks);
  credit(club, 'merch', merchAnnual(club, shopMoment) / CALENDAR.weeks);
  credit(club, 'museum', museumWeekly(club));
  // Rebaja temporal de sueldos (rescate): el ahorro corre solo las semanas que quedan; el sueldo de cada jugador no cambia.
  const cutWeeks = club.wageCut ? Math.min(1, club.wageCut.weeksLeft) : 0;
  debit(club, 'wages', weeklyWages(club) - wageCutWeekly(club) * cutWeeks);
  if (club.wageCut) {
    club.wageCut.weeksLeft -= cutWeeks;
    if (club.wageCut.weeksLeft <= 0) delete club.wageCut;
  }
  debit(club, 'infra', infraWeekly(club));
  payLoans(club, 1);
  if (club.balance < 0) debit(club, 'interest', -club.balance * ECONOMY.weeklyInterest);
}

/* ------------------------------------------------------------------ */
/* Proyecciones y anclas                                               */
/* ------------------------------------------------------------------ */
export interface AnnualBreakdown {
  tv: number;
  sponsor: number;
  merch: number;
  naming: number;
  seasonTickets: number;
  gate: number;
  hospitality: number;
  total: number;
}

/** Ingreso anual esperado de un club con su estado actual (mérito TV medio). */
export function projectAnnual(club: Club, sponsorAnnual?: number, namingAnnual?: number): AnnualBreakdown {
  const holders = seasonTicketHolders(club);
  // La campaña «Llenar la cancha» dura 8 semanas: no se proyecta a todo el año.
  const probe: Club = { ...club, seasonTickets: holders, campaign: undefined };
  const inc = matchIncome(probe, leagueAttendance(probe));
  const tv = tvAnnual(club.tier);
  const sponsor = sponsorAnnual ?? club.sponsor?.annual ?? sponsorBase(club.tier);
  const naming = namingAnnual ?? club.naming?.annual ?? 0;
  const merch = merchAnnual(club);
  const seasonTickets = holders * ticketPrice(club) * (1 - club.pricing.d) * CALENDAR.homeGames;
  const gate = inc.gate * CALENDAR.homeGames;
  const hospitality = inc.hospitality * CALENDAR.homeGames;
  return {
    tv,
    sponsor,
    merch,
    naming,
    seasonTickets,
    gate,
    hospitality,
    total: tv + sponsor + merch + naming + seasonTickets + gate + hospitality,
  };
}

/** Rescisión: se paga esta fracción de lo que resta de contrato (mínimo un año). */
/**
 * Semanas de sueldo que restan del contrato en la semana `week` (1–52).
 * `years` cuenta la temporada en curso: con 1 año, el contrato vence al cierre de esta temporada.
 */
export function contractWeeksLeft(p: { years: number }, week: number): number {
  return Math.max(0, (p.years - 1) * CALENDAR.weeks + (CALENDAR.weeks - week + 1));
}

/** Rescisión: 60 % del sueldo restante, con un mínimo simbólico de 4 semanas y nunca más del 100 % de lo que resta. */
export function severanceCost(p: { wage: number; years: number }, week: number): number {
  const left = contractWeeksLeft(p, week);
  return Math.min(p.wage * left, p.wage * ECONOMY.severanceShare * Math.max(ECONOMY.severanceMinWeeks, left));
}

export function annualCosts(club: Club): number {
  return (weeklyWages(club) + infraWeekly(club)) * CALENDAR.weeks;
}
