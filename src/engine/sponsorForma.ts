/**
 * Sponsor de camiseta según la temporada anterior (usuario, 2026-12-20). Las 3 ofertas de la pretemporada se escalan
 * con cómo terminó el club: puesto contra lo esperado, ascenso o descenso y Copa (`SPONSOR_FORM`). Todo sale del
 * cierre ya jugado (`Club.lastSeason`): sin azar ni `g.rng`. Igual para la IA y el usuario.
 */
import { SPONSOR_FORM } from './tiers.config';
import type { Club } from './types';
import { clamp, fmtDecimal } from './util';

const S = SPONSOR_FORM;

/** Puntaje de la temporada anterior (0 = neutra), con cada aporte para poder explicarlo. */
export function sponsorFormParts(c: Club): { total: number; position: number; promotion: number; cup: number } {
  const l = c.lastSeason;
  if (!l) return { total: 0, position: 0, promotion: 0, cup: 0 };
  const position = S.positionK * clamp(l.expected - l.position, -S.positionSpan, S.positionSpan);
  const promotion = l.promoted ? S.promotion : l.relegated ? -S.relegation : 0;
  const cup = S.cup[l.cup] ?? 0;
  return { total: position + promotion + cup, position, promotion, cup };
}

/** Factor (entre `min` y `max`) de una oferta según su tipo; 1 sin temporada anterior o con resultado neutro. */
export function sponsorFormFactor(c: Club, kind: keyof typeof SPONSOR_FORM.sensitivity): number {
  if (!c.isUser) return 1;
  return clamp(1 + S.sensitivity[kind] * sponsorFormParts(c).total, S.min, S.max);
}

const ordinal = (n: number): string => `${n}.°`;

/** El porqué de las ofertas ("por tu ascenso", "por el 3.° puesto"); null si la temporada anterior fue neutra. */
export function sponsorFormWhy(c: Club): string | null {
  const l = c.lastSeason;
  if (!l) return null;
  const parts = sponsorFormParts(c);
  const pct = Math.round((sponsorFormFactor(c, 'high1') - 1) * 100);
  if (pct === 0) return null;
  const sign = pct > 0 ? '+' : '−';
  const amount = `${sign}${fmtDecimal(Math.abs(pct), 0)} % en la oferta de 1 año`;
  const reasons: string[] = [];
  if (l.promoted) reasons.push('por tu ascenso');
  else if (l.relegated) reasons.push('por el descenso');
  if (parts.cup > 0) reasons.push(l.cup === 'Campeón' ? 'por ganar la Copa' : `por llegar a la ${l.cup === 'Final' ? 'final' : 'semifinal'} de la Copa`);
  if (Math.abs(parts.position) >= S.positionK) {
    reasons.push(
      parts.position > 0
        ? `por el ${ordinal(l.position)} puesto (se esperaba el ${ordinal(l.expected)})`
        : `por el ${ordinal(l.position)} puesto, peor del ${ordinal(l.expected)} esperado`,
    );
  }
  if (reasons.length === 0) reasons.push(`por el ${ordinal(l.position)} puesto`);
  return `${reasons.join(' y ')}: ${amount}.`;
}
