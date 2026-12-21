/**
 * Primer DT de la carrera (Día 0, sin prima): 5 candidatos con un dilema real de costo y beneficio.
 * - Austero: un escalón por debajo en C/M/S, sueldo más bajo y más paciencia.
 * - Equilibrado: exactamente el DT por defecto de la partida (mismo nombre, atributos y sueldo estándar).
 * - Exigente: un escalón por encima, sueldo notablemente más alto y menos paciencia.
 * - Formador (más opciones): joven, con coaching fuerte, poco ojo para fichar y mucho techo; nivel algo menor y sueldo bajo.
 * - Veterano (más opciones): mayor, con la confianza alta de entrada y muy paciente; casi sin techo y buen manejo del grupo.
 * Puro y determinístico: los cuatro distintos del Equilibrado salen de una semilla propia (partida + club); no consume `g.rng`.
 */
import { managerWage, stdManagerWage } from './economy';
import { personName } from './players';
import { createRng, hashSeed, int, pick, range } from './rng';
import { createCareer, type CareerOptions } from './season';
import { MANAGER, type Tier } from './tiers.config';
import type { Game, Manager, Style } from './types';
import { userClub } from './util';

export type InitialManagerProfile = 'Austero' | 'Equilibrado' | 'Exigente' | 'Formador' | 'Veterano';

export interface InitialManagerCandidate {
  profile: InitialManagerProfile;
  manager: Manager;
  /** Sueldo semanal exacto (£/sem). */
  wage: number;
  /** Diferencia semanal contra el sueldo estándar de la división (negativa = ahorro). */
  wageDelta: number;
  /** Nivel: promedio de coaching, manejo de grupo y scouting. */
  rating: number;
}

export const INITIAL_MANAGER_PROFILES: readonly InitialManagerProfile[] = ['Austero', 'Equilibrado', 'Exigente', 'Formador', 'Veterano'];
/** Una línea de trade-off por perfil (paciencia y sueldo), sin números: la UI la muestra tal cual. */
export const INITIAL_MANAGER_TRADE_OFF: Record<InitialManagerProfile, string> = {
  Austero: 'Paciente: aguanta las malas rachas.',
  Equilibrado: 'Paciencia normal de la división.',
  Exigente: 'Impaciente: pierde la confianza rápido.',
  Formador: 'Paciencia normal y sueldo bajo: forma juveniles, ficha poco.',
  Veterano: 'Muy paciente y confiado; sueldo casi estándar, sin techo.',
};
const STYLES: readonly Style[] = ['Posesión', 'Mixto', 'Directo'];

export const managerRating = (m: Pick<Manager, 'C' | 'M' | 'S'>): number => Math.round((m.C + m.M + m.S) / 3);

const clampAttr = (v: number): number => Math.max(1, Math.min(99, Math.round(v)));

/** Variante un escalón por debajo o por encima del DT base, con nombre, edad y estilo propios. */
function variant(base: Manager, profile: InitialManagerProfile, seed: number): Manager {
  const cfg = MANAGER.initial[profile];
  const rng = createRng(hashSeed(seed, 'dt-inicial', profile));
  const shift = (v: number) => clampAttr(v + cfg.step + range(rng, -2, 2));
  let C = shift(base.C);
  let M = shift(base.M);
  let S = shift(base.S);
  // El escalón manda: si un tope (1 o 99) borra la diferencia, se corre el atributo con más lugar.
  const want = managerRating(base) + Math.sign(cfg.step) * 3;
  for (let i = 0; i < 12 && (cfg.step > 0 ? managerRating({ C, M, S }) < want : managerRating({ C, M, S }) > want); i++) {
    const d = Math.sign(cfg.step);
    if (clampAttr(C + d) !== C) C += d;
    else if (clampAttr(M + d) !== M) M += d;
    else if (clampAttr(S + d) !== S) S += d;
    else break;
  }
  // Más opciones: los perfiles nuevos reparten el nivel con un sesgo fijo entre C / M / S (suma 0): coaching fuerte y poco ojo, o buen grupo.
  if (cfg.skew.some((k) => k !== 0)) {
    const mean = (C + M + S) / 3;
    C = clampAttr(mean + cfg.skew[0]);
    M = clampAttr(mean + cfg.skew[1]);
    S = clampAttr(mean + cfg.skew[2]);
  }
  return {
    name: personName(rng),
    age: int(rng, cfg.age[0], cfg.age[1]),
    C,
    M,
    S,
    pot: Math.min(99, Math.max(C, M, S) + int(rng, cfg.potMargin[0], cfg.potMargin[1])),
    style: pick(rng, STYLES),
    confidence: cfg.confidence,
    lastCourseSeason: 0,
    styleAdaptLeft: 0,
    years: MANAGER.contractYears,
    wageFactor: cfg.wage,
    patience: cfg.patience,
  };
}

function candidate(profile: InitialManagerProfile, manager: Manager, tier: Tier): InitialManagerCandidate {
  const wage = managerWage({ tier, manager } as Parameters<typeof managerWage>[0]);
  return { profile, manager, wage, wageDelta: wage - stdManagerWage(tier), rating: managerRating(manager) };
}

/** Los 5 candidatos a partir de la partida ya creada (sin `initialManager`): el Equilibrado es su DT. */
export function initialManagerCandidatesOf(g: Game): InitialManagerCandidate[] {
  const u = userClub(g);
  const base = JSON.parse(JSON.stringify(u.manager)) as Manager;
  const seed = hashSeed(g.seed, u.id);
  return INITIAL_MANAGER_PROFILES.map((p) => candidate(p, p === 'Equilibrado' ? base : variant(base, p, seed), u.tier));
}

/** Los 5 candidatos para esas opciones de carrera (misma división, semilla y club). Puro. */
export function getInitialManagerCandidates(opts: CareerOptions): InitialManagerCandidate[] {
  const { initialManager: _ignored, ...rest } = opts;
  return initialManagerCandidatesOf(createCareer(rest));
}
