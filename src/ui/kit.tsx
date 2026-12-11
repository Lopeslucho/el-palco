/**
 * Piezas compartidas de la UI (Broadcast Deportivo). Las usan todos los módulos:
 * no agregar acá lógica de una pantalla; cada módulo crea sus componentes en su propia carpeta.
 */
import { useEffect, type ReactNode } from 'react';
import { CALENDAR, type Game } from '../engine';

/** Aplica una acción del motor sobre una copia del Game (la UI nunca muta el estado). */
export type Act = <T>(fn: (g: Game) => T) => T | undefined;
/** Muestra un aviso breve (toast). */
export type Say = (msg: string | undefined) => void;

export type Tab = 'club' | 'plantel' | 'mercado' | 'finanzas' | 'tabla';

export interface TabProps {
  game: Game;
  act: Act;
  say: Say;
  /** Navega a otra pestaña (por ejemplo, desde una decisión urgente). */
  goTo: (tab: Tab) => void;
}

export const COLORS = { bg: '#121212', card: '#1C1C1E', border: '#2C2C2E' } as const;

export function tint(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return `rgba(56, 189, 248, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function weekLabel(week: number): string {
  if (week < CALENDAR.leagueStart) return `Pretemporada · semana ${week}`;
  if (week <= CALENDAR.leagueEnd) return `Fecha ${week - CALENDAR.leagueStart + 1} de 38`;
  return 'Play-offs';
}

export function Card({ title, children, right, className = '' }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`mb-3 min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3 ${className}`}>
      {title && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export type BtnTone = 'neutral' | 'primary' | 'danger' | 'ghost';

export function Btn({
  children,
  onClick,
  tone = 'neutral',
  disabled,
  full,
  ariaLabel,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: BtnTone;
  disabled?: boolean;
  full?: boolean;
  ariaLabel?: string;
}) {
  const tones: Record<BtnTone, string> = {
    neutral: 'bg-[#2C2C2E] text-neutral-100',
    primary: 'bg-emerald-600 text-white',
    danger: 'bg-red-700/80 text-white',
    ghost: 'border border-[#2C2C2E] bg-transparent text-neutral-200',
  };
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold disabled:opacity-40 ${full ? 'w-full' : ''} ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'warn' }) {
  const color = tone === 'good' ? 'text-emerald-400' : tone === 'bad' ? 'text-red-400' : tone === 'warn' ? 'text-amber-300' : '';
  return (
    <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-neutral-400">{label}</div>
      <div className={`truncate font-display text-lg font-bold leading-tight tabular-nums ${color}`}>{value}</div>
      {sub && <div className="truncate text-[11px] text-neutral-400">{sub}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' }) {
  const tones = {
    neutral: 'bg-[#2C2C2E] text-neutral-300',
    good: 'bg-emerald-900/60 text-emerald-300',
    bad: 'bg-red-900/60 text-red-300',
    warn: 'bg-amber-900/60 text-amber-200',
    info: 'bg-sky-900/60 text-sky-200',
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Hoja inferior modal (drawer). Cierra con Escape o tocando el fondo. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-2xl border-t border-[#2C2C2E] bg-[#1C1C1E] p-3 pb-[max(12px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="truncate font-display text-lg font-bold uppercase">{title}</h2>
          <Btn tone="ghost" onClick={onClose} ariaLabel="Cerrar">
            ✕
          </Btn>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Lista vacía / estado sin datos. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-neutral-400">{children}</p>;
}
