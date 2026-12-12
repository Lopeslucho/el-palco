/** Fase 3: sub-semillas aisladas de la capa de alma. Nunca consumen `g.rng`. */
import { createRng, hashSeed, type RngState } from './rng';
import type { Game } from './types';

export function soulRng(g: Game, tag: string): RngState {
  return createRng(hashSeed(g.seed, g.season, g.week, 'alma', tag));
}
