/** Piezas chicas de la pestaña Club (formato, filas de consecuencias, insignias). */
import type { ReactNode } from 'react';
import { MANAGER, MATCH, clubDebtCap, type Club } from '../../engine';
import { fmtExact } from '../match/money';

export const fmtInt = (n: number): string => Math.round(n).toLocaleString('es-AR');

export const fmtDec = (n: number, digits = 1): string => n.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Precio unitario exacto (entradas): siempre con centavos. */
export const fmtPrice = (n: number): string => `£${fmtDec(n, 2)}`;

export type Tone = 'good' | 'bad' | 'warn' | 'info';

export const TONE_TEXT: Record<Tone, string> = { good: 'text-ok', bad: 'text-bad', warn: 'text-warn', info: 'text-info' };

/** Fila etiqueta / valor: el valor se parte en renglones si no entra (nunca desborda a 360 px). */
export function KV({ label, value, tone, strong }: { label: ReactNode; value: ReactNode; tone?: Tone; strong?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 border-b border-line py-1.5 text-sm last:border-b-0">
      <span className="min-w-0 text-mute">{label}</span>
      <span className={`max-w-[65%] shrink-0 break-words text-right tabular-nums ${strong ? 'font-semibold' : ''} ${tone ? TONE_TEXT[tone] : 'text-ink'}`}>{value}</span>
    </div>
  );
}

/** Subtítulo dentro de una tarjeta. */
export function SubTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-1 mt-3 flex min-h-[20px] items-center justify-between gap-2">
      <h3 className="truncate text-[11px] font-semibold uppercase tracking-wider text-mute">{children}</h3>
      {right}
    </div>
  );
}

/** Insignia cualitativa de impacto humano (DT, hinchas, plantel): sin números. */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const bg: Record<Tone, string> = { good: 'bg-ok/15', bad: 'bg-bad/15', warn: 'bg-warn/15', info: 'bg-info/15' };
  return <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${bg[tone]} ${TONE_TEXT[tone]}`}>{children}</span>;
}

/** Caja antes → después de un gasto, con aviso si queda debajo del tope de deuda (alerta de administración). */
export function CashAfter({ club, cost }: { club: Club; cost: number }) {
  const after = club.balance - cost;
  const cap = clubDebtCap(club);
  const below = after < -cap;
  return (
    <>
      <KV label="Caja" value={`${fmtExact(club.balance)} → ${fmtExact(after)}`} tone={below ? 'bad' : undefined} strong />
      {below && (
        <p className="py-1 text-xs text-bad">La caja quedaría debajo del tope de deuda ({fmtExact(-cap)}): se activa la alerta de administración.</p>
      )}
    </>
  );
}

/** Confianza del DT como señal cualitativa (los umbrales son los del motor). También la usa el cierre. */
export function confidenceState(c: number): { label: string; tone: Tone; bar: string } {
  if (c < MATCH.tactic.lowConfidence) return { label: 'En alerta', tone: 'bad', bar: 'bg-bad' };
  if (c < MANAGER.ganarYaMin) return { label: 'En duda', tone: 'warn', bar: 'bg-warn' };
  if (c < 70) return { label: 'Firme', tone: 'info', bar: 'bg-info' };
  return { label: 'Plena', tone: 'good', bar: 'bg-ok' };
}
