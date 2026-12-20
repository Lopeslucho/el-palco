/**
 * Siguiente paso · historia de la temporada. Al empezar cada temporada se elige UN relato entre los que aplican al
 * club del usuario (recién ascendido, último año del ídolo, revancha, aniversario…), con una meta propia. Progresa
 * semana a semana y se resuelve una sola vez en el veredicto del cierre: cumplida → aprobación e hinchada;
 * incumplida → aprobación. Solo el club del usuario. El azar sale de `soulRng` (nunca de `g.rng`).
 */
import { hashSeed, weighted } from './rng';
import { SOUL, TIERS } from './tiers.config';
import { soulRng } from './soulRng';
import { fanCeiling } from './economy';
import { isSoldOut } from './selectors';
import type { ClosingMovement, Club, Game, MatchResult, Player, StoryId, StoryState, StoryStatus, StoryVerdict, WeekReport } from './types';
import { clamp, club as getClub, fmtOrdinal, positionOf, userClub } from './util';

const S = SOUL.story;

/** Relatos cuya meta es un puesto en la tabla (el avance es el puesto actual). */
const RANK_STORIES: readonly StoryId[] = ['ascendido', 'descendido', 'aniversario', 'objetivo'];
const isRankStory = (id: StoryId): boolean => RANK_STORIES.includes(id);

/* ------------------------------------------------------------------ */
/* Aniversario: el año de fundación sale de la semilla (sin campo)     */
/* ------------------------------------------------------------------ */
/** Año de fundación del club del usuario: derivado de `hashSeed(g.seed, 'fundacion')`; el primer aniversario redondo cae entre las temporadas 3 y 10. */
export function clubFoundedYear(g: Game): number {
  const h = hashSeed(g.seed, 'fundacion');
  const age = S.anniversaryAges[h % S.anniversaryAges.length] as number;
  const [lo, hi] = S.anniversaryFirstSeason;
  const first = lo + ((h >>> 4) % (hi - lo + 1));
  const startYear = g.year - (g.season - 1);
  return startYear + first - 1 - age;
}

/** Años que cumple el club esta temporada. */
export const clubAge = (g: Game): number => g.year - clubFoundedYear(g);

/* ------------------------------------------------------------------ */
/* Elección                                                            */
/* ------------------------------------------------------------------ */
type Candidate = Omit<StoryState, 'season' | 'progress' | 'status'>;

function starters(u: Club): Player[] {
  return u.squad.filter((p) => !p.loanFrom);
}

/** Relatos que aplican hoy al club del usuario (sin azar). Sale vacío si no aplica ninguno (queda el relato de respaldo). */
export function storyCandidates(g: Game, u: Club): Candidate[] {
  const out: Candidate[] = [];
  const last = u.lastSeason;
  if (last?.promoted) out.push({ id: 'ascendido', target: S.risenRank });
  if (last?.relegated) out.push({ id: 'descendido', target: S.relegatedChaseRank });
  const idol = starters(u)
    .filter((p) => p.isIdol && p.age >= S.idolAge)
    .sort((a, b) => b.age - a.age || a.id - b.id)[0];
  if (idol) out.push({ id: 'idolo', target: S.idolApps, playerId: idol.id, playerName: idol.name, playerAge: idol.age });
  const loss = g.soul.lastClassicLoss;
  if (loss && loss.season === g.season - 1 && g.clubs[loss.rivalId]?.tier === u.tier) out.push({ id: 'revancha', target: 1, rivalId: loss.rivalId });
  const gem = starters(u)
    .filter((p) => p.youth && p.age <= S.youthMaxAge)
    .sort((a, b) => b.ovr - a.ovr || a.id - b.id)[0];
  if (gem) out.push({ id: 'cantera', target: S.youthApps, playerId: gem.id, playerName: gem.name, playerAge: gem.age });
  const age = clubAge(g);
  if (age > 0 && age % S.anniversaryEvery === 0) out.push({ id: 'aniversario', target: S.anniversaryRank, years: age, founded: clubFoundedYear(g) });
  if (g.options.userInCup && (!last || S.cupEarlyExits.includes(last.cup) || last.cup === '—')) out.push({ id: 'copa', target: 1 });
  if (u.fanbase >= u.stadium.capacity * S.soldOutFanShare) out.push({ id: 'lleno', target: S.soldOutMatches });
  return out;
}

/** Relato de respaldo: terminar mejor que el puesto esperado (en el 1.º, igualarlo). */
function fallbackCandidate(u: Club): Candidate {
  return { id: 'objetivo', target: Math.max(1, u.expectedRank - 1) };
}

/** Elige y guarda la historia de la temporada (solo usuario; sub-semilla `soulRng`, no mueve `g.rng`). */
export function startStory(g: Game): void {
  const u = userClub(g);
  const cands = storyCandidates(g, u);
  const pickOne: Candidate = cands.length
    ? weighted(
        soulRng(g, 'historia'),
        cands.map((c) => [c, S.weights[c.id] ?? 1] as const),
      )
    : fallbackCandidate(u);
  g.soul.story = { ...pickOne, season: g.season, progress: 0, status: 'active' };
}

/* ------------------------------------------------------------------ */
/* Progreso semanal                                                    */
/* ------------------------------------------------------------------ */
/** ¿El club ya llegó a cuartos de la Copa Nacional (vivo en cuartos o más lejos, o eliminado ahí o después)? */
export function cupReachedQuarters(g: Game): boolean {
  const cup = g.cup;
  const exit = cup.eliminated[g.userId];
  if (exit !== undefined) return S.cupReachedRounds.includes(exit);
  return cup.winner === g.userId || (cup.alive.includes(g.userId) && cup.round >= S.cupQuarterRound);
}

const userWon = (m: MatchResult, uid: string): boolean => (m.home === uid ? m.hg > m.ag : m.ag > m.hg);

/** Hook mínimo de `advanceWeek`, tras los partidos de la semana: actualiza el avance de la historia (sin efectos en el juego). */
export function storyWeek(g: Game, report: WeekReport): void {
  const st = g.soul.story;
  if (!st || st.season !== g.season || st.applied || g.closing) return;
  const u = userClub(g);
  const bump = (n: number): void => {
    st.progress = Math.max(st.progress, n);
  };
  if (isRankStory(st.id)) {
    if ((g.tables[u.tier]?.[u.id]?.p ?? 0) > 0) st.progress = positionOf(g, u.id);
  } else if (st.id === 'idolo' || st.id === 'cantera') {
    const p = u.squad.find((x) => x.id === st.playerId);
    if (p) bump(p.leagueApps ?? 0);
  } else if (st.id === 'revancha') {
    const wins = report.matches.filter((m) => m.comp === 'Liga' && (m.home === st.rivalId || m.away === st.rivalId) && userWon(m, u.id)).length;
    bump(st.progress + wins);
  } else if (st.id === 'lleno') {
    bump(st.progress + report.matches.filter((m) => m.comp === 'Liga' && m.home === u.id && isSoldOut(m)).length);
  } else if (st.id === 'copa') {
    if (cupReachedQuarters(g)) bump(1);
  }
  if (!isRankStory(st.id) && st.progress >= st.target) st.status = 'met';
}

/* ------------------------------------------------------------------ */
/* Resolución (una sola vez, en el veredicto del cierre)               */
/* ------------------------------------------------------------------ */
function finalMet(g: Game, st: StoryState, position: number, promoted: boolean): boolean {
  switch (st.id) {
    case 'descendido':
      return promoted;
    case 'ascendido':
    case 'aniversario':
    case 'objetivo':
      return position > 0 && position <= st.target;
    case 'copa':
      return cupReachedQuarters(g);
    default:
      return st.progress >= st.target;
  }
}

/** Título del relato (para el veredicto, las noticias y la crónica). */
export function storyTitle(g: Game, st: StoryState): string {
  return storyTexts(st, g.clubs[st.rivalId ?? '']?.name ?? 'el rival', TIERS[userClub(g).tier].name).title;
}

/**
 * Cierra la historia: marca cumplida o incumplida y aplica el efecto UNA vez (`applied`). Devuelve el veredicto
 * (o `undefined` si no hay historia de esta temporada o ya se aplicó).
 */
export function resolveStory(g: Game, u: Club, mv: ClosingMovement | undefined): StoryVerdict | undefined {
  const st = g.soul.story;
  if (!st || st.season !== g.season || st.applied) return undefined;
  if (isRankStory(st.id) && mv) st.progress = mv.position;
  const met = finalMet(g, st, mv?.position ?? 0, mv?.promoted ?? false);
  st.status = met ? 'met' : 'missed';
  st.applied = true;
  const approval = met ? S.metApproval : S.missedApproval;
  u.approval = clamp(u.approval + approval, 0, 100);
  if (met) {
    // La hinchada sube, pero nunca por encima del techo de la división a la que va (cumplir una historia no regala estadio lleno).
    const ceiling = mv ? Math.round(fanCeiling(mv.next, u.reputation, u.stadium.comfort)) : Infinity;
    u.fanbase = Math.max(u.fanbase, Math.min(Math.round(u.fanbase * (1 + S.metFanbase)), ceiling));
  }
  const out: StoryVerdict = { id: st.id, title: storyTitle(g, st), met, approval, fanbase: met ? S.metFanbase : 0 };
  return out;
}

/* ------------------------------------------------------------------ */
/* Selector                                                            */
/* ------------------------------------------------------------------ */
export interface SeasonStoryView {
  id: StoryId;
  title: string;
  /** Relato en una o dos oraciones. */
  text: string;
  /** Meta en pocas palabras. */
  goal: string;
  /** Avance legible («3.º», «7/15»). */
  progressText: string;
  progress: number;
  target: number;
  status: StoryStatus;
  /** Va camino a cumplirla con la tabla o el conteo de hoy. */
  onTrack: boolean;
  /** Qué pasa al cerrar la temporada, con los números de `SOUL.story`. */
  reward: string;
  penalty: string;
}

function storyTexts(st: StoryState, rivalName: string, tierName = ''): { title: string; text: string; goal: string } {
  const who = st.playerName ?? 'El jugador';
  switch (st.id) {
    case 'ascendido':
      return {
        title: `Primer año en la ${tierName}`,
        text: `Es la primera temporada en la ${tierName}. La hinchada sueña, pero primero hay que sostenerse en la categoría.`,
        goal: `Terminar ${fmtOrdinal(st.target)} o mejor`,
      };
    case 'descendido':
      return {
        title: 'La vuelta a casa',
        text: 'Bajamos de categoría y la tribuna quiere volver cuanto antes a la división de arriba.',
        goal: 'Ascender',
      };
    case 'idolo':
      return {
        title: `La despedida de ${who}`,
        text: `${who} (${st.playerAge ?? '?'} años) vive su último año en el club y la tribuna quiere verlo en la cancha.`,
        goal: `Que juegue ${st.target} partidos de liga`,
      };
    case 'revancha':
      return {
        title: `Revancha ante ${rivalName}`,
        text: `El año pasado perdimos el clásico ante ${rivalName}. Este año toca cobrarse la deuda.`,
        goal: `Ganarle a ${rivalName} en la liga`,
      };
    case 'cantera':
      return {
        title: 'La joya de la casa',
        text: `${who} (${st.playerAge ?? '?'} años) viene de la cantera y el club apuesta a que sea protagonista.`,
        goal: `Que juegue ${st.target} partidos de liga`,
      };
    case 'aniversario':
      return {
        title: `${st.years ?? '?'} años de historia`,
        text: `El club cumple ${st.years ?? '?'} años (se fundó en ${st.founded ?? '?'}) y quiere festejarlos con una buena campaña.`,
        goal: `Terminar ${fmtOrdinal(st.target)} o mejor`,
      };
    case 'copa':
      return {
        title: 'Año de copa',
        text: 'La Copa Nacional se nos viene resistiendo. Este año queremos llegar lejos.',
        goal: 'Llegar a cuartos de final',
      };
    case 'lleno':
      return {
        title: 'La casa llena',
        text: 'La tribuna se entusiasma y el estadio queda chico: hay que verlo lleno.',
        goal: `Agotar las entradas en ${st.target} partidos de local`,
      };
    case 'objetivo':
      return {
        title: 'Superar lo esperado',
        text: 'Todos esperan una campaña discreta. Queremos dar la sorpresa.',
        goal: st.target === 1 ? 'Salir campeón' : `Terminar ${fmtOrdinal(st.target)} o mejor`,
      };
  }
}

/** La historia de la temporada en curso (texto, meta, avance y estado), o `null` si no hay (partida vieja o ya de otra temporada). Puro. */
export function getSeasonStory(g: Game): SeasonStoryView | null {
  const st = g.soul.story;
  if (!st || st.season !== g.season) return null;
  const u = userClub(g);
  const rival = st.rivalId ? g.clubs[st.rivalId] : undefined;
  const t = storyTexts(st, rival?.name ?? 'el rival', TIERS[u.tier].name);
  const rank = isRankStory(st.id);
  const onTrack =
    st.status === 'met' ||
    (st.id === 'descendido'
      ? st.progress > 0 && st.progress <= S.relegatedChaseRank
      : rank
        ? st.progress > 0 && st.progress <= st.target
        : st.id === 'copa'
          ? cupReachedQuarters(g) || (g.cup.alive.includes(g.userId) && g.cup.winner === null)
          : st.progress >= st.target * Math.max(0, (g.week - 4) / 38));
  const progressText = rank ? (st.progress > 0 ? fmtOrdinal(st.progress) : '—') : st.id === 'copa' ? (st.progress >= 1 ? 'Cuartos alcanzados' : 'En camino') : `${st.progress}/${st.target}`;
  return {
    id: st.id,
    ...t,
    progressText,
    progress: st.progress,
    target: st.target,
    status: st.status,
    onTrack,
    reward: `Cumplida: +${S.metApproval} de aprobación y +${(S.metFanbase * 100).toFixed(1).replace('.', ',')} % de hinchada.`,
    penalty: `Incumplida: ${String(S.missedApproval).replace('-', '−')} de aprobación.`,
  };
}

/** Nombre del rival de la historia de revancha (para textos de la crónica). */
export function storyRivalName(g: Game): string | null {
  const id = g.soul.story?.rivalId;
  return id ? getClub(g, id).name : null;
}
