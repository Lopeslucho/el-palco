/**
 * FFP (N2–N1): ventana móvil de 3 temporadas, déficit permitido del 10 % del ingreso de cada temporada incluida.
 * El resultado FFP excluye las obras de infraestructura y cantera.
 */
import { FFP, TIERS, type Tier } from './tiers.config';
import type { Club, FfpSeason, FfpVerdict, Game } from './types';
import { ledgerExpense, ledgerIncome } from './economy';

const inFfp = (t: Tier): boolean => TIERS[t].ffp;

/** Resultado FFP de lo jugado en la temporada: neto operativo + traspasos, sin obras (estadio, comodidad ni cantera) ni el premio único de ascenso. */
export function ffpSeasonNet(c: Club): number {
  // Fuera del FFP: obras, premio por ascenso y el costo único del descenso (se paga con caja propia, no con deuda).
  return ledgerIncome(c.ledger) - (c.ledger.promoPrize ?? 0) - (ledgerExpense(c.ledger) - (c.ledger.works ?? 0) - (c.ledger.relegationCost ?? 0));
}

/** Temporadas de la ventana que cuentan: de las últimas 3, solo las jugadas en N2–N1. */
export function ffpCounted(seasons: readonly FfpSeason[]): FfpSeason[] {
  return seasons.slice(-FFP.window).filter((s) => inFfp(s.tier));
}

export function ffpLimit(seasons: readonly FfpSeason[]): number {
  return seasons.reduce((s, x) => s + TIERS[x.tier].annualRevenue * FFP.allowedShare, 0);
}

export function ffpDeficit(seasons: readonly FfpSeason[]): number {
  return Math.max(0, -seasons.reduce((s, x) => s + x.net, 0));
}

/** Evalúa la ventana (ya incluye la temporada que cierra) y clasifica la infracción. */
export function ffpVerdict(seasons: readonly FfpSeason[]): FfpVerdict {
  const counted = ffpCounted(seasons);
  const allowedLimit = ffpLimit(counted);
  const accumulatedDeficit = ffpDeficit(counted);
  const excess = Math.max(0, accumulatedDeficit - allowedLimit);
  if (counted.length === 0 || excess <= 0) return { accumulatedDeficit, allowedLimit, excess: 0, level: 'ok', fine: 0, points: 0 };
  const severe = excess > allowedLimit * FFP.mildExcess;
  const rule = severe ? FFP.severe : FFP.mild;
  return { accumulatedDeficit, allowedLimit, excess, level: severe ? 'grave' : 'leve', fine: Math.round(excess * rule.fine), points: rule.points };
}

/** Restricción de mercado vigente: el gasto neto en traspasos de la temporada no puede superar £0. */
export function ffpRestricted(g: Game, c: Club): boolean {
  return c.ffpRestrictionSeason === g.season;
}

/** Margen para gastar en traspasos y primas sin pasar el gasto neto de £0 (Infinity si no hay restricción). */
export function ffpTransferRoom(g: Game, c: Club): number {
  if (!ffpRestricted(g, c)) return Number.POSITIVE_INFINITY;
  const L = c.ledger;
  return Math.max(0, (L.transfersIn ?? 0) - (L.transfersOut ?? 0) - (L.signing ?? 0));
}

export interface FfpStatus {
  /** El club está en N2–N1 o tiene temporadas de N2–N1 en la ventana. */
  applies: boolean;
  accumulatedDeficit: number;
  allowedLimit: number;
  marginRemaining: number;
  transferRestrictionActive: boolean;
  status: 'ok' | 'warning' | 'breach';
  /** Temporadas que entran en la cuenta (la actual, a la fecha, incluida si se juega en N2–N1). */
  seasons: FfpSeason[];
}

/** Estado FFP del club del usuario: cifras contables exactas a la fecha (la temporada en curso cuenta lo jugado). */
export function getFfpStatus(g: Game): FfpStatus {
  const u = g.clubs[g.userId] as Club;
  const window = [...u.ffpHistory.filter((s) => s.season < g.season).slice(-(FFP.window - 1)), { season: g.season, tier: u.tier, net: ffpSeasonNet(u) }];
  const counted = ffpCounted(window);
  const allowedLimit = ffpLimit(counted);
  const accumulatedDeficit = ffpDeficit(counted);
  const marginRemaining = allowedLimit - accumulatedDeficit;
  const status = counted.length === 0 ? 'ok' : accumulatedDeficit > allowedLimit ? 'breach' : accumulatedDeficit > allowedLimit * FFP.warningShare ? 'warning' : 'ok';
  return {
    applies: counted.length > 0,
    accumulatedDeficit,
    allowedLimit,
    marginRemaining,
    transferRestrictionActive: ffpRestricted(g, u),
    status,
    seasons: counted,
  };
}
