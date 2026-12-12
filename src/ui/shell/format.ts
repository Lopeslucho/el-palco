/** Formatos de texto compartidos por las pantallas del shell (sin lógica del juego). */

/** Temporada en formato 2026/27. */
export function seasonYears(year: number): string {
  return `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}

/** Número entero con separador de miles rioplatense (12.345). */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('es-AR');
}
