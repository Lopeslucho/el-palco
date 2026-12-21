/**
 * Bloque 5 · Fase 4: texto compacto del impacto estimado de una opción («≈ +0,3 rend. · Moral 62→65 · Aprob. 55→53 · Conf. DT 60→64»).
 * Los números salen de `getOptionImpact` (motor); acá solo se formatean. La caja no va: la línea de dinero ya la dice.
 */
import { READINESS, fmtDecimal, type OptionImpact } from '../../engine';
import { fmtExact } from '../match/money';

/** Puntos de rendimiento con signo explícito y coma decimal: «+0,3», «−1,5». */
export function fmtPoints(v: number): string {
  const s = fmtDecimal(v);
  return v > 0 && s !== '0,0' ? `+${s}` : s;
}

/** «62→66»: valor de hoy y el que queda con la opción. */
const fromTo = (s: { before: number; after: number }): string => `${Math.round(s.before)}→${Math.round(s.after)}`;

/** Tramos de la línea de impacto, de mayor a menor importancia (vacíos si no hay cambio visible). */
export function impactParts(i: OptionImpact): string[] {
  const out: string[] = [];
  const perf = i.performance;
  if (Math.abs(perf.points) >= READINESS.noiseFloor) out.push(`≈ ${fmtPoints(perf.points)} rend.${perf.weeks ? ` ${perf.weeks} sem` : ''}`);
  if (i.moral && Math.round(i.moral.before) !== Math.round(i.moral.after)) out.push(`Moral ${Math.round(i.moral.before)}→${Math.round(i.moral.after)}`);
  // Siempre antes → después (pedido del usuario: ver cómo está hoy y cómo queda), no solo el cambio.
  if (i.approval && Math.round(i.approval.before) !== Math.round(i.approval.after)) out.push(`Aprob. ${fromTo(i.approval)}`);
  if (i.confidence && Math.round(i.confidence.before) !== Math.round(i.confidence.after)) out.push(`Conf. DT ${fromTo(i.confidence)}`);
  if (i.costRisk) out.push(`Riesgo ${Math.round(i.costRisk.chance * 100)} %: +${fmtExact(i.costRisk.amount)}`);
  if (i.fatigue && i.fatigue.delta > 0.05) out.push('Físico ↓');
  if (i.pitch && Math.round(i.pitch.before) !== Math.round(i.pitch.after)) out.push(`Césped ${fromTo(i.pitch)} %`);
  return out;
}

export function impactLine(i: OptionImpact | null): string {
  return i ? impactParts(i).join(' · ') : '';
}
