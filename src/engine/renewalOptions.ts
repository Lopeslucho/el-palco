/**
 * Más opciones en las elecciones · renovaciones: 5 opciones para un contrato que vence.
 *
 *   renew1 · 1 año   (sueldo ×1,08: más caro, más flexible)
 *   renew2 · 2 años  (el sueldo justo que pide)
 *   renew3 · 3 años  (sueldo ×0,94: más barato, más compromiso)
 *   renewDiscount · «Renovar con rebaja» (85 % de lo que pide, 2 años; el Profesional lo duda, el Ambicioso se niega;
 *                    golpe de moral, aceptada o no)
 *   release · dejar libre
 *
 * Las opciones de siempre (`renew`, `renewNoBonus`, `renewCut`, `lowball`) siguen resolviéndose igual en `transfers.ts`
 * (los bots y las partidas viejas las usan). Acá no se consume `g.rng`: el azar de «Lo duda» sale de una sub-semilla
 * (partida + temporada + jugador), así reabrir la decisión nunca cambia la respuesta. Constantes en `MAS_OPCIONES`.
 */
import { createRng, hashSeed, next } from './rng';
import { CALENDAR, MAS_OPCIONES, PLAYERS, TIERS } from './tiers.config';
import type { Club, Game, Player } from './types';
import { applyRenewalTerms, blocksRenewal, renewalWage, valueOf, type ContractTerms } from './transfers';
import { fmtExact, fmtExactWeekly, userClub } from './util';
import { roundMoney } from './valuation';

export type RenewalOptionId = 'renew1' | 'renew2' | 'renew3' | 'renewDiscount' | 'release';
export const RENEWAL_OPTION_IDS: readonly RenewalOptionId[] = ['renew1', 'renew2', 'renew3', 'renewDiscount', 'release'];
export type RenewalResponse = 'Acepta' | 'Lo duda' | 'Rechaza';

/** ¿La opción es una de las 4 de contrato nuevas (todas menos dejar libre)? */
export const isNewRenewalOption = (o: string): o is Exclude<RenewalOptionId, 'release'> =>
  o === 'renew1' || o === 'renew2' || o === 'renew3' || o === 'renewDiscount';

const YEARS: Record<Exclude<RenewalOptionId, 'release'>, 1 | 2 | 3> = {
  renew1: 1,
  renew2: 2,
  renew3: 3,
  renewDiscount: MAS_OPCIONES.renewal.discount.years as 2,
};

const LABELS: Record<RenewalOptionId, string> = {
  renew1: 'Renovar 1 año',
  renew2: 'Renovar 2 años',
  renew3: 'Renovar 3 años',
  renewDiscount: 'Renovar con rebaja',
  release: 'Dejar libre',
};

/** Sueldo semanal que ofrece cada opción de contrato (múltiplo de lo que pide hoy). */
export function renewalOptionWage(p: Player, club: Club, id: Exclude<RenewalOptionId, 'release'>): number {
  const ask = renewalWage(p, club);
  const k = id === 'renewDiscount' ? MAS_OPCIONES.renewal.discount.wage : MAS_OPCIONES.renewal.yearsWage[YEARS[id]];
  return Math.round(ask * k);
}

/** Contrato que se firma con la opción (cláusula y bonos como en la renovación de siempre). */
export function newRenewalTerms(club: Club, p: Player, id: Exclude<RenewalOptionId, 'release'>): ContractTerms {
  return {
    wage: renewalOptionWage(p, club, id),
    years: YEARS[id],
    bonuses: true,
    clause: TIERS[club.tier].paidTransfers ? roundMoney(valueOf(p, club) * PLAYERS.clauseFactor) : null,
    relegationCut: false,
  };
}

/** Tirada de «Lo duda» (sub-semilla): misma partida, temporada y jugador → misma respuesta. No toca `g.rng`. */
function doubtRoll(g: Game, p: Player): boolean {
  const rng = createRng(hashSeed(g.seed, g.season, 'renovar-rebaja', p.id));
  return next(rng) < PLAYERS.reluctantAccept;
}

/**
 * Respuesta del jugador. Los contratos de 1/2/3 años son SU pedido para ese plazo (se aceptan siempre, salvo que
 * quiera irse o no renueve). La rebaja ofrece 85 % de lo que pide: el Leal acepta, el Profesional lo duda (50 %, sub-semilla),
 * el Ambicioso se niega.
 */
export function renewalResponse(g: Game, p: Player, id: Exclude<RenewalOptionId, 'release'>): { response: RenewalResponse; accepts: boolean } {
  const ratio = id === 'renewDiscount' ? MAS_OPCIONES.renewal.discount.wage : 1;
  if (blocksRenewal(p, ratio)) return { response: 'Rechaza', accepts: false };
  if (ratio >= PLAYERS.acceptRatio[p.personality]) return { response: 'Acepta', accepts: true };
  // Como en el resto del mercado, solo el Profesional lo piensa (si ofrecen al menos lo que acepta el Leal).
  if (p.personality === 'Profesional' && ratio >= PLAYERS.acceptRatio.Leal) return { response: 'Lo duda', accepts: doubtRoll(g, p) };
  return { response: 'Rechaza', accepts: false };
}

export interface RenewalOptionView {
  id: RenewalOptionId;
  label: string;
  /** Años de contrato que se suman (0 = se va libre). */
  years: number;
  /** Sueldo semanal exacto del contrato nuevo (0 al dejarlo libre). */
  wage: number;
  /** Diferencia semanal contra lo que cobra hoy (negativa = ahorro). Al dejarlo libre: −lo que cobra. */
  weeklyDelta: number;
  /** Compromiso total: sueldo × 52 × años. */
  total: number;
  /** Chance cualitativa de que acepte. */
  response: RenewalResponse;
  /** Moral que pierde (0 si no hay golpe): con rebaja, aceptada o rechazada. */
  moraleDelta: number;
  /** Texto exacto de la consecuencia (lo que muestra la tarjeta). */
  consequence: string;
}

export interface RenewalOptionsPreview {
  playerId: number;
  currentWage: number;
  /** Lo que pide por el plazo estándar (2 años). */
  ask: number;
  options: RenewalOptionView[];
}

function findPlayer(g: Game, id: number): Player | null {
  return userClub(g).squad.find((p) => p.id === id) ?? g.closing?.expired.find((p) => p.id === id) ?? null;
}

const yearsText = (n: number): string => (n === 1 ? '1 año' : `${n} años`);

/** Moral que pierde con la rebaja según cómo responda (0 en las demás). */
export function renewalMoraleDelta(id: RenewalOptionId, accepts: boolean): number {
  if (id !== 'renewDiscount') return 0;
  return accepts ? MAS_OPCIONES.renewal.discount.moraleAccepted : MAS_OPCIONES.renewal.discount.moraleRejected;
}

/**
 * Selector puro (sin RNG de la partida): las 5 opciones de renovación con su sueldo, años, compromiso, chance de que
 * acepte y consecuencias exactas. Si el jugador no quiere renovar (`noRenew` sin mal pago), solo queda dejarlo libre.
 */
export function getRenewalOptions(g: Game, playerId: number): RenewalOptionsPreview | null {
  const u = userClub(g);
  const p = findPlayer(g, playerId);
  if (!p || p.loanFrom) return null;
  const release: RenewalOptionView = {
    id: 'release',
    label: LABELS.release,
    years: 0,
    wage: 0,
    weeklyDelta: -p.wage,
    total: 0,
    response: 'Acepta',
    moraleDelta: 0,
    consequence: `Se va libre al final de la temporada: dejás de pagar ${fmtExactWeekly(p.wage)}.`,
  };
  const ask = Math.round(renewalWage(p, u));
  if (p.noRenew && !p.underpaid) return { playerId, currentWage: p.wage, ask, options: [{ ...release, consequence: 'No quiere renovar: se va libre al final de la temporada.' }] };
  const options = (['renew1', 'renew2', 'renew3', 'renewDiscount'] as const).map((id): RenewalOptionView => {
    const wage = renewalOptionWage(p, u, id);
    const years = YEARS[id];
    const { response, accepts } = renewalResponse(g, p, id);
    const delta = wage - p.wage;
    const total = wage * CALENDAR.weeks * years;
    const moraleDelta = id === 'renewDiscount' ? renewalMoraleDelta(id, accepts) : 0;
    const head = `${yearsText(years)} a ${fmtExactWeekly(wage)} (${delta >= 0 ? '+' : '−'}${fmtExactWeekly(Math.abs(delta))} contra hoy). Compromiso ${fmtExact(total)}.`;
    const tail =
      id === 'renewDiscount'
        ? ` ${response === 'Acepta' ? 'Acepta' : response === 'Lo duda' ? 'Lo duda (50 %)' : 'Se niega y se va libre'}; moral ${accepts ? MAS_OPCIONES.renewal.discount.moraleAccepted : MAS_OPCIONES.renewal.discount.moraleRejected} de todos modos.`
        : response === 'Rechaza'
          ? ' No quiere renovar.'
          : '';
    return { id, label: LABELS[id], years, wage, weeklyDelta: delta, total, response, moraleDelta, consequence: head + tail };
  });
  return { playerId, currentWage: p.wage, ask, options: [...options, release] };
}

export interface NewRenewalResult {
  accepted: boolean;
  terms: ContractTerms;
  message: string;
}

/**
 * Aplica una de las 4 opciones nuevas: firma si acepta (con el golpe de moral de la rebaja) o lo deja irse libre.
 * No toca `g.rng`. No sirve para `release` (eso lo resuelve quien llama).
 */
export function applyNewRenewal(g: Game, club: Club, p: Player, id: Exclude<RenewalOptionId, 'release'>): NewRenewalResult {
  const terms = newRenewalTerms(club, p, id);
  const { accepts } = renewalResponse(g, p, id);
  const hit = renewalMoraleDelta(id, accepts);
  if (hit !== 0) p.morale = Math.max(0, Math.min(100, p.morale + hit));
  if (!accepts) {
    p.noRenew = true;
    return { accepted: false, terms, message: `${p.name} rechazó la oferta y se irá libre.` };
  }
  applyRenewalTerms(g, p, terms);
  return { accepted: true, terms, message: `${p.name} renovó por ${yearsText(terms.years)} a ${fmtExactWeekly(terms.wage)}.` };
}
