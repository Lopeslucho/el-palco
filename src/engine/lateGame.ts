/**
 * Contrapesos del juego tardío (usuario, 2026-12-21): lo que se espera del que domina y los rivales que reaccionan,
 * sin frenar la bola de nieve. Constantes en `LATE_GAME` (`tiers.config.ts`); misma fórmula para el usuario y la IA;
 * nada de esto consume `g.rng`.
 * 1. Rivales que reaccionan: `rivalBoost` (se fija al cierre) sube el tope salarial de los clubes IA del campeón.
 * 2. Más exigencia: racha de títulos (`titleHeat`) → los jugadores piden más al renovar (`lateRaise`), la hinchada espera
 *    títulos (`titleMissPenalty`, `applyTitleExpectation`) y el DT pide más (`managerAsk`).
 * 4. El descenso no es una alcancía: `relegationBleed` es lo que se lleva parte de la caja al bajar.
 * Solo importa tipos y constantes (los llaman `economy.ts`, `ai.ts`, `exigencias.ts` y los cierres).
 */
import { ECONOMY, LATE_GAME, TIERS } from './tiers.config';
import type { Club, Game, Tier } from './types';

const L = LATE_GAME;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Racha de títulos del club (0 si no tiene). */
export const heatOf = (c: Club): number => c.titleHeat ?? 0;

/**
 * Al cierre de la temporada: suma 1 si salió campeón de liga en N2–N1, resta `decay` si no; bajar de división la borra.
 * Se llama con la división que se jugó (antes de moverla) y el puesto final.
 */
export function noteSeasonHeat(c: Club, playedTier: Tier, position: number, relegated: boolean): void {
  if (relegated) {
    delete c.titleHeat;
    return;
  }
  if (playedTier > L.heat.fromTier) return;
  const h = position === 1 ? Math.min(L.heat.cap, heatOf(c) + 1) : Math.max(0, heatOf(c) - L.heat.decay);
  if (h > 0) c.titleHeat = h;
  else delete c.titleHeat;
}

/** Aumento del tope salarial de un rival contra un campeón con racha `heat` (0 si no hay campeón). */
export const reactionFor = (heat: number): number => (heat <= 0 ? 0 : Math.min(L.react.max, L.react.base + L.react.perHeat * (heat - 1)));

/**
 * Al armar la temporada nueva (tras mover las divisiones): los clubes IA de la división donde sigue un campeón
 * (no ascendió; hoy solo N1) suben su tope salarial; el resto no. Una fórmula, sin azar.
 */
export function setRivalBoosts(g: Game, champions: readonly Club[]): void {
  for (const c of Object.values(g.clubs)) delete c.rivalBoost;
  for (const ch of champions) {
    const boost = reactionFor(heatOf(ch));
    if (boost <= 0) continue;
    for (const id of g.divisions[ch.tier]) {
      const c = g.clubs[id];
      const last = c?.lastSeason;
      if (c && !c.isUser && c.id !== ch.id && last && !last.promoted && last.position <= L.react.contenders) c.rivalBoost = Math.max(c.rivalBoost ?? 0, boost);
    }
  }
}

/** Factor (≥ 1) sobre el tope salarial de un club IA: su aumento por el campeón, escalado por lo que tiene en caja (sin caja no se endeuda). */
export function rivalWageFactor(c: Club): number {
  const boost = c.rivalBoost ?? 0;
  if (boost <= 0) return 1;
  const A = TIERS[c.tier].annualRevenue;
  const scale = clamp01((c.balance / A - L.react.minReserve) / (L.react.fullReserve - L.react.minReserve));
  return 1 + boost * scale;
}

/** Factor (≥ 1) sobre el sueldo que piden los jugadores al renovar en un club con racha de títulos. */
export const lateRaise = (c: Club): number => 1 + Math.min(L.raise.cap, L.raise.perHeat * heatOf(c));

/** Factor (≥ 1) sobre el sueldo que pide el DT de un club con racha de títulos. */
export const managerAsk = (c: Club): number => 1 + Math.min(L.manager.cap, L.manager.perHeat * heatOf(c));

/** Puntos de aprobación que cuesta no ser campeón al cierre cuando la hinchada espera títulos (positivo = resta). */
export function titleMissPenalty(c: Club, position: number): number {
  const h = heatOf(c);
  if (h <= 0 || position <= 1) return 0;
  return L.fans.missK * h * clamp01((position - 1) / L.fans.farRank);
}

/** Con racha de títulos, la hinchada espera el campeonato (se llama al armar la temporada, tras el ranking salarial). */
export function applyTitleExpectation(c: Club): void {
  if (heatOf(c) >= L.fans.expectFrom) c.expectedRank = 1;
}

/** Cuánto de la caja se va al bajar a `newTier` (sueldos, indemnizaciones y gastos): solo lo que supera el piso de la división nueva. */
export function relegationBleed(balance: number, newTier: Tier): number {
  const floor = L.relegation.keep * TIERS[newTier].annualRevenue;
  return balance > floor ? (balance - floor) * L.relegation.rate : 0;
}

/* ---- Destino para la caja acumulada: cantera de élite (N2–N1) ---- */

/** Nivel máximo de la cantera del club: el común, más los niveles de élite si juega en N2–N1. */
export const academyMax = (c: Club): number => ECONOMY.works.academy.max + (c.tier <= L.academy.fromTier ? L.academy.cost.length : 0);

/** Costo (fracción del ingreso anual) del próximo nivel de cantera: el común, o el de élite con rendimiento decreciente. */
export function academyCostShare(c: Club): number {
  const over = c.stadium.academy - ECONOMY.works.academy.max;
  return over < 0 ? ECONOMY.works.academy.cost : (L.academy.cost[over] ?? L.academy.cost[L.academy.cost.length - 1] ?? ECONOMY.works.academy.cost);
}

/** OVR base de los juveniles que aporta la cantera de `level` niveles (1,5 por nivel común; menos por cada nivel de élite). */
export function academyYouthOvr(level: number): number {
  const base = ECONOMY.works.academy.max;
  const common = Math.min(level, base) * 1.5;
  const elite = L.academy.ovr.slice(0, Math.max(0, level - base)).reduce((s, v) => s + v, 0);
  return common + elite;
}
