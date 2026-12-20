/**
 * Bloque 5 · Premios: premio por ascenso y beneficios (igual para la IA y el usuario).
 * El premio es una fracción del ingreso anual de la división NUEVA (`PROMOTION_PRIZE`); campeón > 2.º > ganador del
 * play-off. Los beneficios (`PROMOTION_BENEFITS`): bono del sponsor vigente, euforia de abonos y camisetas, moral del
 * plantel y descuento de sueldo para fichar en un club recién ascendido, todo para la temporada siguiente.
 */
import { credit, debit } from './economy';
import { EXIGENCIAS } from './tiers.config';
import { PLAYERS, PROMOTION_BENEFITS, PROMOTION_PRIZE, TIERS, type Tier } from './tiers.config';
import type { Club, Game, PromotionReport } from './types';
import { clamp } from './util';

export type PromotionKind = PromotionReport['kind'];

/** Cómo se ascendió según el puesto final: 1.º campeón, 2.º ascenso directo, el resto (3.º–6.º) por play-off. */
export const promotionKind = (position: number): PromotionKind => (position <= 1 ? 'champion' : position === 2 ? 'second' : 'playoff');

/** Premio completo (sin reducción por repetición) de ascender a `next` según cómo se ascendió, en £ exactas. */
export const promotionPrizeFull = (kind: PromotionKind, next: Tier): number => Math.round(TIERS[next].annualRevenue * PROMOTION_PRIZE.share[kind]);

/** El club ya bajó de la división `next` hace `repeatSeasons` temporadas o menos (ciclo ascenso/descenso). */
export function isRepeatPromotion(c: Club, next: Tier, season: number): boolean {
  const r = c.lastRelegation;
  return !!r && r.tier === next && season - r.season <= PROMOTION_PRIZE.repeatSeasons;
}

/** Anota un descenso (se usa al cerrar la temporada, antes de cambiar de división). */
export function noteRelegation(c: Club, season: number): void {
  c.lastRelegation = { tier: c.tier, season };
}

/**
 * Cobra el premio por ascenso y el bono del sponsor vigente (la euforia la arma `setEuphoria`).
 * Se llama al cierre (Paso 1) con la división vieja todavía en `c.tier`. Devuelve lo cobrado para el veredicto.
 */
export function applyPromotion(g: Game, c: Club, position: number, next: Tier): PromotionReport {
  const kind = promotionKind(position);
  const repeat = isRepeatPromotion(c, next, g.season);
  const k = repeat ? PROMOTION_PRIZE.repeatShare : 1;
  const prize = Math.round(promotionPrizeFull(kind, next) * k);
  const sponsorBonus = c.sponsor ? Math.round(c.sponsor.annual * PROMOTION_BENEFITS.sponsorBonus * k) : 0;
  credit(c, 'promoPrize', prize);
  credit(c, 'sponsor', sponsorBonus);
  payPromotionPrima(c, prize);
  return { kind, next, prize, sponsorBonus, repeat };
}

/** Euforia del ascenso para la temporada siguiente (abonos, camisetas, descuento de sueldo) y moral del plantel de golpe. */
export function setEuphoria(c: Club, kind: PromotionKind): void {
  const b = PROMOTION_BENEFITS.byKind[kind];
  c.euphoria = { tickets: b.tickets, merch: b.merch, morale: b.lift, wage: b.wage };
  for (const p of c.squad) p.morale = clamp(p.morale + b.bump, 0, 100);
}

/** Descuento de sueldo (0–1) que aceptan los jugadores para ir a un club recién ascendido; 0 si no ascendió. */
export const promotionWageDiscount = (c: Club): number => c.euphoria?.wage ?? 0;

/** Factor para el sueldo que pide un jugador al club (`demandedWage × promotionWageFactor(club)`). */
export const promotionWageFactor = (c: Club): number => 1 - promotionWageDiscount(c);

/**
 * Moral semanal de la euforia: sube el equilibrio del plantel `euphoria.morale` puntos (la moral se acerca a su objetivo
 * `PLAYERS.morale.drift` por semana, así que se suma esa fracción). Se llama una vez por semana tras `weeklyPlayers`.
 */
export function euphoriaMoraleLift(c: Club): void {
  const lift = c.euphoria?.morale ?? 0;
  if (lift <= 0) return;
  for (const p of c.squad) if (!p.underpaid) p.morale = clamp(p.morale + PLAYERS.morale.drift * lift, 0, 100);
}

/** Lo que viene al ascender: ingreso esperado de la división nueva y cuánto crece frente a la actual (para el veredicto). */
export function getPromotionOutlook(tier: Tier, next: Tier): { expectedIncome: number; multiple: number; wageBill: number } {
  return {
    expectedIncome: TIERS[next].annualRevenue,
    multiple: TIERS[next].annualRevenue / TIERS[tier].annualRevenue,
    wageBill: Math.round(TIERS[next].weeklyWageBill * 52),
  };
}

/** Los jugadores piden su parte del premio de ascenso (`EXIGENCIAS.prima`): egreso `bonuses`, el premio cobrado no se toca. */
export function payPromotionPrima(c: Club, prize: number): number {
  const amount = Math.round(prize * EXIGENCIAS.prima.share);
  if (amount > 0) debit(c, 'bonuses', amount);
  return amount;
}
