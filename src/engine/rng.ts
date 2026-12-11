/** RNG determinístico Mulberry32. El estado vive dentro de Game (serializable). */
export interface RngState {
  s: number;
}

export function createRng(seed: number): RngState {
  return { s: seed >>> 0 };
}

/** Número en [0, 1). Avanza el estado. */
export function next(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Entero en [a, b], ambos incluidos. */
export function int(r: RngState, a: number, b: number): number {
  return a + Math.floor(next(r) * (b - a + 1));
}

/** Real en [a, b). */
export function range(r: RngState, a: number, b: number): number {
  return a + next(r) * (b - a);
}

export function chance(r: RngState, p: number): boolean {
  return next(r) < p;
}

export function pick<T>(r: RngState, arr: readonly T[]): T {
  if (arr.length === 0) throw new Error('pick: array vacío');
  return arr[Math.floor(next(r) * arr.length)] as T;
}

export function shuffle<T>(r: RngState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next(r) * (i + 1));
    const t = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = t;
  }
  return arr;
}

/** Poisson por el método de Knuth (lambda acotado por el motor a <= 4.5). */
export function poisson(r: RngState, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= next(r);
  } while (p > L && k < 30);
  return k - 1;
}

/** Normal estándar (Box-Muller). */
export function normal(r: RngState): number {
  const u = Math.max(next(r), 1e-12);
  const v = next(r);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function weighted<T>(r: RngState, items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = next(r) * total;
  for (const [v, w] of items) {
    x -= w;
    if (x < 0) return v;
  }
  const last = items[items.length - 1];
  if (!last) throw new Error('weighted: lista vacía');
  return last[0];
}

/** Hash simple (FNV-1a) para derivar semillas. */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
