import { useState, type CSSProperties, type ReactNode } from 'react';
import { PLAYERS, type ActionResult } from '../../engine';
import { Pill, type Say } from '../kit';

export { fmtExact, fmtExactWeekly } from '../match/money';

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export type Tone = 'good' | 'bad' | 'warn' | 'neutral';

const BANNER = {
  good: 'border-ok/40 bg-ok/10',
  bad: 'border-bad/40 bg-bad/10',
  warn: 'border-warn/40 bg-warn/10',
  neutral: 'border-line bg-card',
} as const;
export const TONE_TEXT = { good: 'text-ok', bad: 'text-bad', warn: 'text-warn', neutral: 'text-ink' } as const;

/** Franja destacada (avisos del cierre). */
export function Banner({ tone, title, body }: { tone: Tone; title: string; body?: ReactNode }) {
  return (
    <div
      className={`shrink-0 animate-enter-up rounded-2xl border px-3.5 py-2.5 ${BANNER[tone]}`}
      role={tone === 'bad' || tone === 'warn' ? 'alert' : undefined}
    >
      <div className={`font-display text-lg font-bold uppercase leading-tight tracking-wide ${TONE_TEXT[tone]}`}>{title}</div>
      {body && <div className="line-clamp-2 text-xs tabular-nums text-ink">{body}</div>}
    </div>
  );
}

/** Retardo de una animación de entrada (para encadenar la ceremonia: cifra, título, detalle). */
export const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

/**
 * Cuerpo fijo de un paso del cierre: ocupa el alto disponible y no se desplaza. Entra deslizándose desde la derecha
 * al cambiar de paso (las subpantallas van como hermanas, nunca adentro: un transform atraparía su position: fixed).
 */
export function StepBody({ children }: { children: ReactNode }) {
  return (
    <div data-scroll-body="fixed" className="flex min-h-0 flex-1 animate-screen flex-col gap-2 overflow-hidden pb-2">
      {children}
    </div>
  );
}

/** Lista interna de un paso (contratos, cantera): solo se desplaza si no entra. Los elementos entran escalonados. */
export function StepList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul data-scroll-body="list" aria-label={label} className="stagger min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden">
      {children}
    </ul>
  );
}

/** Encabezado de una tarjeta de paso: rótulo a la izquierda y un dato a la derecha. */
export function StepCard({ title, right, children, className = '' }: { title: string; right?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={`surface shrink-0 animate-enter-up rounded-2xl px-3.5 py-2.5 ${className}`}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="label min-w-0 truncate">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Contador del plantel contra el tope de 25. */
export function SquadCount({ n }: { n: number }) {
  const tone = n >= PLAYERS.maxSquad ? 'warn' : n < PLAYERS.minSquad ? 'bad' : 'neutral';
  return (
    <Pill tone={tone}>
      <span className="tabular-nums">
        {n}/{PLAYERS.maxSquad}
      </span>
    </Pill>
  );
}

/**
 * Barra de acción fija al pie del asistente: botón principal de 48 px (acento lima) con la consecuencia debajo.
 * Si el motor rechaza el paso (decisiones pendientes), muestra su mensaje.
 */
export function Footer({
  label,
  sub,
  onClick,
  say,
  disabled,
}: {
  label: string;
  sub?: string;
  onClick: () => ActionResult | undefined;
  say: Say;
  disabled?: boolean;
}) {
  const [blocked, setBlocked] = useState<string | null>(null);
  return (
    <div className="shrink-0 animate-enter border-t border-line bg-bg pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
      {blocked && (
        <p className="mb-1.5 animate-enter text-xs text-warn" role="alert">
          {blocked}
        </p>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          const r = onClick();
          if (r && !r.ok) {
            setBlocked(r.message);
            say(r.message);
          } else setBlocked(null);
        }}
        className="flex min-h-[52px] w-full min-w-0 flex-col items-center justify-center rounded-xl bg-accent px-3 text-on-accent shadow-[0_6px_20px_-8px_rgb(200_240_49/0.55)] active:brightness-95 disabled:bg-raised disabled:text-mute disabled:shadow-none"
      >
        <span className="block max-w-full truncate text-sm font-bold tracking-wide">{label}</span>
        {sub && <span className="block max-w-full truncate text-[11px] font-medium tabular-nums opacity-80">{sub}</span>}
      </button>
    </div>
  );
}
