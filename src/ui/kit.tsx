/**
 * Piezas compartidas de la UI (Broadcast Deportivo). Las usan todos los módulos:
 * no agregar acá lógica de una pantalla; cada módulo crea sus componentes en su propia carpeta.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { CALENDAR, type Game, type UrgentItem } from '../engine';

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
  /** Lanza el flujo de decisiones uno por uno. */
  openFlow: () => void;
  /** Abre la subpantalla de Noticias (y la marca como leída). */
  openNews: () => void;
  /** Noticias sin leer (para la insignia del botón Noticias en Club). */
  unread: number;
}

/**
 * Paleta Broadcast Deportivo. Semáforos exclusivos: verde, ámbar, rojo y azul.
 * Texto principal #F5F5F7 y secundario #A1A1AA. Usar clases arbitrarias de Tailwind (p. ej. text-[#A1A1AA]).
 */
/** Pestaña donde se resuelve cada pendiente de getUrgentDecisions (insignias, bandeja y botón principal). */
export function tabForUrgent(g: Game, item: UrgentItem): Tab {
  if (item.kind === 'decision') {
    const d = g.decisions.find((x) => x.id === item.decisionId);
    if (d?.kind === 'proposal' || d?.kind === 'bid') return 'mercado';
    if (d?.kind === 'renewal') return 'plantel';
    if (d && (d.kind === 'dilemma' || d.kind === 'classicBonus' || d.kind === 'poaching' || d.kind === 'managerPick')) return 'club';
    return 'finanzas';
  }
  if (item.kind === 'squad') return 'plantel';
  if (item.kind === 'admin' || item.kind === 'ffp') return 'finanzas';
  if (item.kind === 'preseason') return item.title.startsWith('Directiva') ? 'mercado' : 'finanzas';
  return 'club';
}

export const COLORS = {
  bg: '#121212',
  card: '#1C1C1E',
  border: '#2C2C2E',
  text: '#F5F5F7',
  muted: '#A1A1AA',
  green: '#10B981',
  amber: '#F59E0B',
  red: '#EF4444',
  blue: '#38BDF8',
} as const;

/** Velocidad del partido en vivo: preferencia del dispositivo (localStorage), compartida por Ajustes, Club y el ticker. */
export type MatchSpeed = '3s' | 'instant';
export const MATCH_SPEED_KEY = 'chairman-xi:speed:v1';
const SPEED_EVENT = 'chairman-xi:speed';

export function readMatchSpeed(): MatchSpeed {
  try {
    return localStorage.getItem(MATCH_SPEED_KEY) === 'instant' ? 'instant' : '3s';
  } catch {
    return '3s';
  }
}

export function useMatchSpeed(): [MatchSpeed, (s: MatchSpeed) => void] {
  const [speed, setSpeed] = useState<MatchSpeed>(readMatchSpeed);
  useEffect(() => {
    const sync = () => setSpeed(readMatchSpeed());
    window.addEventListener(SPEED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SPEED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const set = (s: MatchSpeed) => {
    try {
      localStorage.setItem(MATCH_SPEED_KEY, s);
    } catch {
      /* sin almacenamiento: queda solo en memoria */
    }
    setSpeed(s);
    window.dispatchEvent(new Event(SPEED_EVENT));
  };
  return [speed, set];
}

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
          <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">{title}</h2>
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
    neutral: 'bg-[#2C2C2E] text-[#F5F5F7]',
    primary: 'bg-[#10B981] text-[#121212]',
    danger: 'bg-[#EF4444] text-[#F5F5F7]',
    ghost: 'border border-[#2C2C2E] bg-transparent text-[#F5F5F7]',
  };
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] min-w-[44px] rounded-lg px-3 text-sm font-semibold disabled:opacity-40 ${full ? 'w-full' : ''} ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'warn' }) {
  const color = tone === 'good' ? 'text-[#10B981]' : tone === 'bad' ? 'text-[#EF4444]' : tone === 'warn' ? 'text-[#F59E0B]' : '';
  return (
    <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</div>
      <div className={`truncate font-display text-lg font-bold leading-tight tabular-nums ${color}`}>{value}</div>
      {sub && <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">{sub}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' }) {
  const tones = {
    neutral: 'bg-[#2C2C2E] text-[#A1A1AA]',
    good: 'bg-[#10B981]/15 text-[#10B981]',
    bad: 'bg-[#EF4444]/15 text-[#EF4444]',
    warn: 'bg-[#F59E0B]/15 text-[#F59E0B]',
    info: 'bg-[#38BDF8]/15 text-[#38BDF8]',
  };
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Alto de la barra superior fija (sin la zona segura). Las subpantallas arrancan debajo. */
export const HEADER_H = 48;

/**
 * Subpantalla de salto limpio: ocupa toda la pantalla debajo de la barra superior (tapa el botón principal y las
 * pestañas), con encabezado fijo "← Volver" + título. El cuerpo es fijo (0 scroll) salvo en las vistas de lista
 * marcadas con `scroll`; `footer` deja los botones de acción fijos abajo.
 */
export function Screen({
  title,
  onBack,
  backLabel = 'Volver',
  children,
  footer,
  scroll = false,
  right,
}: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-screen={title}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[480px] flex-col bg-[#121212] text-[#F5F5F7]"
      style={{ top: `calc(${HEADER_H}px + env(safe-area-inset-top))` }}
    >
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-[#2C2C2E] bg-[#121212] pr-2">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-[#38BDF8] active:bg-white/10"
        >
          <span aria-hidden>←</span>
          <span>{backLabel}</span>
        </button>
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold uppercase leading-none">{title}</h2>
        {right}
      </div>
      <div data-scroll-body={scroll ? 'allowed' : 'fixed'} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 tabular-nums">
        {children}
      </div>
      {footer && <div className="shrink-0 border-t border-[#2C2C2E] bg-[#121212] px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">{footer}</div>}
    </div>
  );
}

/** Compatibilidad: una "hoja" ahora es un salto a subpantalla completa con "← Volver". */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  if (!open) return null;
  return (
    <Screen title={title} onBack={onClose} footer={footer}>
      {children}
    </Screen>
  );
}

/** Botón grande de salto a una subpantalla: rótulo, dato principal y una línea de estado. */
export function JumpTile({
  title,
  value,
  sub,
  tone,
  badge,
  onClick,
  disabled,
}: {
  title: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'good' | 'bad' | 'warn' | 'info';
  badge?: number;
  onClick: () => void;
  disabled?: boolean;
}) {
  const color = tone === 'good' ? 'text-[#10B981]' : tone === 'bad' ? 'text-[#EF4444]' : tone === 'warn' ? 'text-[#F59E0B]' : tone === 'info' ? 'text-[#38BDF8]' : 'text-[#A1A1AA]';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="relative flex min-h-[76px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2.5 text-left active:bg-[#2C2C2E] disabled:opacity-50"
    >
      <span className="flex w-full min-w-0 items-center justify-between gap-1">
        <span className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{title}</span>
        {badge !== undefined && badge > 0 && (
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#EF4444] px-1.5 text-[11px] font-bold leading-none text-[#F5F5F7] tabular-nums">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="block w-full truncate font-display text-lg font-bold leading-tight text-[#F5F5F7] tabular-nums">{value}</span>
      {sub && <span className={`block w-full truncate text-xs font-semibold tabular-nums ${color}`}>{sub}</span>}
    </button>
  );
}

/** Fila grande de salto (Mercado, Finanzas): rótulo, detalle de una línea y contador. */
export function JumpRow({ title, sub, count, onClick, tone }: { title: string; sub?: ReactNode; count?: number; onClick: () => void; tone?: 'warn' | 'bad' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[52px] w-full min-w-0 items-center gap-2 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 text-left active:bg-[#2C2C2E]"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-[#F5F5F7]">{title}</span>
        {sub && <span className={`block truncate text-xs tabular-nums ${tone === 'bad' ? 'text-[#EF4444]' : tone === 'warn' ? 'text-[#F59E0B]' : 'text-[#A1A1AA]'}`}>{sub}</span>}
      </span>
      {count !== undefined && (
        <span
          className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-2 text-xs font-bold tabular-nums ${count > 0 ? 'bg-[#EF4444] text-[#F5F5F7]' : 'bg-[#2C2C2E] text-[#A1A1AA]'}`}
        >
          {count}
        </span>
      )}
      <span aria-hidden className="shrink-0 text-lg text-[#A1A1AA]">
        ›
      </span>
    </button>
  );
}

/** Lista vacía / estado sin datos. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-[#A1A1AA]">{children}</p>;
}
