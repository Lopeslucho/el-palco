import { useState, type ReactNode } from 'react';
import { PLAYERS, type ActionResult } from '../../engine';
import { Pill, type Say } from '../kit';

export { fmtExact, fmtExactWeekly } from '../match/money';

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

const BANNER = {
  good: 'border-[#10B981]/50 bg-[#10B981]/15',
  bad: 'border-[#EF4444]/50 bg-[#EF4444]/15',
  warn: 'border-[#F59E0B]/50 bg-[#F59E0B]/15',
  neutral: 'border-[#2C2C2E] bg-[#1C1C1E]',
} as const;
const BANNER_TITLE = { good: 'text-[#10B981]', bad: 'text-[#EF4444]', warn: 'text-[#F59E0B]', neutral: 'text-[#F5F5F7]' } as const;

/** Franja destacada (ascenso, descenso, título, avisos). */
export function Banner({ tone, title, body }: { tone: keyof typeof BANNER; title: string; body?: ReactNode }) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${BANNER[tone]}`} role={tone === 'bad' || tone === 'warn' ? 'alert' : undefined}>
      <div className={`font-display text-lg font-bold uppercase leading-tight ${BANNER_TITLE[tone]}`}>{title}</div>
      {body && <div className="line-clamp-2 text-xs tabular-nums text-[#F5F5F7]">{body}</div>}
    </div>
  );
}

/** Cuerpo fijo de un paso del cierre: ocupa el alto disponible y no se desplaza. */
export function StepBody({ children }: { children: ReactNode }) {
  return (
    <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pb-2">
      {children}
    </div>
  );
}

/** Lista interna de un paso (contratos, cantera): solo se desplaza si no entra (más de 5 elementos). */
export function StepList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul data-scroll-body="list" aria-label={label} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
      {children}
    </ul>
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
 * Barra de acción fija al pie del asistente: botón principal de 48 px con la consecuencia debajo.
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
    <div className="shrink-0 border-t border-[#2C2C2E] bg-[#121212] pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
      {blocked && (
        <p className="mb-1.5 text-xs text-[#F59E0B]" role="alert">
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
        className="flex min-h-[48px] w-full min-w-0 flex-col items-center justify-center rounded-lg bg-[#10B981] px-3 text-[#121212] disabled:bg-[#2C2C2E] disabled:text-[#A1A1AA]"
      >
        <span className="block max-w-full truncate text-sm font-bold">{label}</span>
        {sub && <span className="block max-w-full truncate text-[11px] font-medium tabular-nums">{sub}</span>}
      </button>
    </div>
  );
}
