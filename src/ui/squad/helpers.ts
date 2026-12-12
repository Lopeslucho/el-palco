/**
 * Ayudas de presentación del Plantel y el Mercado: textos, tonos, etiquetas cualitativas y motivos de bloqueo.
 * Sin fórmulas económicas: las cifras salen siempre de funciones del motor.
 * Paleta: texto #F5F5F7 / #A1A1AA; semáforos solo #10B981, #F59E0B, #EF4444 y #38BDF8.
 */
import {
  CALENDAR,
  MANAGER,
  MATCH,
  PLAYERS,
  TIERS,
  bestXI,
  effectiveOvr,
  fmtMoney,
  inWindow,
  isOversized,
  liquidationRange,
  loanOutCount,
  loansOut,
  weeklyWages,
  type Club,
  type Game,
  type Player,
  type Pos,
} from '../../engine';

export const POS_ORDER: readonly Pos[] = ['POR', 'DEF', 'MED', 'DEL'];

/** Etiqueta corta del puesto (el motor usa POR para el arquero). */
export const POS_LABEL: Record<Pos, string> = { POR: 'ARQ', DEF: 'DEF', MED: 'MED', DEL: 'DEL' };

export const POS_GROUP: Record<Pos, string> = {
  POR: 'Arqueros',
  DEF: 'Defensores',
  MED: 'Mediocampistas',
  DEL: 'Delanteros',
};

export const WINDOWS_LABEL = `semanas ${CALENDAR.windows.map(([a, b]) => `${a}–${b}`).join(' y ')}`;
export const SUMMER_WINDOW = CALENDAR.windows[0];

export type Tone = 'good' | 'bad' | 'warn' | 'info' | undefined;
type ToneKey = NonNullable<Tone> | 'none';

export const toneText: Record<ToneKey, string> = {
  good: 'text-[#10B981]',
  bad: 'text-[#EF4444]',
  warn: 'text-[#F59E0B]',
  info: 'text-[#38BDF8]',
  none: 'text-[#F5F5F7]',
};

export const toneBg: Record<ToneKey, string> = {
  good: 'bg-[#10B981]',
  bad: 'bg-[#EF4444]',
  warn: 'bg-[#F59E0B]',
  info: 'bg-[#38BDF8]',
  none: 'bg-[#A1A1AA]',
};

/** Caja de aviso tintada con un color de semáforo. */
export const toneBox: Record<ToneKey, string> = {
  good: 'border border-[#10B981]/40 bg-[#10B981]/10',
  bad: 'border border-[#EF4444]/40 bg-[#EF4444]/10',
  warn: 'border border-[#F59E0B]/40 bg-[#F59E0B]/10',
  info: 'border border-[#38BDF8]/40 bg-[#38BDF8]/10',
  none: 'border border-[#2C2C2E] bg-[#121212]',
};

/* ------------------------------------------------------------------ */
/* Reacciones humanas: solo etiquetas cualitativas                     */
/* ------------------------------------------------------------------ */
export interface Qual {
  label: string;
  tone: Tone;
}

/**
 * Moral como semáforo (sin número): rojo bajo el umbral de contagio del motor, ámbar por debajo del punto
 * neutro del partido (MATCH.moral.center), verde por encima.
 */
export function moraleQual(m: number): Qual {
  if (m < PLAYERS.morale.contagionThreshold) return { label: 'Crítica', tone: 'bad' };
  if (m < MATCH.moral.center) return { label: 'Baja', tone: 'warn' };
  return { label: 'Buena', tone: 'good' };
}

/** Confianza del DT como etiqueta: roja si pierde el aporte táctico, ámbar si no alcanza para «Ganar Ya». */
export function confidenceQual(c: number): Qual {
  if (c < MATCH.tactic.lowConfidence) return { label: 'Baja', tone: 'bad' };
  if (c < MANAGER.ganarYaMin) return { label: 'Media', tone: 'warn' };
  return { label: 'Alta', tone: 'good' };
}

/** Titulares con moral por debajo del umbral de contagio. */
export function lowMoraleStarters(club: Club): number {
  return bestXI(club).filter((x) => x.player && x.player.morale < PLAYERS.morale.contagionThreshold).length;
}

export function contagionRisk(club: Club): boolean {
  return lowMoraleStarters(club) >= PLAYERS.morale.contagionCount;
}

/* ------------------------------------------------------------------ */
/* Textos                                                              */
/* ------------------------------------------------------------------ */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Años de contrato: `years` cuenta la temporada en curso. */
export function contractLabel(years: number): string {
  if (years <= 1) return 'último año';
  return plural(years, 'año', 'años');
}

export function fmtRange(r: { min: number; max: number }): string {
  return `${fmtMoney(r.min)} y ${fmtMoney(r.max)}`;
}

/** Diferencia con signo y un decimal como máximo (p. ej. +1.5, −6). */
export function signedDelta(n: number): string {
  const r = Math.round(n * 10) / 10;
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toLocaleString('es-AR', { maximumFractionDigits: 1 })}`;
}

/* ------------------------------------------------------------------ */
/* Datos derivados del motor                                           */
/* ------------------------------------------------------------------ */
export function inSummerWindow(week: number): boolean {
  return week >= SUMMER_WINDOW[0] && week <= SUMMER_WINDOW[1];
}

/** OVR efectivo de cada jugador: el del mejor XI (incluye fuera de puesto) o el de adaptación. */
export function effectiveMap(club: Club): Map<number, { eff: number; starter: boolean }> {
  const out = new Map<number, { eff: number; starter: boolean }>();
  for (const x of bestXI(club)) if (x.player) out.set(x.player.id, { eff: x.eff, starter: true });
  for (const p of club.squad) if (!out.has(p.id)) out.set(p.id, { eff: effectiveOvr(p), starter: false });
  return out;
}

/** Partidos oficiales jugados por el club en la temporada (liga, o más si alguien sumó copas). */
export function clubMatches(game: Game, club: Club): number {
  const league = game.tables[club.tier]?.[club.id]?.p ?? 0;
  return Math.max(league, ...club.squad.map((p) => p.apps), 0);
}

/** Masa salarial media de la división (motor: weeklyWages de cada club). */
export function divisionAvgWages(game: Game, club: Club): number {
  const ids = game.divisions[club.tier];
  if (ids.length === 0) return 0;
  return ids.reduce((s, id) => s + (game.clubs[id] ? weeklyWages(game.clubs[id]) : 0), 0) / ids.length;
}

/** Masa salarial semanal si el jugador sale del plantel (motor: weeklyWages sobre el plantel resultante). */
export function wagesWithout(club: Club, p: Player): number {
  return weeklyWages({ ...club, squad: club.squad.filter((x) => x.id !== p.id) });
}

/** Masa salarial semanal si el jugador sale cedido (el club sigue pagando su parte, según el motor). */
export function wagesIfLoanedOut(club: Club, p: Player): number {
  return weeklyWages({ ...club, squad: club.squad.filter((x) => x.id !== p.id), loanedOut: [...loansOut(club), p] });
}

/* ------------------------------------------------------------------ */
/* Bloqueos (espejan las validaciones del motor)                       */
/* ------------------------------------------------------------------ */
/** Motivo por el que hoy no se puede ceder a un juvenil elegible (null si se puede). Espeja loanOutPlayer. */
export function loanOutBlock(game: Game, club: Club, p: Player): string | null {
  if (p.loanFrom) return 'Es un cedido: no se puede volver a ceder.';
  if (p.age > PLAYERS.loanOutMaxAge) return `Solo se ceden juveniles de hasta ${PLAYERS.loanOutMaxAge} años.`;
  if (p.years <= 1) return 'Su contrato vence esta temporada: no se puede ceder.';
  if (!inWindow(game.week)) return `Las cesiones se acuerdan en las ventanas (${WINDOWS_LABEL}).`;
  if (loanOutCount(club) >= PLAYERS.maxLoansOut) return `Cupo lleno: ya tenés ${PLAYERS.maxLoansOut} juveniles cedidos.`;
  if (club.squad.length <= PLAYERS.minSquad) return `El plantel no puede bajar de ${PLAYERS.minSquad}.`;
  return null;
}

/** Motivo por el que no se puede rescindir (null si se puede). Espeja releasePlayer. */
export function releaseBlock(club: Club, p: Player): string | null {
  if (p.loanFrom) return 'Es un cedido: vuelve a su club a fin de temporada.';
  if (club.squad.length <= PLAYERS.minSquad) return `El plantel no puede bajar de ${PLAYERS.minSquad}.`;
  return null;
}

/* ------------------------------------------------------------------ */
/* Liquidación justa                                                   */
/* ------------------------------------------------------------------ */
export interface LiquidationHint {
  /** Hay liquidación posible (el comprador está en una división con traspasos pagos). */
  possible: boolean;
  /** Estamos en la ventana de verano (la oferta llega al avanzar la semana). */
  now: boolean;
  buyerDivision: string;
  min: number;
  max: number;
}

/** Liquidación justa de un sobredimensionado (null si no lo es). Cifras del motor (liquidationRange). */
export function liquidationHint(game: Game, club: Club, p: Player): LiquidationHint | null {
  if (p.loanFrom || !isOversized(club, p)) return null;
  const r = liquidationRange(club, p);
  return {
    possible: TIERS[r.buyerTier].paidTransfers,
    now: inSummerWindow(game.week),
    buyerDivision: TIERS[r.buyerTier].name,
    min: r.min,
    max: r.max,
  };
}

/** Qué pasa al poner en venta en esta división (ofertas normales o liquidación). */
export function listingEffect(game: Game, club: Club, p: Player): string {
  const liq = liquidationHint(game, club, p);
  if (liq?.possible) {
    return liq.now
      ? `Supera el nivel de la división: al avanzar la semana llega una oferta garantizada de un club de la ${liq.buyerDivision}, entre ${fmtRange(liq)}.`
      : `Supera el nivel de la división: en la ventana de verano (semanas ${SUMMER_WINDOW[0]}–${SUMMER_WINDOW[1]}) llega una oferta garantizada de un club de la ${liq.buyerDivision} (hoy, entre ${fmtRange(liq)}).`;
  }
  if (!TIERS[club.tier].paidTransfers) return `En la ${TIERS[club.tier].name} no hay traspasos pagos: ningún club va a ofertar por él.`;
  return `Queda como candidato preferido para las ofertas que lleguen en las ventanas (${WINDOWS_LABEL}).`;
}
