import type { Club, Decision, Game, TableRow, Tier } from './types';

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Formato de dinero en libras, estilo rioplatense (texto plano). */
export function fmtMoney(v: number): string {
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${sign}£${(a / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: a >= 10_000_000 ? 1 : 2 })} M`;
  if (a >= 10_000) return `${sign}£${Math.round(a / 1_000).toLocaleString('es-AR')} mil`;
  return `${sign}£${Math.round(a).toLocaleString('es-AR')}`;
}

export const fmtWeekly = (v: number): string => `${fmtMoney(v)}/sem`;

/** Monto exacto en libras (Fase 3: montos de dilemas y decisiones). */
export function fmtExact(v: number): string {
  const sign = v < 0 ? '−' : '';
  return `${sign}£${Math.round(Math.abs(v)).toLocaleString('es-AR')}`;
}

export const fmtExactWeekly = (v: number): string => `${fmtExact(v)}/sem`;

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
