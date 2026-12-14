/**
 * Bloque 4: furor de la tribuna y momento deportivo (todos los clubes por igual, IA y usuario).
 *
 * La demanda de liga de cada partido de local sale de la tabla y la racha ANTES de jugar la fecha:
 * - Racha (`Club.form`): victorias seguidas suman, partidos sin ganar restan (`streakDemand`).
 * - Recta final (últimas `ATTENDANCE_LIVE.stretch.matchdays` fechas): quien pelea la zona de arriba (Top 4 en N1,
 *   ascenso y play-off en N2–N6) llena más; la mitad de tabla sin nada en juego y la zona de descenso se enfrían.
 * La tienda (si está construida) sigue el mismo momento deportivo (`SHOP_MOMENT`). Puro: no consume `g.rng`.
 */
import { ATTENDANCE_LIVE, CALENDAR, SHOP_MOMENT, type Tier } from './tiers.config';
import type { Club, Game, TableRow } from './types';
import { liveDemandFactor, venueOf, type StretchStatus } from './economy';
import { clamp, standings, winStreak, winlessRun } from './util';

/** Fecha de liga (1–38) que se juega en la semana; null fuera de la liga. */
export function leagueMatchday(week: number): number | null {
  return week >= CALENDAR.leagueStart && week <= CALENDAR.leagueEnd ? week - CALENDAR.leagueStart + 1 : null;
}

/** ¿La fecha es parte de la recta final (las últimas `stretch.matchdays`)? */
export const inFinalStretch = (matchday: number): boolean =>
  matchday > CALENDAR.matchdays - ATTENDANCE_LIVE.stretch.matchdays && matchday <= CALENDAR.matchdays;

/** Puestos de la zona de pelea: Top 4 en N1 (Copa Continental); ascenso directo y play-off en N2–N6. */
export const fightZone = (tier: Tier): number => (tier === 1 ? ATTENDANCE_LIVE.stretch.zoneTop : ATTENDANCE_LIVE.stretch.zonePromotion);

/** Puntos de distancia con los que todavía se pelea: max(gapMin, gapPerMatch × fechas que quedan). */
export const fightGap = (matchesLeft: number): number =>
  Math.max(ATTENDANCE_LIVE.stretch.gapMin, ATTENDANCE_LIVE.stretch.gapPerMatch * matchesLeft);

/**
 * Situación de un club en la recta final, con la tabla ordenada antes de jugar la fecha y las fechas que quedan
 * (incluida la de hoy). Pelea: dentro de la zona o a `fightGap` puntos o menos del último de la zona. Abajo: en la
 * zona de descenso sin pelear arriba. Mitad: el resto (nada en juego arriba).
 */
export function stretchStatusFrom(table: readonly TableRow[], tier: Tier, id: string, matchesLeft: number): StretchStatus {
  const S = ATTENDANCE_LIVE.stretch;
  const i = table.findIndex((r) => r.id === id);
  if (i < 0) return 'mitad';
  const zone = Math.min(fightZone(tier), table.length);
  const row = table[i] as TableRow;
  const edge = table[zone - 1] as TableRow;
  if (i < zone || edge.pts - row.pts <= fightGap(matchesLeft)) return 'pelea';
  return i >= table.length - S.bottomZone ? 'abajo' : 'mitad';
}

/** Situación de toda la división en una fecha de la recta final (null fuera de ella). */
export function stretchStatuses(g: Game, tier: Tier, matchday: number): Record<string, StretchStatus> | null {
  if (!inFinalStretch(matchday)) return null;
  const table = standings(g, tier);
  const left = CALENDAR.matchdays - matchday + 1;
  const out: Record<string, StretchStatus> = {};
  for (const r of table) out[r.id] = stretchStatusFrom(table, tier, r.id, left);
  return out;
}

/** Situación del club en la recta final para la fecha de esta semana (null fuera de la recta final). */
export function stretchStatusOf(g: Game, club: Club): StretchStatus | null {
  const md = leagueMatchday(g.week);
  if (md === null || !inFinalStretch(md)) return null;
  return stretchStatusFrom(standings(g, club.tier), club.tier, club.id, CALENDAR.matchdays - md + 1);
}

/** Furor de la tribuna del club para la fecha de esta semana (1 = sin contexto; fuera de la liga, solo la racha). */
export const liveDemandOf = (g: Game, club: Club): number => liveDemandFactor(club, stretchStatusOf(g, club));

/**
 * Momento deportivo para la tienda (fracción, acotada en [−down, +maxUp]): Top 4 y racha de 3+ victorias suman `up`
 * cada uno (tope `maxUp`); zona de descenso o 3+ sin ganar restan `down` (no se acumulan). La tabla cuenta desde la
 * fecha `minPlayed`.
 */
export function shopMomentFrom(club: Club, table: readonly TableRow[]): number {
  const M = SHOP_MOMENT;
  const i = table.findIndex((r) => r.id === club.id);
  const played = i >= 0 ? (table[i] as TableRow).p : 0;
  const counts = i >= 0 && played >= M.minPlayed;
  const top = counts && i < M.topZone;
  const bottom = counts && i >= table.length - M.bottomZone;
  const up = Math.min(M.maxUp, (top ? M.up : 0) + (winStreak(club) >= M.goodStreak ? M.up : 0));
  const down = bottom || winlessRun(club) >= M.badWinless ? M.down : 0;
  return clamp(up - down, -M.down, M.maxUp);
}

/** Momento deportivo de la tienda del club hoy (0 sin tienda: no hay extra que mover). */
export function shopMoment(g: Game, club: Club): number {
  if (venueOf(club, 'shop').level <= 0) return 0;
  return shopMomentFrom(club, standings(g, club.tier));
}
