import type { Club, Decision, Game, Manager, TableRow, Tier } from './types';

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * Cambia la confianza del DT (0–100). Los deltas negativos se multiplican por su paciencia (`patience ?? 1`: un
 * Exigente se enoja más, un Paciente menos); los positivos no. Único punto de entrada para todo evento que mueva la
 * confianza (partidos, vetos, cesiones de titulares, dilemas, cierre). Devuelve el delta realmente aplicado
 * (antes del límite 0–100).
 */
export function applyManagerConfidence(m: Pick<Manager, 'confidence' | 'patience'>, delta: number): number {
  const d = delta < 0 ? delta * (m.patience ?? 1) : delta;
  m.confidence = clamp(m.confidence + d, 0, 100);
  return d;
}

/** Formato de dinero en libras, estilo rioplatense (texto plano). */
export function fmtMoney(v: number): string {
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${sign}£${(a / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: a >= 10_000_000 ? 1 : 2 })} M`;
  if (a >= 10_000) return `${sign}£${Math.round(a / 1_000).toLocaleString('es-AR')} mil`;
  return `${sign}£${Math.round(a).toLocaleString('es-AR')}`;
}

export const fmtWeekly = (v: number): string => `${fmtMoney(v)}/sem`;

/**
 * Número con decimales en formato rioplatense: coma decimal y punto de miles (40,6 · 1.234,5), con signo «−».
 * Único helper para mostrar decimales (OVR, multiplicadores, deltas) en textos del motor y en la UI.
 */
export function fmtDecimal(v: number, digits = 1): string {
  const f = 10 ** digits;
  const r = Math.round(Math.abs(v) * f) / f;
  const sign = v < 0 && r > 0 ? '−' : '';
  return `${sign}${r.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** Monto exacto en libras (Fase 3: montos de dilemas y decisiones). */
export function fmtExact(v: number): string {
  const sign = v < 0 ? '−' : '';
  return `${sign}£${Math.round(Math.abs(v)).toLocaleString('es-AR')}`;
}

export const fmtExactWeekly = (v: number): string => `${fmtExact(v)}/sem`;

/** Partidos de liga seguidos sin ganar al cierre de `Club.form` (máx. 5, su memoria). Dilemas y furor de la tribuna. */
export function winlessRun(c: Club): number {
  let n = 0;
  for (let i = c.form.length - 1; i >= 0 && c.form[i] !== 'G'; i--) n++;
  return n;
}

/** Victorias de liga seguidas al cierre de `Club.form` (máx. 5). Dilemas y furor de la tribuna. */
export function winStreak(c: Club): number {
  let n = 0;
  for (let i = c.form.length - 1; i >= 0 && c.form[i] === 'G'; i--) n++;
  return n;
}

export function userClub(g: Game): Club {
  const c = g.clubs[g.userId];
  if (!c) throw new Error('Club del usuario inexistente');
  return c;
}

export function club(g: Game, id: string): Club {
  const c = g.clubs[id];
  if (!c) throw new Error(`Club inexistente: ${id}`);
  return c;
}

export function addNews(g: Game, text: string): void {
  g.news.push({ season: g.season, week: g.week, text });
  if (g.news.length > 120) g.news.splice(0, g.news.length - 120);
}

export type NewDecision = Decision extends infer D ? (D extends unknown ? Omit<D, 'id'> : never) : never;

export function addDecision(g: Game, d: NewDecision): Decision {
  const full = { ...d, id: g.nextId++ } as Decision;
  g.decisions.push(full);
  return full;
}

/**
 * Auditoría F6 · A4: quita de Pendientes lo que habla de un jugador que ya no está disponible (cedido o rescindido):
 * ofertas por él, su renovación y la sugerencia de salida del DT. Devuelve cuántas quitó.
 */
export function dropPlayerDecisions(g: Game, playerId: number): number {
  const before = g.decisions.length;
  g.decisions = g.decisions.filter((d) => !((d.kind === 'bid' && d.bid.playerId === playerId) || (d.kind === 'renewal' && d.playerId === playerId) || (d.kind === 'exitSuggestion' && d.playerId === playerId)));
  return before - g.decisions.length;
}

/** Suma un resultado a dos filas de tabla (PJ, G/E/P, GF, GC y PTS). */
export function addResult(H: TableRow, A: TableRow, hg: number, ag: number): void {
  H.p++;
  A.p++;
  H.gf += hg;
  H.ga += ag;
  A.gf += ag;
  A.ga += hg;
  if (hg > ag) {
    H.w++;
    A.l++;
    H.pts += 3;
  } else if (hg < ag) {
    A.w++;
    H.l++;
    A.pts += 3;
  } else {
    H.d++;
    A.d++;
    H.pts++;
    A.pts++;
  }
}

export function sortTable(rows: TableRow[], g?: Game): TableRow[] {
  return rows.sort(
    (a, b) =>
      b.pts - a.pts ||
      b.gf - b.ga - (a.gf - a.ga) ||
      b.gf - a.gf ||
      (g ? (g.clubs[a.id]?.name ?? '').localeCompare(g.clubs[b.id]?.name ?? '') : a.id.localeCompare(b.id)),
  );
}

export function standings(g: Game, tier: Tier): TableRow[] {
  return sortTable(Object.values(g.tables[tier]), g);
}

export function positionOf(g: Game, id: string): number {
  const c = club(g, id);
  return standings(g, c.tier).findIndex((r) => r.id === id) + 1;
}

/** Puesto en la tabla como ordinal rioplatense: 1 → "1.º", 3 → "3.º". */
export const fmtOrdinal = (n: number): string => `${n}.º`;
