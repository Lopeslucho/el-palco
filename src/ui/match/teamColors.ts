/**
 * Colores de los clubes en el partido en vivo (vienen de los datos, por eso van en estilos en línea).
 * Garantiza que cada club se vea sobre el fondo oscuro y que local y visitante no se confundan.
 */
import { COLORS } from '../kit';
import { luminance } from '../Crest';
import type { LiveSide } from './liveModel';

/** Por debajo de esta luminancia un color se pierde sobre el fondo #0A0E14. */
const TOO_DARK = 0.035;
/** Distancia RGB mínima para que dos colores se distingan de un vistazo. */
const MIN_DISTANCE = 110;

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return [149, 163, 181];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function distance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/** Color visible de un club: el primario, o el secundario si el primario es casi negro. */
export function visibleColor(side: Pick<LiveSide, 'primary' | 'secondary'>): string {
  if (luminance(side.primary) >= TOO_DARK) return side.primary;
  if (luminance(side.secondary) >= TOO_DARK) return side.secondary;
  return COLORS.muted;
}

/** Par de colores para local y visitante: si chocan, el visitante usa su secundario (o gris). */
export function pairColors(home: LiveSide, away: LiveSide): [string, string] {
  const h = visibleColor(home);
  let a = visibleColor(away);
  if (distance(h, a) < MIN_DISTANCE) {
    const alt = luminance(away.secondary) >= TOO_DARK ? away.secondary : COLORS.muted;
    a = distance(h, alt) >= MIN_DISTANCE ? alt : distance(h, COLORS.muted) >= MIN_DISTANCE ? COLORS.muted : COLORS.text;
  }
  return [h, a];
}

/**
 * Versión más luminosa de un color oscuro (azul marino, bordó, verde botella) para barras y rótulos finos
 * sobre el fondo oscuro; los colores claros quedan como están.
 */
export function lift(hex: string): string {
  if (luminance(hex) >= 0.12) return hex;
  const [r, g, b] = rgb(hex);
  const mix = (v: number) => Math.round(v + (255 - v) * 0.38);
  return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** ¿El texto sobre este color tiene que ser oscuro? (blanco, amarillo, celeste, lima...) */
export const needsDarkText = (hex: string): boolean => luminance(hex) > 0.4;
