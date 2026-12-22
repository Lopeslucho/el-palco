/**
 * Formatos de pantalla de Finanzas y Tabla (solo presentación: nada de fórmulas económicas).
 */
import { fmtMoney, type LedgerKey } from '../../engine';

/** Porcentaje legible: 0.25 → "25 %". */
export function pct(x: number, digits = 0): string {
  return `${(x * 100).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: digits })} %`;
}

/** Entero con separador de miles. */
export function num(n: number): string {
  return Math.round(n).toLocaleString('es-AR');
}

/** Libras exactas, sin abreviar: −£1.234.567. */
export function fmtExact(v: number): string {
  const r = Math.round(v);
  return `${r < 0 ? '−' : ''}£${Math.abs(r).toLocaleString('es-AR')}`;
}

export const fmtExactWeekly = (v: number): string => `${fmtExact(v)}/sem`;

/** Precio unitario con centavos (entradas): £15,75. */
export function fmtPrice(v: number): string {
  return `£${v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Dinero con signo explícito: +£1,2 M / −£300 mil. */
export function signedMoney(v: number): string {
  if (Math.abs(v) < 0.5) return fmtMoney(0);
  return v > 0 ? `+${fmtMoney(v)}` : fmtMoney(v);
}

/** Libras exactas con signo explícito. */
export function signedExact(v: number): string {
  if (Math.abs(v) < 0.5) return '£0';
  return v > 0 ? `+${fmtExact(v)}` : fmtExact(v);
}

/** Etiquetas en español de cada cuenta del libro mayor (cortas: entran en dos columnas a 360 px). */
export const LEDGER_LABELS: Record<LedgerKey, string> = {
  tv: 'TV',
  tvMerit: 'Premio por el puesto',
  promoPrize: 'Premio por ascenso',
  sponsor: 'Sponsor',
  merch: 'Camisetas',
  naming: 'Naming',
  seasonTickets: 'Abonos',
  gate: 'Taquilla',
  hospitality: 'Gastronomía y palcos',
  museum: 'Museo y tour',
  cup: 'Copa Nacional',
  prizes: 'Premios',
  transfersIn: 'Ventas',
  continental: 'Continental',
  managerIn: 'Cláusula del DT',
  fanFund: 'Colecta de la afición',
  campaign: 'Campaña en la ciudad',
  agenda: 'Agenda del presidente',
  wages: 'Salarios',
  bonuses: 'Primas triunfo',
  infra: 'Infra y staff',
  interest: 'Intereses',
  transfersOut: 'Fichajes',
  signing: 'Primas de firma',
  severance: 'Rescisiones',
  relegationCost: 'Costos del descenso',
  loans: 'Intereses del préstamo',
  fines: 'Multas',
  works: 'Obras',
  course: 'Curso del DT',
  managerOut: 'Gestión del DT',
  loanIn: 'Préstamo recibido',
  loanCapital: 'Devolución de capital',
};
