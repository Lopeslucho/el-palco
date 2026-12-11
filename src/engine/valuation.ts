import { PLAYERS, TIERS, TIER_LIST, VALUATION, tierMid, type Tier } from './tiers.config';
import type { Player } from './types';

/** Anclas (OVR medio de cada división, 0.063 × masa salarial semanal). */
const ANCHORS: readonly (readonly [number, number])[] = [...TIER_LIST]
  .map((t) => [tierMid(t), PLAYERS.wageRefShare * TIERS[t].weeklyWageBill] as const)
  .sort((a, b) => a[0] - b[0]);

/** Salario de referencia semanal W_ref(OVR): interpolación log-lineal entre anclas. */
export function wRef(ovr: number): number {
  const first = ANCHORS[0] as readonly [number, number];
  const second = ANCHORS[1] as readonly [number, number];
  let lo = first;
  let hi = second;
  if (ovr > first[0]) {
    for (let i = 1; i < ANCHORS.length; i++) {
      const a = ANCHORS[i - 1] as readonly [number, number];
      const b = ANCHORS[i] as readonly [number, number];
      lo = a;
      hi = b;
      if (ovr <= b[0]) break;
    }
  }
  const t = (ovr - lo[0]) / (hi[0] - lo[0]);
  return Math.exp(Math.log(lo[1]) + t * (Math.log(hi[1]) - Math.log(lo[1])));
}

/**
 * OVR de un suplente del plantel estándar: el que cobra la fracción de W_ref(T) que completa
 * exactamente la masa de referencia (11 titulares a 0.063 y 9 suplentes con el resto).
 */
export function reserveOvr(T: number): number {
  const share = PLAYERS.wageRefShare;
  const ratio = (1 - PLAYERS.starters * share) / (PLAYERS.reserves * share);
  const target = wRef(T) * ratio;
  let lo = T - 20;
  let hi = T;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (wRef(mid) > target) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export function ageMultiplier(age: number): number {
  for (const [max, m] of VALUATION.age) if (age <= max) return m;
  return 0.35;
}

export function contractMultiplier(years: number): number {
  const i = Math.max(0, Math.min(VALUATION.contract.length - 1, Math.floor(years)));
  return VALUATION.contract[i] as number;
}

export function potentialMultiplier(ovr: number, pot: number): number {
  return Math.min(VALUATION.potentialMax, 1 + VALUATION.potentialK * Math.max(0, pot - ovr));
}

/** V = 300000 · 1.142^(OVR−60) × M_edad × M_contrato × M_potencial × M_division. */
export function playerValue(p: Pick<Player, 'ovr' | 'age' | 'years' | 'pot'>, tier: Tier): number {
  const base = VALUATION.base * Math.pow(VALUATION.growth, p.ovr - VALUATION.pivot);
  return (
    base *
    ageMultiplier(p.age) *
    contractMultiplier(p.years) *
    potentialMultiplier(p.ovr, p.pot) *
    VALUATION.division[tier]
  );
}

export function roundMoney(v: number): number {
  if (Math.abs(v) >= 1_000_000) return Math.round(v / 10_000) * 10_000;
  if (Math.abs(v) >= 10_000) return Math.round(v / 500) * 500;
  if (Math.abs(v) >= 1_000) return Math.round(v / 50) * 50;
  return Math.round(v);
}
