/**
 * Bloque 5 · instalaciones del club (usuario e IA): centro de entrenamiento, área médica, museo y tour del estadio,
 * y estacionamiento y accesos. Cada nivel es una obra (`Work`) con inversión, semanas y un gasto semanal fijo que se
 * fija al construir (se suma a infraestructura). Las constantes viven en `FACILITIES` (`tiers.config.ts`); los efectos
 * se calculan donde ya se calculaba cada cosa (`economy.ts`: demanda, ingreso semanal e infraestructura; `match.ts`:
 * lesiones; `players.ts`: evolución). Nada consume `g.rng`.
 * La IA construye con las mismas cotizaciones y costos (`aiBuild` en `ai.ts`, vía `startFacilityFor`).
 * `getFacilityQuotes` es el selector que lee la UI (números exactos antes de confirmar); `upgradeFacility` inicia la obra.
 */
import { CALENDAR, DEVELOPMENT, ECONOMY, FACILITIES, INJURIES, TIERS, type Tier } from './tiers.config';
import type { Club, FacilityKind, Game } from './types';
import {
  FACILITY_KINDS,
  clubDebtCap,
  debit,
  facilityOf,
  isFacilityKind,
  leagueAttendance,
  matchIncome,
  medicalDurationFactor,
  museumWeekly,
  parkingFactor,
  seasonTicketHolders,
  trainingCoachBonus,
  trainingInjuryFactor,
} from './economy';
import { developmentCoach } from './managerMarket';
import { loadRetention } from './load';
import { roundMoney } from './valuation';
import { fmtDecimal, userClub } from './util';

export const FACILITY_NAMES: Record<FacilityKind, string> = {
  training: 'Centro de entrenamiento',
  medical: 'Área médica',
  museum: 'Museo y tour del estadio',
  parking: 'Estacionamiento y accesos',
};

/** Nombres cortos (fichas y estado del estadio). */
export const FACILITY_SHORT: Record<FacilityKind, string> = { training: 'Entrenamiento', medical: 'Área médica', museum: 'Museo', parking: 'Accesos' };

const levelsOf = (kind: FacilityKind): number => FACILITIES[kind].levels;

/** Inversión del nivel `level + 1` en la división `tier` (fracción del ingreso anual de la división). */
export function facilityLevelCost(tier: Tier, kind: FacilityKind, level: number): number {
  const F = FACILITIES[kind];
  const share = F.invest[Math.min(Math.max(0, level), F.invest.length - 1)] ?? 0;
  return roundMoney(share * TIERS[tier].annualRevenue);
}

/** Semanas de obra del nivel `level + 1`. */
export const facilityLevelWeeks = (kind: FacilityKind, level: number): number => FACILITIES[kind].weeks[Math.min(Math.max(0, level), FACILITIES[kind].weeks.length - 1)] ?? 0;

/** Gasto semanal fijo que suma el nivel `level + 1` construido en esta división (crece con el nivel desde el N6; no cambia aunque el club baje o suba). */
export const facilityLevelOpex = (tier: Tier, kind: FacilityKind, level = 0): number => {
  const G = FACILITIES[kind].opexGrowth;
  const mult = G[Math.min(Math.max(0, Math.floor(level)), G.length - 1)] ?? 1;
  return (FACILITIES[kind].opexFixed + FACILITIES[kind].opexShare * TIERS[tier].weeklyInfraStaff) * mult;
};

/** Coaching con el que evolucionan los jugadores del club: el del DT más el del centro de entrenamiento (tope `coachCap`). */
export const developmentCoachOf = (club: Club): number => Math.min(FACILITIES.training.coachCap, developmentCoach(club.manager) + trainingCoachBonus(club));

/** Semanas de baja esperadas por lesión con un factor de duración (el redondeo al azar conserva la media; mínimo 1). */
export function expectedInjuryWeeks(factor: number): number {
  const total = INJURIES.weeks.reduce((s, [, w]) => s + w, 0);
  return INJURIES.weeks.reduce((s, [weeks, w]) => s + (w / total) * Math.max(1, weeks * factor), 0);
}

/** Texto plano del efecto de tener `level` niveles (exacto para el DT y el club de hoy). El ingreso del museo va aparte (`extraWeekly`). */
export function facilityEffectText(club: Club, kind: FacilityKind, level: number): string {
  if (level <= 0) return 'Sin construir';
  if (kind === 'training') {
    const base = developmentCoach(club.manager);
    const f = (c: number): number => DEVELOPMENT.coachBase + Math.min(c, FACILITIES.training.coachCap) / DEVELOPMENT.coachDiv;
    const growth = (f(base + trainingCoachBonus(club, level)) / f(base) - 1) * 100;
    // Recuperación: cuánto más cansancio se descarga por semana que sin la instalación (misma cuenta que el motor).
    const kept = (l: number): number => loadRetention({ ...club, stadium: { ...club.stadium, training: { level: l, opex: 0 } } });
    const rest = ((1 - kept(level)) / (1 - kept(0)) - 1) * 100;
    return `evolución +${fmtDecimal(growth, 1)} % · lesiones −${fmtDecimal((1 - trainingInjuryFactor(club, level)) * 100, 0)} % · recupera +${fmtDecimal(rest, 0)} %`;
  }
  if (kind === 'medical') {
    const cut = (1 - medicalDurationFactor(club, level)) * 100;
    return `lesiones ${fmtDecimal(cut, 0)} % más cortas · ${fmtDecimal(expectedInjuryWeeks(1), 1)} → ${fmtDecimal(expectedInjuryWeeks(medicalDurationFactor(club, level)), 1)} sem. de media`;
  }
  if (kind === 'museum') return 'ingreso fijo fuera de los partidos';
  return `+${fmtDecimal((parkingFactor(club, level) - 1) * 100, 0)} % de demanda de local`;
}

export interface FacilityQuote {
  kind: FacilityKind;
  name: string;
  level: number;
  levels: number;
  /** Semanas que faltan de la obra en curso de esta instalación (null = sin obra). */
  building: number | null;
  /** Inversión del próximo nivel (se paga al iniciar la obra). */
  cost: number;
  weeks: number;
  /** Gasto semanal fijo que suma el próximo nivel. */
  opexWeekly: number;
  /** Gasto semanal fijo de lo ya construido. */
  builtOpexWeekly: number;
  /** Efecto de lo construido hoy y del próximo nivel (texto plano). */
  effectNow: string;
  effectNext: string;
  /** Ingreso semanal fijo extra del próximo nivel (museo; 0 en el resto) y total del nivel actual. */
  extraWeekly: number;
  builtWeekly: number;
  /** Ingreso extra por temporada del próximo nivel (museo: fijo; accesos: taquilla y consumo con el público de hoy; deportivas: 0). */
  extraSeason: number;
  /** Neto por temporada del próximo nivel (ingreso extra − gasto fijo). */
  netSeason: number;
  /** Temporadas para recuperar la inversión; null si no se recupera en caja (las deportivas, o si el neto no es positivo). */
  paybackSeasons: number | null;
  /** Deportiva: su beneficio no se mide en caja (entrenamiento y área médica). */
  sporting: boolean;
  available: boolean;
  reason?: string;
}

/** Ingreso extra por temporada del estacionamiento entre dos niveles, con el público y los precios de hoy (taquilla y consumo × partidos de local). */
function parkingExtra(g: Game, club: Club, from: number, to: number): number {
  const probe = (level: number): Club => ({
    ...club,
    seasonTickets: g.preseason?.pricingDone === false ? seasonTicketHolders(club) : club.seasonTickets,
    stadium: { ...club.stadium, parking: { level, opex: 0 } },
  });
  const at = (level: number): number => {
    const c = probe(level);
    const inc = matchIncome(c, leagueAttendance(c));
    return inc.gate + inc.hospitality;
  };
  return (at(to) - at(from)) * CALENDAR.homeGames;
}

/** Cotización exacta del próximo nivel de una instalación del club del usuario. */
export function facilityQuoteFor(g: Game, club: Club, kind: FacilityKind): FacilityQuote {
  const v = facilityOf(club, kind);
  const levels = levelsOf(kind);
  const busy = club.stadium.works.find((w) => w.kind === kind);
  const cost = facilityLevelCost(club.tier, kind, v.level);
  const weeks = facilityLevelWeeks(kind, v.level);
  const opexWeekly = facilityLevelOpex(club.tier, kind, v.level);
  const sporting = kind === 'training' || kind === 'medical';
  const next = Math.min(levels, v.level + 1);
  const extraWeekly = kind === 'museum' ? museumWeekly(club, next) - museumWeekly(club, v.level) : 0;
  const extraSeason = kind === 'museum' ? extraWeekly * CALENDAR.weeks : kind === 'parking' ? parkingExtra(g, club, v.level, next) : 0;
  const netSeason = extraSeason - opexWeekly * CALENDAR.weeks;
  const payback = !sporting && netSeason > 0 ? cost / netSeason : null;
  let reason: string | undefined;
  if (v.level >= levels) reason = 'Está al máximo.';
  else if (busy) reason = 'Hay una obra en curso.';
  else if (club.balance - cost < -clubDebtCap(club) * ECONOMY.spendFloorShare) reason = 'No alcanza la caja para esta obra.';
  return {
    kind,
    name: FACILITY_NAMES[kind],
    level: v.level,
    levels,
    building: busy ? busy.weeksLeft : null,
    cost,
    weeks,
    opexWeekly,
    builtOpexWeekly: v.opex,
    effectNow: facilityEffectText(club, kind, v.level),
    effectNext: facilityEffectText(club, kind, next),
    extraWeekly,
    builtWeekly: kind === 'museum' ? museumWeekly(club, v.level) : 0,
    extraSeason,
    netSeason,
    paybackSeasons: payback !== null && payback <= FACILITIES.maxPaybackSeasons ? Math.round(payback * 10) / 10 : null,
    sporting,
    available: reason === undefined,
    ...(reason ? { reason } : {}),
  };
}

/** Las 4 instalaciones del club del usuario con su próximo nivel cotizado (puro: no muta `g` ni usa `g.rng`). */
export function getFacilityQuotes(g: Game): FacilityQuote[] {
  const u = userClub(g);
  return FACILITY_KINDS.map((k) => facilityQuoteFor(g, u, k));
}

/** Inicia la obra del próximo nivel de una instalación en un club cualquiera (usuario o IA, mismas cotizaciones y costos). */
export function startFacilityFor(g: Game, club: Club, kind: FacilityKind): { ok: boolean; message: string; quote: FacilityQuote } {
  const q = facilityQuoteFor(g, club, kind);
  if (!q.available) return { ok: false, message: q.reason ?? 'No se puede mejorar ahora.', quote: q };
  debit(club, 'works', q.cost);
  club.stadium.works.push({ kind, weeksLeft: q.weeks, cost: q.cost, amount: 1, opex: q.opexWeekly });
  return { ok: true, message: `Obra iniciada: ${FACILITY_NAMES[kind]}, nivel ${q.level + 1}/${q.levels} (${q.weeks} semanas).`, quote: q };
}

/** Inicia la obra del próximo nivel de una instalación: paga ahora y suma su gasto semanal fijo al terminar. */
export function upgradeFacility(g: Game, kind: FacilityKind): { ok: boolean; message: string } {
  if (!isFacilityKind(kind)) return { ok: false, message: 'Instalación desconocida.' };
  const { ok, message } = startFacilityFor(g, userClub(g), kind);
  return { ok, message };
}
