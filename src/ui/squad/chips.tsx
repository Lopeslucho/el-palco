/**
 * Insignias del Plantel y el Mercado: OVR con el metal de su nivel en la división y chip de puesto con el tono de
 * su línea. Son colores categóricos (no estados): viven acá como constantes para estilos en línea, igual que
 * COLORS en kit.tsx. Los estados siguen siendo solo ok / warn / bad / info.
 */
import type { CSSProperties } from 'react';
import { TIERS, type Pos, type Tier } from '../../engine';
import { COLORS, tint } from '../kit';
import { POS_LABEL } from './helpers';

/** Tono de cada línea, de atrás hacia adelante (frío → cálido). Ninguno pisa los semáforos ni el acento. */
export const POS_HUE: Record<Pos, string> = {
  POR: '#E2E8F0',
  DEF: '#67E8F9',
  MED: '#C4B5FD',
  DEL: '#F9A8D4',
};

export type OvrLevel = 'elite' | 'oro' | 'plata' | 'bronce';

/** Metal de cada nivel: claro para el texto sobre fondo oscuro y oscuro para el degradé de la insignia llena. */
const METAL: Record<OvrLevel, { light: string; deep: string }> = {
  elite: { light: '#FBE08A', deep: '#D9A93A' },
  oro: { light: '#F3CF6B', deep: '#B8902F' },
  plata: { light: '#D3DCE7', deep: '#8D99A8' },
  bronce: { light: '#DDA683', deep: '#9A6444' },
};

/** Color de texto de cada nivel (cifras de OVR sueltas, p. ej. el OVR del XI). */
export const METAL_TEXT: Record<OvrLevel, string> = {
  elite: METAL.elite.light,
  oro: METAL.oro.light,
  plata: METAL.plata.light,
  bronce: METAL.bronce.light,
};

export const OVR_LEVEL_LABEL: Record<OvrLevel, string> = {
  elite: 'sobre el nivel de la división',
  oro: 'mitad alta de la división',
  plata: 'mitad baja de la división',
  bronce: 'debajo del nivel de la división',
};

/**
 * Nivel del OVR respecto de la banda de la división (TIERS): élite por encima del máximo, oro en la mitad alta,
 * plata en la mitad baja y bronce por debajo del mínimo.
 */
export function ovrLevel(ovr: number, tier: Tier): OvrLevel {
  const t = TIERS[tier];
  if (ovr > t.ovrMax) return 'elite';
  if (ovr >= (t.ovrMin + t.ovrMax) / 2) return 'oro';
  if (ovr >= t.ovrMin) return 'plata';
  return 'bronce';
}

function badgeStyle(level: OvrLevel, filled: boolean): CSSProperties {
  const m = METAL[level];
  if (filled) {
    return {
      backgroundImage: `linear-gradient(155deg, ${m.light} 0%, ${m.deep} 100%)`,
      color: COLORS.bg,
      boxShadow: `inset 0 1px 0 ${tint(COLORS.text, 0.45)}, 0 6px 18px -8px ${tint(m.light, 0.7)}`,
    };
  }
  return { backgroundColor: tint(m.light, 0.11), color: m.light, boxShadow: `inset 0 0 0 1px ${tint(m.light, 0.34)}` };
}

const SIZE = {
  sm: 'h-7 w-9 rounded-lg text-[17px]',
  md: 'h-8 w-10 rounded-lg text-[19px]',
  head: 'h-12 w-12 rounded-xl text-2xl',
  lg: 'h-[68px] w-[60px] rounded-2xl text-[34px]',
} as const;

/**
 * OVR como insignia: metal por nivel (lleno en élite o en tamaño grande). Con `eff` distinto del OVR marca con un
 * triángulo si rinde más (▲) o menos (▼) en el XI; la cifra exacta va en la ficha.
 */
export function OvrBadge({ ovr, tier, eff, size = 'md', pot }: { ovr: number; tier: Tier; eff?: number; size?: keyof typeof SIZE; pot?: number }) {
  const level = ovrLevel(ovr, tier);
  const filled = level === 'elite' || size === 'lg';
  const tall = size === 'lg' || (size === 'head' && pot !== undefined);
  const d = eff === undefined ? 0 : eff - ovr;
  const shift = Math.abs(d) >= 0.05 ? (d > 0 ? 'up' : 'down') : null;
  return (
    <span
      role="img"
      aria-label={`OVR ${ovr}, ${OVR_LEVEL_LABEL[level]}${shift ? (shift === 'up' ? ', rinde más en el XI' : ', rinde menos en el XI') : ''}${pot !== undefined ? `, potencial ${pot}` : ''}`}
      className={`relative inline-flex shrink-0 flex-col items-center justify-center font-display font-extrabold leading-none tabular-nums ${SIZE[size]} ${size === 'lg' ? 'animate-pop' : ''}`}
      style={badgeStyle(level, filled)}
    >
      <span aria-hidden>{ovr}</span>
      {tall && (
        <span aria-hidden className={`font-bold uppercase opacity-75 ${size === 'lg' ? 'mt-1 text-[10px] tracking-[0.14em]' : 'mt-0.5 text-[9px] tracking-wide'}`}>
          {pot !== undefined ? `pot ${pot}` : 'OVR'}
        </span>
      )}
      {shift && (
        <span
          aria-hidden
          className={`absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-bg text-[8px] leading-none ring-1 ring-line ${shift === 'up' ? 'text-ok' : 'text-bad'}`}
        >
          {shift === 'up' ? '▲' : '▼'}
        </span>
      )}
    </span>
  );
}

/** Chip de puesto con el tono de la línea: lleno si es titular, contorno si es suplente. */
export function PosChip({ pos, starter = true, size = 'md' }: { pos: Pos; starter?: boolean; size?: 'sm' | 'md' }) {
  const c = POS_HUE[pos];
  const style: CSSProperties = starter
    ? { backgroundColor: tint(c, 0.16), color: c, boxShadow: `inset 0 0 0 1px ${tint(c, 0.3)}` }
    : { color: tint(c, 0.72), boxShadow: `inset 0 0 0 1px ${tint(c, 0.22)}` };
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-display font-bold uppercase leading-none tracking-wide ${size === 'sm' ? 'h-5 w-9 text-[11px]' : 'h-6 w-10 text-[13px]'}`}
      style={style}
      title={starter ? 'Titular' : 'Suplente'}
    >
      {POS_LABEL[pos]}
    </span>
  );
}

/** Punto del tono de la línea (filtros por puesto). */
export function PosDot({ pos }: { pos: Pos }) {
  return <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: POS_HUE[pos] }} />;
}
