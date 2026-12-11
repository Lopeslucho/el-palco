import { CALENDAR } from '../../engine';

export interface WindowStatus {
  open: boolean;
  /** Ventana actual (si está abierta) o la próxima de esta temporada (null si ya no quedan). */
  window: readonly [number, number] | null;
  /** Abierta: semanas que quedan después de esta (0 = cierra esta semana). Cerrada: semanas hasta que abra. */
  weeks: number;
  summer: boolean;
}

/** Estado de la ventana de pases según CALENDAR.windows. */
export function windowStatus(week: number): WindowStatus {
  const wins = CALENDAR.windows;
  for (const w of wins) {
    if (week >= w[0] && week <= w[1]) return { open: true, window: w, weeks: w[1] - week, summer: w === wins[0] };
  }
  const next = wins.find((w) => w[0] > week) ?? null;
  return { open: false, window: next, weeks: next ? next[0] - week : 0, summer: next === wins[0] };
}
