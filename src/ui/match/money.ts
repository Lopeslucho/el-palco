/** Libras exactas (sin redondear a "mil" ni "M"), con separador de miles rioplatense. */
export function fmtExact(v: number): string {
  const sign = v < 0 ? '−' : '';
  return `${sign}£${Math.round(Math.abs(v)).toLocaleString('es-AR')}`;
}

/** Sueldo semanal exacto. */
export const fmtExactWeekly = (v: number): string => `${fmtExact(v)}/sem`;

/** Diferencia con signo explícito (+ / −). */
export function fmtSigned(v: number): string {
  return v > 0 ? `+${fmtExact(v)}` : fmtExact(v);
}
