/**
 * Cansancio por jugador (todos los clubes por igual): cuentas puras sobre `Player.load`. Nada usa azar.
 * El pedido de rotación y la alineación de Copa están en `rotation.ts`.
 */
import { LOAD } from './tiers.config';
import type { Club, Player, Rotation } from './types';

export const loadOf = (p: Pick<Player, 'load'>): number => p.load ?? 0;

const ramp = (x: number, from: number, to: number): number => Math.max(0, Math.min(1, (x - from) / (to - from)));
const tenth = (x: number): number => Math.round(x * 10) / 10;

/** OVR efectivo que resta el cansancio (0 hasta `LOAD.free`). */
export const loadPenalty = (p: Pick<Player, 'load'>): number => tenth(LOAD.maxPenalty * ramp(loadOf(p), LOAD.free, LOAD.full));

/** Cansancio que suma jugar un partido. */
export function loadGain(p: Pick<Player, 'age' | 'pos'>): number {
  const age = LOAD.ageGain.find(([max]) => p.age <= max) ?? (LOAD.ageGain[LOAD.ageGain.length - 1] as readonly [number, number]);
  return LOAD.matchGain * age[1] * (p.pos === 'POR' ? LOAD.keeperGain : 1);
}

function setLoad(p: Player, v: number): void {
  const x = tenth(Math.min(LOAD.max, v));
  if (x >= 1) p.load = x;
  else delete p.load;
}

export const addMatchLoad = (p: Player): void => setLoad(p, loadOf(p) + loadGain(p));

/** Parte del cansancio que queda tras una semana: menos con centro de entrenamiento. */
export function loadRetention(club: Club): number {
  const table = LOAD.trainingRecovery;
  const level = Math.max(0, Math.floor(club.stadium.training?.level ?? 0));
  return LOAD.retention - (table[Math.min(level, table.length - 1)] ?? 0);
}

export const recoverLoad = (p: Player, retention: number): void => setLoad(p, loadOf(p) * retention);

/** Multiplicador (≥ 1) del riesgo de lesión por el cansancio con el que se juega. */
export const loadInjuryFactor = (p: Pick<Player, 'load'>): number => 1 + LOAD.injury.k * ramp(loadOf(p), LOAD.injury.from, LOAD.max);

/** Multiplicador del riesgo de lesión por el pedido de rotación del club (la IA no lo cambia: 1). */
export const rotationInjuryFactor = (c: Pick<Club, 'rotation'>): number => LOAD.rotation.options[c.rotation ?? LOAD.rotation.default].injury;

/** Cuánto «descuenta» el DT a un jugador al elegir el once, según el pedido de rotación (no cambia su rendimiento). */
export function restConcern(p: Pick<Player, 'load'>, rotation: Rotation): number {
  const r = LOAD.rotation.options[rotation];
  return Math.min(r.restCap, r.restK * Math.max(0, loadOf(p) - r.restFrom));
}
