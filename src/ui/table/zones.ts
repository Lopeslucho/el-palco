/**
 * Zonas de la tabla y helpers de partidos del usuario (solo lectura del Game, sin fórmulas económicas).
 */
import { CALENDAR, CONTINENTAL, LOWEST_TIER, type Game, type MatchResult, type Result, type Tier } from '../../engine';
import { COLORS } from '../kit';

export type Zone = 'promo' | 'playoff' | 'releg' | 'continental' | null;

/** Puestos de la pirámide (calendario del reglamento: 1–2 directo, 3–6 play-off, 18–20 descenso). */
export const DIRECT_PROMOTION = 2;
export const PLAYOFF_LAST = 6;
export const RELEGATION_FIRST = 18;

export function zoneOf(tier: Tier, pos: number): Zone {
  if (pos >= RELEGATION_FIRST) return 'releg';
  if (tier === 1) return pos <= CONTINENTAL.leagueSlots ? 'continental' : null;
  if (pos <= DIRECT_PROMOTION) return 'promo';
  if (pos <= PLAYOFF_LAST) return 'playoff';
  return null;
}

export const ZONE_COLOR: Record<Exclude<Zone, null>, string> = {
  promo: COLORS.green,
  playoff: COLORS.amber,
  releg: COLORS.red,
  continental: COLORS.blue,
};

/** Clases de token para la barra lateral de zona (HTML); ZONE_COLOR queda para SVG y estilos en línea. */
export const ZONE_BG: Record<Exclude<Zone, null>, string> = {
  promo: 'bg-ok',
  playoff: 'bg-warn',
  releg: 'bg-bad',
  continental: 'bg-info',
};

export function zoneLabel(zone: Zone, tier: Tier): string {
  switch (zone) {
    case 'promo':
      return 'Ascenso directo';
    case 'playoff':
      return 'Play-off de ascenso';
    case 'continental':
      return 'Copa Continental';
    case 'releg':
      return tier === LOWEST_TIER ? 'Descenso: desafiliación' : 'Descenso';
    default:
      return '';
  }
}

/** Fechas de liga ya jugadas (la semana avanza después de jugar). */
export function matchdaysPlayed(g: Game): number {
  return Math.max(0, Math.min(CALENDAR.matchdays, g.week - CALENDAR.leagueStart));
}

/** Resultado de un partido desde la óptica del usuario. */
export function userView(m: MatchResult, uid: string): { rival: string; venue: 'L' | 'V' | 'N'; gf: number; ga: number; pens: string; res: Result } {
  const home = m.home === uid;
  const gf = home ? m.hg : m.ag;
  const ga = home ? m.ag : m.hg;
  const pens = m.pens ? ` (${home ? m.pens.home : m.pens.away}–${home ? m.pens.away : m.pens.home} pen.)` : '';
  const res: Result = m.winner === uid ? 'G' : m.winner ? 'P' : 'E';
  return { rival: home ? m.away : m.home, venue: m.neutral ? 'N' : home ? 'L' : 'V', gf, ga, pens, res };
}

export const VENUE_LABEL = { L: 'Local', V: 'Visitante', N: 'Neutral' } as const;
