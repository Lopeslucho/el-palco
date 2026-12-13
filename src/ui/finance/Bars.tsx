/**
 * Piezas de medición de Finanzas y Tabla: barras que crecen al entrar (transiciones de 300 ms, sin bucles),
 * medidor fino y filas de flujo (concepto + importe + barra proporcional). Solo presentación.
 */
import { useEffect, useState, type ReactNode } from 'react';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'mute';

export const TONE_BG: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-info', mute: 'bg-dim' };
export const TONE_TEXT: Record<Tone, string> = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', info: 'text-info', mute: 'text-mute' };

/** false en el primer cuadro y true desde el siguiente: dispara las transiciones de entrada (barras que crecen). */
export function useEntered(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setOn(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  return on;
}

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Barra horizontal simple: pista oscura y relleno que crece desde la izquierda hasta `ratio` (0–1). */
export function Meter({ ratio, tone, height = 'h-1.5', delay = 0, className = '' }: { ratio: number; tone: Tone; height?: string; delay?: number; className?: string }) {
  const on = useEntered();
  return (
    <div className={`relative w-full overflow-hidden rounded-full bg-bg ${height} ${className}`}>
      <div
        className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out-soft ${TONE_BG[tone]}`}
        style={{ width: on ? `${clamp01(ratio) * 100}%` : 0, transitionDelay: `${delay}ms` }}
      />
    </div>
  );
}

/** Barra partida en dos (por ejemplo, ingresos contra egresos): verde a la izquierda, rojo a la derecha. */
export function SplitMeter({ left, right, height = 'h-1.5' }: { left: number; right: number; height?: string }) {
  const on = useEntered();
  const total = Math.abs(left) + Math.abs(right);
  const share = total > 0 ? Math.abs(left) / total : 0.5;
  return (
    <div className={`flex w-full gap-0.5 overflow-hidden rounded-full ${height}`}>
      <div className="rounded-l-full bg-ok transition-[width] duration-300 ease-out-soft" style={{ width: on ? `${share * 100}%` : '50%' }} />
      <div className="flex-1 rounded-r-full bg-bad/85" />
    </div>
  );
}

/**
 * Fila de flujo: concepto (y detalle opcional) a la izquierda, importe a la derecha y una barra fina proporcional
 * debajo (crece al entrar, escalonada por `index`).
 */
export function FlowRow({ label, sub, value, ratio, tone, index = 0 }: { label: ReactNode; sub?: ReactNode; value: string; ratio: number; tone: Tone; index?: number }) {
  return (
    <li className="min-w-0 py-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-sm text-ink">{label}</span>
        <span className={`shrink-0 text-sm font-semibold tabular-nums ${TONE_TEXT[tone]}`}>{value}</span>
      </div>
      {sub && <div className="truncate text-[11px] tabular-nums text-mute">{sub}</div>}
      <Meter ratio={ratio} tone={tone} height="h-1" delay={index * 35} className="mt-1 bg-raised" />
    </li>
  );
}

/** Cifra protagonista de una subpantalla: rótulo chico, número grande y una línea secundaria opcional. */
export function HeroFigure({ label, value, tone, sub, right }: { label: string; value: string; tone?: Tone; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">{label}</span>
        {right}
      </div>
      <div className={`mt-0.5 truncate font-display text-[38px] font-bold leading-none tracking-tight tabular-nums ${tone ? TONE_TEXT[tone] : 'text-ink'}`}>{value}</div>
      {sub && <div className="mt-1 truncate text-xs tabular-nums text-mute">{sub}</div>}
    </div>
  );
}
