import { CALENDAR, type Tier } from './tiers.config';
import type { Club, Game, LedgerKey, Player } from './types';

export type DilemmaBand = 'N6–N5' | 'N4–N3' | 'N2–N1' | 'Transversal';

/** Rótulo de contexto de la tarjeta (Bloque 3). */
export type DilemmaCategory = 'VESTUARIO' | 'PRENSA' | 'DIRECCIÓN TÉCNICA' | 'INSTITUCIONAL';

/** Estado de ánimo del club en el momento: de él depende qué dilemas pueden aparecer. */
export type DilemmaMood = 'exito' | 'crisis' | 'neutral';

/** Id de una opción (4 o 5 por dilema). */
export type DilemmaOptionId = 'A' | 'B' | 'C' | 'D' | 'E';

/** Jugador que protagoniza el dilema. */
export type Needs = 'starter' | 'key' | 'captain' | 'youth' | 'veteran' | 'substitute' | 'keeper';

export interface DilemmaEffects {
  approval?: number;
  /** Confianza del DT. */
  confidence?: number;
  /** Moral de todo el plantel. */
  squadMorale?: number;
  /** Moral del protagonista. */
  playerMorale?: number;
  /** Desgaste físico del plantel (escala del motor: 0 a 2.5). */
  fatigue?: number;
  /** Semanas sin el protagonista. */
  playerOut?: number;
  /** Riesgo de lesión del protagonista ahora: [probabilidad, semanas]. */
  injuryRisk?: readonly [number, number];
  /** Riesgo de lesión larga después del próximo partido (infiltración): [probabilidad, semanas]. */
  injuryAfterMatch?: readonly [number, number];
  /** Riesgo de quedarse afuera (sanción): [probabilidad, semanas]. */
  outRisk?: readonly [number, number];
  /** Aumento de sueldo del protagonista (fracción). */
  wageRaise?: number;
  /** Extiende un año el contrato del protagonista. */
  extendYear?: boolean;
  /** Probabilidad de que el protagonista pida irse. */
  wantsOutChance?: number;
  /** Suba permanente del consumo por espectador. */
  consumption?: number;
  /** Riesgo de protesta: [probabilidad, golpe de aprobación]. */
  protest?: readonly [number, number];
  /** Costo extra posible: [probabilidad, fracción del ingreso anual]. */
  costRisk?: readonly [number, number];
  reputation?: number;
  /** Ultimátum: el presidente respalda al DT (penalización si lo despide pronto). */
  backManager?: boolean;
  /** Cambio del césped (fracción de estado, 0–1): positivo mejora (tope de una resiembra), negativo lo gasta (piso del césped). */
  pitch?: number;
  /** Bloque 5 · Fase 4: frena el robo del DT por el resto de la temporada (blindaje real, no solo confianza). */
  poachBlock?: boolean;
  /** Bloque 4: venta extra de camisetas hasta el cierre de la temporada (fracción del merchandising). */
  merchBoost?: number;
}

export interface DilemmaOptionDef {
  id: DilemmaOptionId;
  label: string;
  /** Fracción del ingreso anual: positiva = gasto, negativa = ingreso. */
  cost: number;
  ledger: LedgerKey;
  tags: readonly string[];
  effects: DilemmaEffects;
  /** Bloque 5 · Fase 4 (contrato): una línea de "por qué" en texto plano (qué se gana y qué se pierde con esta opción). */
  why?: string;
}

export interface DilemmaDef {
  id: string;
  /** Rótulo de contexto que muestra la tarjeta. */
  category: DilemmaCategory;
  band: DilemmaBand;
  /** Divisiones en las que puede aparecer: de la mejor a la peor (1 = Premier, 6 = Regional). */
  tiers: readonly [Tier, Tier];
  title: string;
  /**
   * Estado de ánimo al que pertenece: 'exito' solo con el club arriba o en racha, 'crisis' solo abajo o sin ganar,
   * 'neutral' (institucional y de vestuario cotidiano) sirve en cualquier momento.
   */
  mood: DilemmaMood;
  /**
   * Situación en 1–2 líneas. Interpola {playerName}, {managerName}, {rival}, {winless}, {position} ("3.º"),
   * {streak} (victorias seguidas) e {injured} (lesionados).
   */
  text: string;
  needs?: Needs;
  /** Disparador de contexto. */
  when?: (ctx: DilemmaContext) => boolean;
  /** Solo aparece con su contexto (no sirve de relleno para completar el ritmo). */
  strict?: boolean;
  /** Dilema estricto: probabilidad de que dispare cada semana que su contexto está presente (por defecto, 1). */
  odds?: number;
  /** Opción equilibrada (la que eligen los bots headless y la que se aplica si vence). */
  balanced: DilemmaOptionId;
  /** 4 o 5 opciones (las existentes no cambian de id; las nuevas se suman al final). */
  options: readonly [DilemmaOptionDef, DilemmaOptionDef, ...DilemmaOptionDef[]];
}

export interface DilemmaContext {
  g: Game;
  club: Club;
  tier: Tier;
  week: number;
  position: number;
  winless: number;
  /** Victorias seguidas (máx. 5, la memoria de `Club.form`). */
  streak: number;
  /** Jugadores del plantel lesionados ahora. */
  injured: number;
  /** Estado del césped (0–1). */
  pitch: number;
  mood: DilemmaMood;
  player: Player | null;
}

/** Opción de dilema. `why` (≤ 90 caracteres, sin montos): qué se gana y qué se pierde, en una línea de texto plano. */
export const opt = (
  id: DilemmaOptionId,
  label: string,
  cost: number,
  ledger: LedgerKey,
  tags: readonly string[],
  effects: DilemmaEffects = {},
  why?: string,
): DilemmaOptionDef => ({ id, label, cost, ledger, tags, effects, ...(why ? { why } : {}) });

export const inLeague = (c: DilemmaContext): boolean => c.week >= CALENDAR.leagueStart && c.week <= CALENDAR.leagueEnd;

const CUP_SEMI_ROUND = 5;

export function semifinalAhead(c: DilemmaContext): boolean {
  const g = c.g;
  const cupSemi = g.cup.round === CUP_SEMI_ROUND && g.cup.alive.includes(c.club.id) && c.week < (CALENDAR.cupWeeks[CUP_SEMI_ROUND] ?? 99);
  const playoffSemi = c.tier > 1 && c.week >= CALENDAR.leagueEnd - 3 && c.position >= 3 && c.position <= 6;
  return cupSemi || playoffSemi;
}
