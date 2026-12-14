/**
 * Avanzar el juego desde el botón fijo: juega o avanza la semana (siempre en modo manual: el humano decide el
 * cierre) o salta la pretemporada, y devuelve lo que la UI necesita para armar la cola de pantallas: el informe,
 * los titulares nuevos y cuántas decisiones quedaron. Sin React: solo `act` sobre una copia del estado.
 */
import { advanceWeek, skipToMatchday1, type Game, type SkipStop, type WeekReport } from '../../engine';
import { flowItems } from '../decisions/flow';
import { hasUserMatch } from '../match/liveModel';
import { weekHeadlines, type Headline } from '../sequence/headlines';
import type { Act } from '../kit';

export interface AdvanceOutcome {
  report: WeekReport | null;
  /** El informe trae un partido del usuario (se muestra el partido en vivo antes de la cola). */
  match: boolean;
  headlines: Headline[];
  pending: number;
  closing: boolean;
  over: boolean;
  /** La semana no se jugó: falta una decisión obligatoria (motivo). */
  blocked?: string;
  /** Solo en el salto de pretemporada: dónde se frenó y cuántas semanas avanzó. */
  stop?: SkipStop;
  weeks?: number;
  week?: number;
}

const STOP_TEXT: Record<Exclude<SkipStop, null>, string> = {
  budget: 'Falta el presupuesto de la ventana',
  proposal: 'El DT pidió refuerzos',
  bid: 'Llegó una oferta',
  admin: 'Alerta de administración',
  manager: 'Hay que elegir DT',
  closing: 'Terminó la temporada',
  gameOver: 'La partida terminó',
};

/** Aviso del salto de pretemporada según dónde se frenó. */
export function skipMessage(stop: SkipStop, weeks: number, week: number): string {
  if (stop === null) return 'Llegamos a la fecha 1.';
  const where = weeks > 0 ? ` (avanzamos ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}; estamos en la semana ${week})` : '';
  return `${STOP_TEXT[stop]}${where}.`;
}

/** Juega o avanza una semana. */
export function runAdvance(game: Game, act: Act): AdvanceOutcome | undefined {
  return act((g): AdvanceOutcome => {
    const report = advanceWeek(g);
    const over = g.gameOver !== null;
    const closing = g.closing !== null;
    const blocked = report.blocked;
    return {
      report,
      match: !blocked && hasUserMatch(report, game.userId),
      headlines: blocked || over || closing ? [] : weekHeadlines(game, g, report),
      pending: flowItems(g).length,
      closing,
      over,
      blocked,
    };
  });
}

/** Salta la pretemporada hasta la Fecha 1 (o hasta lo primero que pide decisión). */
export function runSkip(game: Game, act: Act): AdvanceOutcome | undefined {
  return act((g): AdvanceOutcome => {
    const r = skipToMatchday1(g);
    const last = r.reports[r.reports.length - 1] ?? null;
    const over = g.gameOver !== null;
    const closing = g.closing !== null;
    // Informe sintético: las novedades de las semanas saltadas salen de las noticias nuevas del estado.
    const synthetic: WeekReport = { season: g.season, week: g.week, matches: [], news: [], income: 0, expense: 0 };
    return {
      report: last,
      match: false,
      headlines: over || closing ? [] : weekHeadlines(game, g, synthetic),
      pending: flowItems(g).length,
      closing,
      over,
      stop: r.stoppedBy,
      weeks: r.reports.length,
      week: g.week,
    };
  });
}
