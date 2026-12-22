/**
 * Titulares de la semana (puro, de UI: el motor no sabe nada de esto). Compara el estado antes (`prev`) y después
 * (`next`) de avanzar y arma, como mucho, 4 titulares con prioridad: alerta de caja (solo cuando aparece o empeora),
 * resultado del partido, hito, lesión de un titular y fichaje o venta. Lo que sobra se agrupa en una sola tarjeta
 * «Otras novedades (N)». Una semana sin novedades devuelve una lista vacía: no cuesta ningún toque extra.
 */
import { usualXI, getSolvencyForecast, soldOutInfo, userClub, type Crest, type Game, type SolvencyLevel, type WeekReport } from '../../engine';
import { fmtExact } from '../match/money';
import { liveGames, type LiveGame } from '../match/liveModel';

export type HeadlineKind = 'caja' | 'resultado' | 'hito' | 'lesion' | 'fichaje' | 'otras';
export type HeadlineTone = 'good' | 'bad' | 'warn' | 'info' | 'neutral';

export interface HeadlineTeam {
  name: string;
  crest: Crest;
  isUser: boolean;
}

/** Figura grande de la tarjeta: marcador con escudos o una cifra / palabra. */
export type HeadlineFigure =
  | { type: 'score'; home: HeadlineTeam; away: HeadlineTeam; hg: number; ag: number; pens: { home: number; away: number } | null }
  | { type: 'text'; text: string; tone?: HeadlineTone };

export interface Headline {
  key: string;
  kind: HeadlineKind;
  tone: HeadlineTone;
  /** Rótulo chico arriba («Liga · Fecha 12», «Alerta de caja»). */
  eyebrow: string;
  figure: HeadlineFigure | null;
  title: string;
  /** Una línea de contexto. */
  context?: string;
  /** Solo «Otras novedades»: las líneas agrupadas. */
  items?: string[];
  /** La pantalla ofrece las medidas de rescate (botón «Ver medidas de rescate»). */
  rescue?: boolean;
  /** Noticias del motor que este titular ya cuenta (no vuelven a salir en «Otras novedades»). */
  covers?: string[];
}

/** Tope de titulares por semana (sin contar la tarjeta «Otras novedades»). */
export const MAX_HEADLINES = 4;

const LEVEL_RANK: Record<SolvencyLevel, number> = { ok: 0, amarillo: 1, rojo: 2 };

/** ¿La alerta de caja aparece o empeora entre las dos fotos? (nunca por seguir igual). */
export function cashAlertChanged(prev: Game, next: Game): boolean {
  const a = getSolvencyForecast(prev);
  const b = getSolvencyForecast(next);
  if (LEVEL_RANK[b.level] > LEVEL_RANK[a.level]) return true;
  return a.adminWeeksLeft === null && b.adminWeeksLeft !== null;
}

const weeksWord = (n: number): string => `${n} ${n === 1 ? 'semana' : 'semanas'}`;

function cashHeadline(prev: Game, next: Game): Headline | null {
  if (!cashAlertChanged(prev, next)) return null;
  const f = getSolvencyForecast(next);
  const admin = f.adminWeeksLeft;
  const tone: HeadlineTone = f.level === 'rojo' ? 'bad' : 'warn';
  const text = admin !== null ? weeksWord(admin) : f.weeksToCap !== null ? weeksWord(f.weeksToCap) : fmtExact(f.minBalance);
  return {
    key: `caja-${next.season}-${next.week}`,
    kind: 'caja',
    tone,
    eyebrow: 'Alerta de caja',
    figure: { type: 'text', text, tone },
    title: admin !== null ? 'Alerta de administración' : f.level === 'rojo' ? 'Riesgo de quiebra' : 'La caja se achica',
    context: f.summary || undefined,
    rescue: true,
  };
}

/** Líneas de taquilla de un partido de local: hinchas (y taquilla), entradas agotadas y los que quedaron afuera. */
export function gateParts(lg: Pick<LiveGame, 'attendance' | 'capacity' | 'demand' | 'gate'>): string[] {
  if (lg.attendance === null) return [];
  const parts = [`${lg.attendance.toLocaleString('es-AR')} hinchas${typeof lg.gate === 'number' ? ` · taquilla ${fmtExact(lg.gate)}` : ''}`];
  const so = soldOutInfo({ attendance: lg.attendance, capacity: lg.capacity, demand: lg.demand });
  if (so.soldOut) parts.push(so.turnedAway > 0 ? `entradas agotadas · ${so.turnedAway.toLocaleString('es-AR')} afuera` : 'entradas agotadas');
  return parts;
}

const teamOf = (s: LiveGame['home']): HeadlineTeam => ({ name: s.name, crest: s.crest, isUser: s.isUser });

function resultHeadline(lg: LiveGame): Headline {
  const mine = lg.userSide;
  const my = mine === 'home' ? lg.hg : lg.ag;
  const their = mine === 'home' ? lg.ag : lg.hg;
  const rival = mine === 'home' ? lg.away : lg.home;
  const won = lg.winner ? lg.winner === mine : my > their;
  const drew = !lg.winner && my === their;
  const tone: HeadlineTone = drew ? 'neutral' : won ? 'good' : 'bad';
  const parts: string[] = [];
  if (lg.pens) parts.push(`Penales ${mine === 'home' ? lg.pens.home : lg.pens.away}–${mine === 'home' ? lg.pens.away : lg.pens.home}`);
  // Taquilla del partido de local: asistencia, la taquilla (`gate`, si el resultado la trae) y los que quedaron afuera.
  if (lg.attendance !== null && mine === 'home' && !lg.neutral) parts.push(...gateParts(lg));
  return {
    key: `res-${lg.key}`,
    kind: 'resultado',
    tone,
    eyebrow: lg.short,
    figure: { type: 'score', home: teamOf(lg.home), away: teamOf(lg.away), hg: lg.hg, ag: lg.ag, pens: lg.pens },
    title: `${drew ? 'Empate con' : won ? 'Victoria ante' : 'Derrota ante'} ${rival.name}`,
    context: parts.length > 0 ? parts.join(' · ') : undefined,
    covers: [],
  };
}

const MATCH_NEWS = /^(Copa Nacional ·|Copa Continental ·|Play-off|CLÁSICO)/;

function hito(key: string, tone: HeadlineTone, eyebrow: string, word: string, title: string, context?: string, covers: string[] = []): Headline {
  return { key, kind: 'hito', tone, eyebrow, figure: { type: 'text', text: word, tone }, title, context, covers };
}

/** Hitos del usuario: copa (título o eliminación), continental, ascenso, descenso, hazaña y fin de temporada. */
function milestones(prev: Game, next: Game, report: WeekReport, fresh: string[]): Headline[] {
  const out: Headline[] = [];
  const me = next.userId;
  const name = userClub(next).name;
  if (next.cup.winner === me && prev.cup.winner !== me) out.push(hito('hito-copa', 'good', 'Copa Nacional', 'CAMPEONES', 'Ganamos la Copa Nacional', 'La hinchada lo festeja.'));
  else if (prev.cup.alive.includes(me) && !next.cup.alive.includes(me)) {
    const by = next.cup.eliminated[me];
    out.push(hito('hito-copa-out', 'bad', 'Copa Nacional', 'ELIMINADOS', 'Quedamos fuera de la Copa', by && next.clubs[by] ? `Nos eliminó ${next.clubs[by]!.name}.` : undefined));
  }
  const tie = report.continental;
  if (tie && tie.clubId === me && !tie.won) out.push(hito('hito-cont-out', 'bad', 'Copa Continental', 'ELIMINADOS', 'Quedamos fuera de la Continental', `Cayó ante ${tie.rival}.`));
  for (const t of fresh) {
    if (/^¡Ascenso!/.test(t)) out.push(hito('hito-asc', 'good', 'Ascenso', 'ASCENSO', t.replace(/^¡Ascenso!\s*/, ''), undefined, [t]));
    else if (/^Descenso/.test(t)) out.push(hito('hito-desc', 'bad', 'Descenso', 'DESCENSO', t.replace(/^Descenso:\s*/, ''), undefined, [t]));
    else if (/^HAZAÑA/.test(t)) out.push(hito('hito-hazana', 'good', 'Hazaña de copa', 'HAZAÑA', t.replace(/^HAZAÑA DE COPA:\s*/, ''), undefined, [t]));
    else if (/^Fin de la temporada/.test(t) && t.includes(name)) out.push(hito('hito-fin', 'info', 'Fin de la temporada', 'FIN', t.replace(/^Fin de la temporada \d+:\s*/, ''), undefined, [t]));
  }
  return out;
}

/** Lesión de un titular (del XI antes de jugar): una tarjeta por titular. */
function injuries(prev: Game, next: Game, fresh: string[]): Headline[] {
  const before = userClub(prev);
  const xi = new Set(usualXI(before).flatMap((s) => (s.player ? [s.player.id] : [])));
  const out: Headline[] = [];
  for (const p of userClub(next).squad) {
    const was = before.squad.find((x) => x.id === p.id);
    if (p.injury > 0 && (!was || was.injury <= 0) && xi.has(p.id))
      out.push({
        key: `lesion-${p.id}`,
        kind: 'lesion',
        tone: 'warn',
        eyebrow: 'Lesión de un titular',
        figure: { type: 'text', text: `${p.injury} sem`, tone: 'warn' },
        title: p.name,
        context: `${p.pos} · OVR ${p.ovr} · no juega ni va al banco.`,
        covers: fresh.filter((t) => t.startsWith(`${p.name} se lesionó`)),
      });
  }
  return out;
}

/** Fichajes cerrados y ventas, leídos de las noticias nuevas. */
function deals(fresh: string[]): Headline[] {
  return fresh
    .filter((t) => /^(Vendiste a|Cediste a|Fichaste a|Contrataste a)/.test(t))
    .map((t, i) => ({
      key: `trato-${i}`,
      kind: 'fichaje' as const,
      tone: 'info' as const,
      eyebrow: /^Vendiste/.test(t) ? 'Venta cerrada' : 'Fichaje cerrado',
      figure: null,
      title: t.replace(/\.$/, ''),
      covers: [t],
    }));
}

/** Noticias que no existían antes de avanzar (las del informe y las que sumó el motor), sin repetir. */
function freshNews(prev: Game, next: Game, report: WeekReport): string[] {
  return [...new Set([...report.news, ...next.news.slice(prev.news.length).map((n) => n.text)])];
}

/** Hasta 4 titulares con prioridad (caja, resultado, hito, lesión, fichaje) y, si sobra algo, «Otras novedades (N)». */
export function weekHeadlines(prev: Game, next: Game, report: WeekReport): Headline[] {
  const fresh = freshNews(prev, next, report);
  const cash = cashHeadline(prev, next);
  const results = liveGames(next, report).map(resultHeadline);
  const ranked = [...(cash ? [cash] : []), ...results, ...milestones(prev, next, report, fresh), ...injuries(prev, next, fresh), ...deals(fresh)];
  const shown = ranked.slice(0, MAX_HEADLINES);
  const covered = new Set(shown.flatMap((h) => h.covers ?? []));
  // El texto del partido (copa, clásico, play-off) ya lo cuenta la tarjeta del resultado.
  const rest = fresh.filter((t) => !covered.has(t) && !(results.length > 0 && shown.some((h) => h.kind === 'resultado') && MATCH_NEWS.test(t)));
  if (rest.length > 0)
    shown.push({
      key: `otras-${next.season}-${next.week}`,
      kind: 'otras',
      tone: 'neutral',
      eyebrow: 'Novedades',
      figure: { type: 'text', text: String(rest.length) },
      title: `Otras novedades (${rest.length})`,
      items: rest,
    });
  return shown;
}
