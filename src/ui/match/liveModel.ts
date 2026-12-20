/**
 * Modelo de presentación del partido en vivo: normaliza el informe de la semana (liga, copa, play-off
 * y copa continental) a una lista de partidos del usuario con eventos. Funciones puras: no mutan el Game.
 */
import { clubLabel } from '../clubLabel';
import {
  CALENDAR,
  CONTINENTAL,
  continentalRoundAt,
  standings,
  userClub,
  type Bars,
  type Comp,
  type Crest as CrestData,
  type Game,
  type MatchEvent,
  type MatchResult,
  type WeekReport,
} from '../../engine';

export type Side = 'home' | 'away';


export interface LiveSide {
  name: string;
  short: string;
  crest: CrestData;
  isUser: boolean;
  /** Colores del club (datos del catálogo o de la portada): placas del marcador y barras del desglose. */
  primary: string;
  secondary: string;
}

export interface LiveGame {
  key: string;
  /** Competencia (decide el texto del resultado: en el play-off ganar la final es ascender). */
  comp: Comp;
  /** Ronda tal como la nombra el motor ("Fecha 35", "Semifinal", "Final play-off", "Octavos de final"). */
  round: string;
  /** Encabezado: "Liga · Fecha 35", "Copa Nacional · Semifinal"... */
  title: string;
  /** Encabezado corto para el marcador apretado (varios partidos): "Copa · Semifinal", "Continental · Octavos". */
  short: string;
  /** Etiqueta corta para el relato y el selector del desglose cuando hay más de un partido (única en la semana). */
  tag: string;
  home: LiveSide;
  away: LiveSide;
  hg: number;
  ag: number;
  /** Línea de tiempo; null si el informe no la trae (el marcador se muestra recién al final). */
  events: MatchEvent[] | null;
  pens: { home: number; away: number } | null;
  /** Ganador en eliminación directa (null en liga). */
  winner: Side | null;
  knockout: boolean;
  final: boolean;
  bars: { home: Bars; away: Bars } | null;
  /** OVR del rival generado (copa continental). */
  rivalOvr: number | null;
  /** Derbi inglés de la copa continental: el rival es un club real de la liga. */
  derby?: boolean;
  attendance: number | null;
  /** Aforo y demanda previa al tope del partido (Bloque 4); ausentes en partidos sin taquilla y partidas viejas. */
  capacity?: number;
  demand?: number;
  /** Bloque 5 · Fase 2: taquilla del partido (solo de local; ausente en partidas viejas y partidos sin taquilla). */
  gate?: number;
  /** Siguiente paso: hinchas que ganó o perdió NUESTRO club en este partido de liga (con signo; ausente fuera de la liga y en partidas viejas). */
  fanDelta?: number;
  neutral: boolean;
  userSide: Side;
  league: boolean;
}

export const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

/** ¿El informe trae algún partido del usuario (liga, copa, play-off o continental)? */
export function hasUserMatch(r: WeekReport, userId: string): boolean {
  return r.matches.some((m) => m.home === userId || m.away === userId) || (!!r.continental && r.continental.clubId === userId);
}

function clubSide(g: Game, id: string): LiveSide {
  const c = g.clubs[id];
  if (!c) {
    const crest = rivalCrest(id);
    return { name: id, short: id.slice(0, 3).toUpperCase(), crest, isUser: false, primary: crest.primary, secondary: crest.secondary };
  }
  return { name: clubLabel(c), short: c.short, crest: c.crest, isUser: c.id === g.userId, primary: c.primary, secondary: c.secondary };
}

/**
 * Colores de camiseta para los rivales continentales generados (no tienen identidad en la liga). Solo presentación:
 * se eligen con un hash del nombre, así el mismo rival se ve siempre igual y el marcador no queda en gris.
 */
const RIVAL_KITS: readonly [string, string][] = [
  ['#C8102E', '#FFFFFF'],
  ['#0B3D91', '#FFFFFF'],
  ['#FFD100', '#0B3D91'],
  ['#00843D', '#FFFFFF'],
  ['#6CABDD', '#FFFFFF'],
  ['#7A263A', '#9BC4E2'],
  ['#F18A00', '#1B1B1B'],
  ['#FFFFFF', '#1B1B1B'],
  ['#4B2E83', '#FFD100'],
  ['#1B1B1B', '#C8102E'],
];
const RIVAL_SHAPES: readonly CrestData['shape'][] = ['escudo', 'circulo', 'rombo', 'hexagono', 'estandarte'];
const RIVAL_PATTERNS: readonly CrestData['pattern'][] = ['liso', 'franjas', 'banda', 'mitades', 'chevron', 'cruz'];

function nameHash(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Escudo geométrico de un rival continental generado: forma, diseño y colores fijos según su nombre. */
function rivalCrest(name: string): CrestData {
  const initials = name
    .split(' ')
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
  const h = nameHash(name);
  const [primary, secondary] = RIVAL_KITS[h % RIVAL_KITS.length] ?? ['#0B3D91', '#FFFFFF'];
  const shape = RIVAL_SHAPES[(h >>> 4) % RIVAL_SHAPES.length] ?? 'circulo';
  const pattern = RIVAL_PATTERNS[(h >>> 8) % RIVAL_PATTERNS.length] ?? 'liso';
  return { shape, pattern, emblem: 'ninguno', primary, secondary, initials };
}

/** Código de 3 letras del rival continental: la palabra más distintiva de su nombre ("Sporting Mirandel" → MIR). */
function rivalShort(name: string): string {
  const words = name.split(' ').filter((w) => w.length > 2 && !/^(FC|CF|AC|SC|AS|CD|SV|FK|NK|IF|BK|Sporting|Real|Atlético|Club|Racing|Dynamo|Dinamo)$/i.test(w));
  const pick = words[0] ?? name.split(' ').pop() ?? 'RIV';
  return pick.slice(0, 3).toUpperCase();
}

function compTitle(m: MatchResult): { title: string; short: string; tag: string } {
  switch (m.comp) {
    case 'Liga':
      return { title: `Liga · ${m.round}`, short: `Liga · ${m.round}`, tag: 'Liga' };
    case 'Copa':
      return { title: `Copa Nacional · ${m.round}`, short: `Copa · ${m.round}`, tag: 'Copa' };
    case 'Playoff': {
      const round = m.round.replace(/ play-off$/i, '');
      return { title: `Play-off · ${round}`, short: `Play-off · ${round}`, tag: 'Play-off' };
    }
    default:
      return { title: m.round, short: m.round, tag: m.comp };
  }
}

/** Ronda en pocas letras para distinguir dos partidos de la misma copa en la semana ("Semifinal", "Final"). */
const roundTag = (round: string): string => round.replace(/ de final$/i, '').replace(/ play-off$/i, '');

/** Partidos del usuario de la semana, en el orden en que se jugaron (la continental va antes que la liga). */
export function liveGames(g: Game, r: WeekReport): LiveGame[] {
  const out: LiveGame[] = [];
  const tie = r.continental;
  if (tie && tie.clubId === g.userId) {
    const me = clubSide(g, g.userId);
    const crest = rivalCrest(tie.rival);
    const rival: LiveSide =
      tie.rivalClubId && g.clubs[tie.rivalClubId]
        ? clubSide(g, tie.rivalClubId)
        : {
            name: tie.rival,
            short: rivalShort(tie.rival),
            crest,
            isUser: false,
            primary: crest.primary,
            secondary: crest.secondary,
          };
    // En la planilla el usuario figura como local si juega en casa o en cancha neutral.
    const userSide: Side = tie.home || tie.neutral ? 'home' : 'away';
    const ri = continentalRoundAt(r.week);
    const round = ri >= 0 ? (CONTINENTAL.rounds[ri] ?? 'Copa Continental') : 'Copa Continental';
    out.push({
      key: `cont-${r.season}-${r.week}`,
      comp: 'Continental',
      round,
      title: `Copa Continental · ${round}`,
      short: `Continental · ${roundTag(round)}`,
      tag: 'Continental',
      home: userSide === 'home' ? me : rival,
      away: userSide === 'home' ? rival : me,
      hg: userSide === 'home' ? tie.gf : tie.ga,
      ag: userSide === 'home' ? tie.ga : tie.gf,
      events: tie.events ?? null,
      pens: tie.pens ? (userSide === 'home' ? { home: tie.pens.for, away: tie.pens.against } : { home: tie.pens.against, away: tie.pens.for }) : null,
      winner: tie.won ? userSide : other(userSide),
      knockout: true,
      final: ri === CONTINENTAL.rounds.length - 1,
      bars: null,
      rivalOvr: tie.rivalOvr,
      derby: !!tie.rivalClubId,
      attendance: null,
      neutral: tie.neutral,
      userSide,
      league: false,
    });
  }
  r.matches.forEach((m, i) => {
    if (m.home !== g.userId && m.away !== g.userId) return;
    const { title, short, tag } = compTitle(m);
    const knockout = m.comp !== 'Liga';
    out.push({
      key: `${m.comp}-${i}-${m.home}-${m.away}`,
      comp: m.comp,
      round: m.round,
      title,
      short,
      tag,
      home: clubSide(g, m.home),
      away: clubSide(g, m.away),
      hg: m.hg,
      ag: m.ag,
      events: m.events ?? null,
      pens: m.pens,
      winner: knockout && m.winner ? (m.winner === m.home ? 'home' : 'away') : null,
      knockout,
      final: knockout && m.round.startsWith('Final'),
      bars: m.bars,
      rivalOvr: null,
      attendance: m.attendance,
      capacity: m.capacity,
      demand: m.demand,
      gate: m.gate,
      fanDelta: m.fanDelta ? m.fanDelta[m.home === g.userId ? 'home' : 'away'] : undefined,
      neutral: m.neutral,
      userSide: m.home === g.userId ? 'home' : 'away',
      league: m.comp === 'Liga',
    });
  });
  // Semana 40: semifinal y final de copa el mismo día. Cada partido necesita una etiqueta propia.
  const repeated = new Set(out.filter((lg, i) => out.findIndex((x) => x.tag === lg.tag) !== i).map((lg) => lg.tag));
  for (const lg of out) if (repeated.has(lg.tag)) lg.tag = roundTag(lg.round);
  return out;
}

/** Último minuto del reloj: 90 o el gol tardío más tardío (descuento). */
export function endMinute(games: LiveGame[]): number {
  let end = 90;
  for (const lg of games) for (const e of lg.events ?? []) end = Math.max(end, e.minute);
  return end;
}

/** Marcador a un minuto dado (con eventos); sin línea de tiempo, el marcador final solo al terminar. */
export function scoreAt(lg: LiveGame, minute: number, done: boolean): [number, number] {
  if (done) return [lg.hg, lg.ag];
  if (!lg.events) return [0, 0];
  let h = 0;
  let a = 0;
  for (const e of lg.events) {
    if (e.minute > minute || (e.type !== 'goal' && e.type !== 'own_goal')) continue;
    if (e.side === 'home') h++;
    else a++;
  }
  return [h, a];
}

export function clockLabel(minute: number): string {
  return minute > 90 ? `90+${minute - 90}'` : `${minute}'`;
}

/** Resultado del partido desde el punto de vista del usuario (`withPens`: aclara "por penales" si los hubo). */
export function outcome(lg: LiveGame, withPens = true): { text: string; tone: 'good' | 'bad' | 'neutral' } {
  const mine = lg.userSide === 'home' ? lg.hg : lg.ag;
  const theirs = lg.userSide === 'home' ? lg.ag : lg.hg;
  if (lg.knockout && lg.winner) {
    const won = lg.winner === lg.userSide;
    const pens = lg.pens && withPens ? ' por penales' : '';
    // En el play-off la final no da una copa: da el ascenso.
    if (lg.final && lg.comp === 'Playoff') return won ? { text: `¡Ascenso${pens}!`, tone: 'good' } : { text: `Perdimos la final${pens}`, tone: 'bad' };
    if (lg.final) return won ? { text: `¡Campeones${pens}!`, tone: 'good' } : { text: `Perdimos la final${pens}`, tone: 'bad' };
    if (won) return { text: `${/^Semifinal/i.test(lg.round) ? 'A la final' : 'Avanzamos'}${pens}`, tone: 'good' };
    return { text: `Eliminados${pens}`, tone: 'bad' };
  }
  if (mine > theirs) return { text: 'Victoria', tone: 'good' };
  if (mine < theirs) return { text: 'Derrota', tone: 'bad' };
  return { text: 'Empate', tone: 'neutral' };
}

/* ------------------------------------------------------------------ */
/* Próximo compromiso (botón principal de la barra)                    */
/* ------------------------------------------------------------------ */

interface WeekPlan {
  league: { matchday: number; rival: string; home: boolean } | null;
  cup: boolean;
  continental: string | null;
  playoff: string | null;
}

/** Qué juega el usuario en la semana actual (sin tocar el RNG ni el Game). */
function weekPlan(g: Game): WeekPlan {
  const u = userClub(g);
  const w = g.week;
  const name = (id: string | undefined): string => (id ? (g.clubs[id]?.name ?? id) : '—');
  const plan: WeekPlan = { league: null, cup: false, continental: null, playoff: null };
  if (w >= CALENDAR.leagueStart && w <= CALENDAR.leagueEnd) {
    const md = w - CALENDAR.leagueStart;
    const pair = g.fixtures[u.tier]?.[md]?.find(([h, a]) => h === u.id || a === u.id);
    if (pair) plan.league = { matchday: md + 1, rival: name(pair[0] === u.id ? pair[1] : pair[0]), home: pair[0] === u.id };
  }
  plan.cup = (CALENDAR.cupWeeks as readonly number[]).includes(w) && !g.cup.winner && g.cup.alive.includes(u.id);
  const cont = g.continentalCup;
  const ri = continentalRoundAt(w);
  if (cont && ri >= 0 && cont.round === ri && cont.alive.includes(u.id)) plan.continental = `Copa Continental: ${CONTINENTAL.rounds[ri]}`;
  if (w === CALENDAR.playoffSemis && u.tier !== 1) {
    const seeds = standings(g, u.tier)
      .slice(2, 6)
      .map((r) => r.id);
    const i = seeds.indexOf(u.id);
    if (i >= 0) plan.playoff = `Semifinal de play-off vs. ${name(seeds[3 - i])} (${i < 3 - i ? 'L' : 'V'})`;
  }
  if (w === CALENDAR.playoffFinal) {
    const po = g.playoffs[u.tier];
    if (po && !po.winner && po.finalists.includes(u.id)) plan.playoff = `Final de play-off vs. ${name(po.finalists.find((x) => x !== u.id))}`;
  }
  return plan;
}

function extras(p: WeekPlan): string[] {
  return [p.cup ? 'Copa Nacional' : '', p.continental ?? '', p.playoff ?? ''].filter(Boolean);
}

/** Texto corto del próximo compromiso de la semana actual. */
export function nextEventLabel(g: Game): string {
  const w = g.week;
  if (w < CALENDAR.leagueStart) return `Pretemporada · semana ${w} de ${CALENDAR.preseason[1]}`;
  const p = weekPlan(g);
  const parts = [p.league ? `Fecha ${p.league.matchday} vs. ${p.league.rival} (${p.league.home ? 'L' : 'V'})` : '', ...extras(p)].filter(Boolean);
  if (parts.length === 0) parts.push(w > CALENDAR.leagueEnd ? 'Play-offs · sin partido' : `Semana ${w} · sin partido`);
  return parts.join(' · ');
}

/** Etiqueta del botón principal fuera de la pretemporada y sin pendientes urgentes. */
export function primaryLabel(g: Game): { title: string; sub?: string } {
  const p = weekPlan(g);
  if (g.week >= CALENDAR.playoffFinal)
    return { title: 'Iniciar cierre de temporada', sub: p.playoff ? `Antes: ${p.playoff}` : 'Veredicto, contratos, cantera y resumen' };
  if (p.league) {
    const more = extras(p);
    return {
      title: `Jugar Fecha ${p.league.matchday} vs. ${p.league.rival}`,
      sub: [p.league.home ? 'De local' : 'De visitante', ...more].join(' · '),
    };
  }
  return { title: 'Avanzar semana', sub: nextEventLabel(g) };
}
