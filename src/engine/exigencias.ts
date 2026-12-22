/**
 * Exigencias tras el ascenso (usuario, 2026-12-20; ritmo de carrera ~14 temporadas sin achicar los premios).
 * 1. La hinchada espera más: la primera temporada en la división nueva el puesto esperado sube por encima del que dice la
 *    masa salarial (`applyNewcomerExpectation`); aprobación, confianza del DT y reputación se miden contra él.
 * 2. Los jugadores piden aumentos: los titulares que cobran poco frente al titular medio de la división nueva pierden
 *    moral semana a semana (`newcomerMoraleDrag`) y piden más al renovar (`newcomerRaise`). El porqué sale con los
 *    números exactos en `newcomerDemandText`.
 * Todo con constantes de `EXIGENCIAS`; sin azar (nunca toca `g.rng`). Igual para la IA y el usuario.
 */
import { plannedXI, usualXI } from './players';
import { EXIGENCIAS, LATE_GAME, PLAYERS, TIERS, tierMid, type Tier } from './tiers.config';
import type { Club, Game, Player } from './types';
import { clamp, fmtDecimal, fmtExactWeekly } from './util';
import { heatOf, lateRaise } from './lateGame';
import { wRef } from './valuation';

const E = EXIGENCIAS;

/** Sueldo semanal del titular medio de una división (la referencia de un jugador de OVR medio de esa división). */
export const divisionStarterWage = (tier: Tier): number => wRef(tierMid(tier));

/** Anota el ascenso: división nueva y primera temporada que se juega en ella. */
export function noteRisen(c: Club, season: number, tier: Tier): void {
  c.risen = { tier, season };
}

/** Un descenso borra la marca (no hay exigencias de la división a la que no se subió). */
export function clearRisen(c: Club): void {
  delete c.risen;
}

/**
 * Se llama al armar la temporada, con `expectedRank` ya fijado por el ranking salarial: el recién ascendido en su
 * primera temporada en la división nueva espera como mínimo el puesto `EXIGENCIAS.expectation.rank`. A la segunda
 * temporada la marca se borra y la expectativa vuelve al ranking salarial.
 */
export function applyNewcomerExpectation(g: Game, c: Club): void {
  const r = c.risen;
  if (!r) return;
  if (g.season > r.season || c.tier !== r.tier) {
    delete c.risen;
    return;
  }
  if (g.season < r.season) return;
  r.wageRank = c.expectedRank;
  c.expectedRank = Math.min(c.expectedRank, E.expectation.rank);
}

/** ¿El club es un recién ascendido en su primera temporada en la división nueva? */
export const isNewcomerSeason = (g: Game, c: Club): boolean => !!c.risen && c.risen.season === g.season && c.tier === c.risen.tier;

/** Cuánto sube la expectativa (en puestos) frente al ranking salarial; 0 si no corresponde. */
export function expectationLift(g: Game, c: Club): number {
  const r = c.risen;
  if (!r || !isNewcomerSeason(g, c) || r.wageRank === undefined) return 0;
  return Math.max(0, r.wageRank - c.expectedRank);
}

/** Brecha (0–1) de un jugador frente a lo que cobra el titular medio de la división nueva. 0 si el club no ascendió. */
export function wageGap(p: Player, c: Club): number {
  const r = c.risen;
  if (!r) return 0;
  const own = p.pendingWage ?? p.wage;
  return clamp(1 - own / (E.wages.tolerance * divisionStarterWage(r.tier)), 0, 1);
}

/** ¿Es titular del plan del club? Un jugador con el contrato vencido ya salió del plantel: cuenta si rinde como el peor titular. */
function isStarter(p: Player, c: Club): boolean {
  const xi = plannedXI(c).flatMap((x) => (x.player ? [x.player] : []));
  if (xi.some((x) => x.id === p.id)) return true;
  return !c.squad.some((x) => x.id === p.id) && xi.length > 0 && p.ovr >= Math.min(...xi.map((x) => x.ovr));
}

/** Aumento (0–`raiseCap`) que pide un titular al renovar; 0 si no es titular o no hay brecha. */
export function newcomerRaiseFraction(p: Player, c: Club, starter: boolean): number {
  return starter ? Math.min(E.wages.raiseCap, E.wages.raiseK * wageGap(p, c)) : 0;
}

/** Factor (≥ 1) sobre el sueldo que pide en la renovación un titular de un club recién ascendido. */
export function newcomerRaise(p: Player, c: Club): number {
  if (!c.risen) return 1;
  return 1 + newcomerRaiseFraction(p, c, isStarter(p, c));
}

/** Puntos que baja el equilibrio de moral de un titular por cobrar poco para la división nueva (0 si no hay brecha). */
export const newcomerMoralePull = (p: Player, c: Club): number => E.wages.moralePull * wageGap(p, c);

/**
 * Moral semanal: los titulares que cobran poco para la división nueva se desaniman (como la euforia, al revés).
 * Se llama una vez por semana tras `weeklyPlayers`, solo en la primera temporada en la división nueva.
 */
export function newcomerMoraleDrag(g: Game, c: Club): void {
  if (!c.risen || !isNewcomerSeason(g, c)) return;
  for (const x of usualXI(c)) {
    const p = x.player;
    if (!p || p.loanFrom || p.underpaid) continue;
    const pull = newcomerMoralePull(p, c);
    if (pull > 0) p.morale = clamp(p.morale - PLAYERS.morale.drift * pull, 0, 100);
  }
}

export interface NewcomerDemand {
  tier: Tier;
  /** Sueldo semanal del titular medio de la división nueva. */
  divisionAvg: number;
  /** Sueldo semanal actual del jugador. */
  wage: number;
  /** Cuánto menos cobra que el titular medio (0–1; puede ser > tolerancia). */
  below: number;
  /** Brecha (0–1) que usa la regla. */
  gap: number;
  /** Aumento que pide al renovar (fracción). */
  raise: number;
  /** Puntos que baja su equilibrio de moral. */
  moralePull: number;
}

/** Datos de la exigencia de un jugador del club (null si el club no ascendió o no hay brecha). */
export function getNewcomerDemand(p: Player, c: Club): NewcomerDemand | null {
  const r = c.risen;
  if (!r) return null;
  const gap = wageGap(p, c);
  if (gap <= 0) return null;
  const avg = divisionStarterWage(r.tier);
  const wage = p.pendingWage ?? p.wage;
  const starter = isStarter(p, c);
  return { tier: r.tier, divisionAvg: avg, wage, below: clamp(1 - wage / avg, 0, 1), gap, raise: newcomerRaiseFraction(p, c, starter), moralePull: E.wages.moralePull * gap };
}

/** Texto del motor con el porqué del aumento y la moral, con los números exactos. */
export function newcomerDemandText(p: Player, c: Club): string | null {
  const d = getNewcomerDemand(p, c);
  if (!d) return null;
  const head = `Subimos a la ${TIERS[d.tier].code}: el titular medio cobra ${fmtExactWeekly(d.divisionAvg)} y ${p.name} ${fmtExactWeekly(d.wage)} (${Math.round(d.below * 100)} % menos).`;
  const raise = d.raise > 0 ? ` Pide ${fmtDecimal(d.raise * 100)} % más al renovar.` : '';
  return `${head}${raise} Mientras cobre tan poco, su moral de equilibrio baja ${fmtDecimal(d.moralePull)} pts.`;
}

/**
 * Contrapesos del juego tardío: con racha de títulos, los titulares que todavía cobran el sueldo «de antes» (sin el
 * aumento que piden al renovar, `lateRaise`) se desaniman, como en la exigencia del ascenso. Una vez renovados, la
 * brecha se cierra. Una fórmula para el usuario y la IA; sin azar. Se llama una vez por semana tras `newcomerMoraleDrag`.
 */
export function lateMoraleDrag(c: Club): void {
  if (heatOf(c) <= 0) return;
  const raise = lateRaise(c);
  for (const x of usualXI(c)) {
    const p = x.player;
    if (!p || p.loanFrom || p.underpaid) continue;
    const gap = clamp(1 - (p.pendingWage ?? p.wage) / (wRef(p.ovr) * raise), 0, 1);
    if (gap > 0) p.morale = clamp(p.morale - PLAYERS.morale.drift * LATE_GAME.raise.moralePull * gap, 0, 100);
  }
}
