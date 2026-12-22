/**
 * Lógica pura de la casilla «Pendientes / Agenda» de Club (sin React): con algo por resolver manda Pendientes; sin nada,
 * la casilla abre la agenda de la semana. La agenda es opcional: nunca lleva insignia, aviso ni tono de urgencia.
 */
import { getAgenda, type AgendaId, type Game } from '../../engine';
import { flowItems } from '../decisions/flow';

/** Lo hecho esta semana, en el tono de la casilla. */
export const AGENDA_DONE: Record<AgendaId, string> = {
  entreno: 'Fuiste al entrenamiento',
  capitan: 'Hablaste con el capitán',
  dt: 'Te reuniste con el DT',
  nota: 'Diste una nota optimista',
  bajar: 'Bajaste las expectativas',
  sponsor: 'Cenaste con el sponsor',
  escuela: 'Visitaste una escuela',
  juveniles: 'Viste a los juveniles',
  gastos: 'Revisaste los gastos',
  entradas: 'Regalaste entradas',
  descontento: 'Charlaste con un jugador',
  informe: 'Pediste un informe',
};

export interface ThirdTile {
  title: 'Pendientes' | 'Agenda';
  value: string;
  sub: string;
  tone?: 'good' | 'warn' | 'bad';
  badge: number;
  /** Qué abre al tocarla (null: deshabilitada). */
  opens: 'flow' | 'agenda' | null;
}

export function thirdTile(game: Game): ThirdTile {
  const pending = flowItems(game);
  if (pending.length > 0) {
    const urgent = pending.filter((p) => p.weeksLeft !== null && p.weeksLeft <= 1).length;
    return {
      title: 'Pendientes',
      value: `${pending.length} por resolver`,
      sub: urgent > 0 ? `${urgent} vence${urgent === 1 ? '' : 'n'} esta semana` : 'Resolver uno por uno',
      tone: urgent > 0 ? 'bad' : 'warn',
      badge: pending.length,
      opens: 'flow',
    };
  }
  const agenda = getAgenda(game);
  // Lo hecho suele ocupar dos renglones: el subtítulo va si falta saber cómo sale la apuesta o si entra en uno solo.
  if (agenda.done) {
    const value = AGENDA_DONE[agenda.done.id];
    return { title: 'Agenda', value, sub: agenda.done.pending ? 'Se define al jugar' : value.length <= 18 ? 'Hecho esta semana' : '', badge: 0, opens: 'agenda' };
  }
  if (agenda.available) {
    const n = agenda.options.filter((o) => o.available).length;
    return { title: 'Agenda', value: n === 1 ? '1 jugada' : `Elegí 1 de ${n}`, sub: 'Es opcional', badge: 0, opens: 'agenda' };
  }
  return { title: 'Pendientes', value: 'Al día', sub: 'Nada que decidir', tone: 'good', badge: 0, opens: null };
}
