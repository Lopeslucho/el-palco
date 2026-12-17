/**
 * Fase 2A: línea de tiempo de los partidos del usuario, tabla en vivo de las últimas fechas,
 * estadísticas de carrera y récords del club.
 *
 * Cero impacto en el balance: todo el azar de este módulo sale de sub-semillas aisladas
 * (`timelineRng`) y nunca de `g.rng`, así los resultados, la economía y la secuencia del RNG
 * de la partida son idénticos a los de una corrida sin línea de tiempo.
 */
import { chance, createRng, hashSeed, int, weighted, type RngState } from './rng';
import { CALENDAR } from './tiers.config';
import type { Club, Comp, ClubRecords, Game, GoalMinutes, LiveFixture, LiveMatchday, MatchEvent, MatchResult, Player, Pos, TableRow } from './types';
import type { XISlot } from './players';
import { addResult, sortTable, standings } from './util';

/**
 * Constantes de presentación de la línea de tiempo. No son constantes de balance:
 * no cambian goles, puntos, dinero ni el RNG de la partida.
 */
export const TIMELINE = {
  /** Minutos reglamentarios. */
  regularMinutes: 90,
  /** Último minuto posible de un gol tardío (descuento 91'–94'). */
  maxMinute: 94,
  /** Probabilidad de que un gol caiga en el descuento. */
  lateGoalChance: 0.05,
  /** Probabilidad de que un gol de un partido del usuario sea en contra. */
  ownGoalChance: 0.04,
  /** Peso por puesto del autor de un gol en contra. */
  ownGoalWeights: { POR: 0.5, DEF: 5, MED: 1.5, DEL: 0.5 } as Readonly<Record<Pos, number>>,
  /** Primera fecha de liga con tabla en vivo (hasta la última, la 38). */
  liveFromMatchday: 34,
} as const;

/** Sub-semilla aislada del partido: no toca `g.rng`. */
export function timelineRng(g: Game, homeId: string, awayId: string): RngState {
  return createRng(hashSeed(g.seed, g.season, g.week, homeId, awayId));
}

/** `n` minutos de gol ordenados: 1'–90', con algún gol tardío ocasional en 91'–94'. */
export function drawGoalMinutes(rng: RngState, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    out.push(chance(rng, TIMELINE.lateGoalChance) ? int(rng, TIMELINE.regularMinutes + 1, TIMELINE.maxMinute) : int(rng, 1, TIMELINE.regularMinutes));
  }
  return out.sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ */
/* Línea de tiempo del partido                                         */
/* ------------------------------------------------------------------ */

/** Un lado del partido para armar la línea de tiempo. */
export interface TimelineSide {
  /** Id del club (o nombre del rival generado en la copa continental). */
  id: string;
  name: string;
  /** Club real, o null para un rival continental generado. */
  club: Club | null;
  /** Jugadores del XI (vacío para un rival generado). */
  xi: Player[];
  /** Goleadores en orden, uno por gol, tal como los eligió `aftermath`. */
  scorers: Player[];
  /** Jugadores del XI que se lesionaron en este partido. */
  injured: Player[];
  /** Competición del partido: un gol en contra de liga también se descuenta de `leagueGoals`. */
  comp?: Comp;
}

/** Lesiones antes de `aftermath`, para detectar después quién se lesionó en el partido. */
export function injurySnapshot(...xis: XISlot[][]): Map<number, number> {
  const out = new Map<number, number>();
  for (const xi of xis) for (const x of xi) if (x.player) out.set(x.player.id, x.player.injury);
  return out;
}

/** Lado de un club real a partir de su XI, los goleadores que devolvió `aftermath` y las lesiones previas. */
export function timelineSide(c: Club, xi: XISlot[], scorers: Player[], before: Map<number, number>, comp?: Comp): TimelineSide {
  const players = xi.map((x) => x.player).filter((p): p is Player => p !== null);
  const injured = players.filter((p) => p.injury > 0 && (before.get(p.id) ?? 0) <= 0);
  return { id: c.id, name: c.name, club: c, xi: players, scorers, injured, ...(comp ? { comp } : {}) };
}

/** Lado de un rival generado sin plantel (copa continental): sus goles figuran con el nombre del equipo. */
export function rivalSide(name: string): TimelineSide {
  return { id: name, name, club: null, xi: [], scorers: [], injured: [] };
}

/**
 * Eventos del partido de un usuario (goles, goles en contra y lesiones), ordenados por minuto.
 * Garantía: la cantidad de eventos 'goal' + 'own_goal' de cada lado es igual a su marcador.
 * Un gol en contra suma al lado beneficiado, lo hace un jugador del rival y se le descuenta
 * al goleador que había acreditado `aftermath` (nadie propio se lo anota).
 * Solo usa la sub-semilla aislada del partido.
 */
export function buildUserEvents(g: Game, home: TimelineSide, away: TimelineSide, hg: number, ag: number): MatchEvent[] {
  const rng = timelineRng(g, home.id, away.id);
  const minutes = { home: drawGoalMinutes(rng, hg), away: drawGoalMinutes(rng, ag) };
  const events: MatchEvent[] = [];
  const lastGoal = new Map<number, number>();
  for (const side of ['home', 'away'] as const) {
    const own = side === 'home' ? home : away;
    const opp = side === 'home' ? away : home;
    minutes[side].forEach((minute, i) => {
      const credited = own.scorers[i];
      if (opp.xi.length > 0 && chance(rng, TIMELINE.ownGoalChance)) {
        if (credited) {
          credited.goals--;
          if (own.comp === 'Liga' && credited.leagueGoals !== undefined) credited.leagueGoals--;
        }
        const culprit = weighted(rng, opp.xi.map((p) => [p, TIMELINE.ownGoalWeights[p.pos]] as const));
        events.push({ minute, type: 'own_goal', side, playerId: culprit.id, playerName: culprit.name });
        return;
      }
      if (credited) {
        lastGoal.set(credited.id, minute);
        events.push({ minute, type: 'goal', side, playerId: credited.id, playerName: credited.name });
      } else {
        // Sin goleador individual (rival generado): el gol figura a nombre del equipo.
        events.push({ minute, type: 'goal', side, playerId: -1, playerName: own.name });
      }
    });
  }
  for (const side of ['home', 'away'] as const) {
    for (const p of (side === 'home' ? home : away).injured) {
      const from = Math.min(TIMELINE.regularMinutes, (lastGoal.get(p.id) ?? 0) + 1);
      events.push({ minute: int(rng, from, TIMELINE.regularMinutes), type: 'injury', side, playerId: p.id, playerName: p.name });
    }
  }
  return events.sort((a, b) => a.minute - b.minute);
}

/* ------------------------------------------------------------------ */
/* Estadísticas de carrera y récords                                   */
/* ------------------------------------------------------------------ */

/** Partido oficial del club del usuario, para estadísticas de carrera y récords. */
export interface UserMatchInfo {
  club: Club;
  /** XI que jugó el partido. */
  xi: Player[];
  /** Lado del club del usuario en la planilla. */
  side: 'home' | 'away';
  /** Nombre del rival. */
  opponent: string;
  gf: number;
  ga: number;
  /** Asistencia (solo cuenta para el récord si el usuario es local). */
  attendance: number | null;
  events: MatchEvent[];
}

/**
 * Suma `careerApps` al XI y `careerGoals` a los goleadores reales (sin los goles en contra)
 * y actualiza los récords del club: mayor goleada, asistencia récord, goleador y presencias históricas.
 */
export function recordUserMatch(g: Game, m: UserMatchInfo): void {
  // Sin el juvenil de emergencia (id < 0): no es del plantel y no puede quedar en los récords del club.
  const real = m.xi.filter((p) => p.id >= 0);
  const byId = new Map(real.map((p) => [p.id, p]));
  for (const p of real) p.careerApps++;
  for (const e of m.events) {
    if (e.type !== 'goal' || e.side !== m.side) continue;
    const p = byId.get(e.playerId);
    if (p) p.careerGoals++;
  }
  const r: ClubRecords = m.club.records;
  if (m.gf > m.ga) {
    const b = r.biggestWin;
    const diff = m.gf - m.ga;
    if (!b || diff > b.gf - b.ga || (diff === b.gf - b.ga && m.gf > b.gf)) r.biggestWin = { gf: m.gf, ga: m.ga, opponent: m.opponent, season: g.season };
  }
  if (m.side === 'home' && m.attendance !== null && m.attendance > (r.recordAttendance?.attendance ?? 0)) {
    r.recordAttendance = { attendance: m.attendance, opponent: m.opponent, season: g.season };
  }
  for (const p of real) {
    if (p.careerGoals > (r.allTimeTopScorer?.goals ?? 0)) r.allTimeTopScorer = { playerId: p.id, name: p.name, goals: p.careerGoals };
    if (p.careerApps > (r.allTimeTopApps?.apps ?? 0)) r.allTimeTopApps = { playerId: p.id, name: p.name, apps: p.careerApps };
  }
}

/**
 * Cierra un partido del usuario: arma los eventos (con la corrección de goles en contra) y suma
 * las estadísticas de carrera y los récords del lado del usuario. Sirve para liga, copa nacional,
 * play-off y copa continental (con `rivalSide` para el rival generado). Devuelve los eventos.
 */
export function finishUserMatch(
  g: Game,
  score: Pick<MatchResult, 'hg' | 'ag' | 'attendance'>,
  home: TimelineSide,
  away: TimelineSide,
): MatchEvent[] {
  const events = buildUserEvents(g, home, away, score.hg, score.ag);
  const sides = [
    [home, away, 'home', score.hg, score.ag],
    [away, home, 'away', score.ag, score.hg],
  ] as const;
  for (const [s, o, side, gf, ga] of sides) {
    if (!s.club?.isUser) continue;
    recordUserMatch(g, { club: s.club, xi: s.xi, side, opponent: o.name, gf, ga, attendance: side === 'home' ? score.attendance : null, events });
  }
  return events;
}

/** Un jugador cambia de club: su historial en el club anterior no cuenta en el nuevo. */
export function resetCareer(p: Player): void {
  p.careerApps = 0;
  p.careerGoals = 0;
  p.seasonsAtClub = 0;
  // El ídolo lo es de su club: en el nuevo empieza de cero.
  delete p.isIdol;
  delete p.starterSeasons;
  delete p.keySuccesses;
  delete p.valueBoost;
}

/** Récord de venta o de compra del club del usuario (los clubes IA no llevan récords). */
export function noteTransferRecord(c: Club, kind: 'recordSale' | 'recordSigning', player: Player, amount: number, season: number): void {
  if (!c.isUser || amount <= 0) return;
  const cur = c.records[kind];
  if (!cur || amount > cur.amount) c.records[kind] = { player: player.name, amount, season };
}

/* ------------------------------------------------------------------ */
/* Tabla en vivo (fechas 34–38)                                        */
/* ------------------------------------------------------------------ */

/** Fecha en vivo de la división del usuario (fechas 34–38), con la tabla previa copiada. Null fuera de ese tramo. */
export function startLiveMatchday(g: Game, matchday: number): LiveMatchday | null {
  if (matchday < TIMELINE.liveFromMatchday || matchday > CALENDAR.matchdays) return null;
  const u = g.clubs[g.userId];
  if (!u) return null;
  return { tier: u.tier, matchday, preTable: standings(g, u.tier).map((r) => ({ ...r })), fixtures: [] };
}

/** Minutos de gol por lado (goles y goles en contra) según los eventos del partido. */
export function goalMinutesFromEvents(events: readonly MatchEvent[]): GoalMinutes {
  const of = (side: 'home' | 'away'): number[] =>
    events
      .filter((e) => e.side === side && (e.type === 'goal' || e.type === 'own_goal'))
      .map((e) => e.minute)
      .sort((a, b) => a - b);
  return { home: of('home'), away: of('away') };
}

/**
 * Partido de la fecha en vivo: en el del usuario los minutos salen de sus eventos;
 * en el resto, de la sub-semilla aislada del partido.
 */
export function liveFixture(g: Game, result: MatchResult): LiveFixture {
  let goalMinutes: GoalMinutes;
  if (result.events) goalMinutes = goalMinutesFromEvents(result.events);
  else {
    const rng = timelineRng(g, result.home, result.away);
    goalMinutes = { home: drawGoalMinutes(rng, result.hg), away: drawGoalMinutes(rng, result.ag) };
  }
  return { home: result.home, away: result.away, hg: result.hg, ag: result.ag, goalMinutes };
}

/**
 * Tabla provisional en un minuto de la fecha: aplica a la tabla previa los goles convertidos hasta ese minuto
 * (PJ, G/E/P, GF, GC y PTS) y ordena por PTS → DG → GF con `sortTable`.
 * Antes del minuto 1 devuelve la tabla previa; en el 94 coincide con la tabla post-fecha.
 * Con `g`, el último desempate es por nombre, igual que `standings`; sin `g`, por id. No muta sus argumentos.
 */
export function getLiveStandingsAtMinute(preTable: TableRow[], fixtures: LiveFixture[], minute: number, g?: Game): TableRow[] {
  const rows = preTable.map((r) => ({ ...r }));
  if (minute >= 1) {
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const f of fixtures) {
      const H = byId.get(f.home);
      const A = byId.get(f.away);
      if (!H || !A) continue;
      addResult(H, A, f.goalMinutes.home.filter((m) => m <= minute).length, f.goalMinutes.away.filter((m) => m <= minute).length);
    }
  }
  return sortTable(rows, g);
}
