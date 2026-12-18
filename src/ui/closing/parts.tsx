import { useState, type CSSProperties, type ReactNode } from 'react';
import { PLAYERS, SQUAD, type ActionResult } from '../../engine';
import { Pill, type Say } from '../kit';
import { DockButton, DockFooter } from '../shell/ActionDock';

export { fmtExact, fmtExactWeekly } from '../match/money';

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export type Tone = 'good' | 'bad' | 'warn' | 'neutral';

export const TONE_TEXT = { good: 'text-ok', bad: 'text-bad', warn: 'text-warn', neutral: 'text-ink' } as const;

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

/** Contador del plantel (sin tope: se pone en aviso cuando ya es largo y cada jugador pesa en sueldos y moral). */
export function SquadCount({ n }: { n: number }) {
  const tone = n >= SQUAD.longFrom ? 'warn' : n < PLAYERS.minSquad ? 'bad' : 'neutral';
  return (
    <Pill tone={tone}>
      <span className="tabular-nums">{n} jugadores</span>
    </Pill>
  );
}

/**
 * Barra de acción fija al pie del asistente: el mismo botón de 56 px y en el mismo lugar que el del resto de la app.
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
    <DockFooter>
      {blocked && (
        <p className="mb-1.5 animate-enter text-xs text-warn" role="alert">
          {blocked}
        </p>
      )}
      <DockButton
        disabled={disabled}
        sub={sub}
        onClick={() => {
          const r = onClick();
          if (r && !r.ok) {
            setBlocked(r.message);
            say(r.message);
          } else setBlocked(null);
        }}
      >
        {label}
      </DockButton>
    </DockFooter>
  );
}
