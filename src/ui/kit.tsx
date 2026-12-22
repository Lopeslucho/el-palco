/**
 * Piezas compartidas de la UI (Broadcast Deportivo). Las usan todos los módulos:
 * no agregar acá lógica de una pantalla; cada módulo crea sus componentes en su propia carpeta.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CALENDAR, type Game, type UrgentItem } from '../engine';
import { NAV_SPACE } from './shell/ActionDock';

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
  /** Abre la subpantalla de Alertas (con el historial de noticias al pie). */
  openAlerts: () => void;
  /** Abre «Medidas de rescate» (desde la tarjeta de riesgo de Club o Finanzas → Solvencia). */
  openRescue: () => void;
  /** Noticias sin leer (para la fila del historial en Alertas). */
  unread: number;
}

/**
 * Paleta "Estadio de noche" (tokens en src/index.css). Usar las clases de token de Tailwind:
 * bg-bg, bg-card, bg-raised, border-line, text-ink, text-mute, text-dim, accent (acción principal)
 * y los estados ok / warn / bad / info. COLORS solo es para SVG y estilos en línea.
 */
/** Pestaña donde se resuelve cada pendiente de getUrgentDecisions (insignias, bandeja y botón principal). */
export function tabForUrgent(g: Game, item: UrgentItem): Tab {
  if (item.kind === 'decision') {
    const d = g.decisions.find((x) => x.id === item.decisionId);
    if (d?.kind === 'proposal' || d?.kind === 'bid' || d?.kind === 'exitSuggestion') return 'mercado';
    if (d?.kind === 'renewal') return 'plantel';
    if (d && (d.kind === 'dilemma' || d.kind === 'classicBonus' || d.kind === 'cupLineup' || d.kind === 'poaching' || d.kind === 'managerPick')) return 'club';
    return 'finanzas';
  }
  if (item.kind === 'squad') return 'plantel';
  if (item.kind === 'admin' || item.kind === 'ffp') return 'finanzas';
  if (item.kind === 'budget') return 'mercado';
  if (item.kind === 'preseason') return 'finanzas';
  return 'club';
}

export const COLORS = {
  bg: '#0A0E14',
  card: '#121821',
  border: '#253040',
  text: '#F3F6FA',
  muted: '#95A3B5',
  raised: '#1A222D',
  accent: '#C8F031',
  green: '#34D399',
  amber: '#FBBF24',
  red: '#F87171',
  blue: '#60A5FA',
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
  if (Number.isNaN(n)) return `rgba(96, 165, 250, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function weekLabel(week: number): string {
  if (week < CALENDAR.leagueStart) return `Pretemporada · semana ${week}`;
  if (week <= CALENDAR.leagueEnd) return `Fecha ${week - CALENDAR.leagueStart + 1} de 38`;
  return 'Play-offs';
}

export function Card({ title, children, right, className = '' }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`surface mb-3 min-w-0 animate-enter-up rounded-2xl p-3.5 ${className}`}>
      {title && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="label truncate">{title}</h2>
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
    neutral: 'bg-raised text-ink border border-line active:bg-line',
    primary: 'bg-accent text-on-accent shadow-[0_6px_20px_-8px_rgb(200_240_49/0.55)] active:brightness-95',
    danger: 'bg-bad text-bg',
    ghost: 'border border-line bg-transparent text-ink active:bg-raised',
  };
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] min-w-[44px] rounded-xl px-4 text-sm font-bold tracking-wide disabled:opacity-40 disabled:shadow-none ${full ? 'w-full' : ''} ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'warn' }) {
  const color = tone === 'good' ? 'text-ok' : tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : '';
  return (
    <div className="min-w-0 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-2">
      <div className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</div>
      <div className={`truncate font-display text-xl font-bold leading-tight tabular-nums ${color}`}>{value}</div>
      {sub && <div className="truncate text-[11px] tabular-nums text-mute">{sub}</div>}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' }) {
  const tones = {
    neutral: 'bg-raised text-mute ring-1 ring-inset ring-line',
    good: 'bg-ok/15 text-ok',
    bad: 'bg-bad/15 text-bad',
    warn: 'bg-warn/15 text-warn',
    info: 'bg-info/15 text-info',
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
/**
 * Auditoría F6 · U6: pila de subpantallas abiertas. Escape (escritorio) cierra solo la de arriba, no todas las apiladas.
 * `registerScreen` devuelve su ficha: `isTop()` dice si es la última abierta y `release()` la saca al desmontar.
 */
const screenStack: symbol[] = [];
export function registerScreen(): { isTop: () => boolean; release: () => void } {
  const token = Symbol('screen');
  screenStack.push(token);
  return {
    isTop: () => screenStack[screenStack.length - 1] === token,
    release: () => {
      const i = screenStack.indexOf(token);
      if (i >= 0) screenStack.splice(i, 1);
    },
  };
}

export function Screen({
  title,
  onBack,
  backLabel = 'Volver',
  children,
  footer,
  dock,
  scroll = false,
  right,
}: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Botón fijo (`DockButton`) en el MISMO rectángulo que el del dock (encima del lugar de las pestañas). */
  dock?: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
}) {
  // La ficha se registra una sola vez al montar (el orden de la pila es el orden de apertura); `onBack` va por ref.
  const backRef = useRef(onBack);
  backRef.current = onBack;
  useEffect(() => {
    const me = registerScreen();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && me.isTop() && backRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      me.release();
    };
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-screen={title}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[480px] animate-screen flex-col bg-bg text-ink"
      style={{ top: `calc(${HEADER_H}px + env(safe-area-inset-top))` }}
    >
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-bg/95 pr-2 backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-accent active:bg-white/10"
        >
          <span aria-hidden>←</span>
          <span>{backLabel}</span>
        </button>
        <h2 className="min-w-0 flex-1 truncate font-display text-xl font-bold uppercase leading-none tracking-wide">{title}</h2>
        {right}
      </div>
      <div data-scroll-body={scroll ? 'allowed' : 'fixed'} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 tabular-nums">
        {children}
      </div>
      {footer && <div className="shrink-0 border-t border-line bg-bg px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">{footer}</div>}
      {dock && (
        <div data-dock className="shrink-0 border-t border-line/70 bg-bg px-3 pt-1.5" style={{ paddingBottom: `calc(${NAV_SPACE} + 6px)` }}>
          {dock}
        </div>
      )}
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
  const color = tone === 'good' ? 'text-ok' : tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : tone === 'info' ? 'text-info' : 'text-mute';
  const bar = tone === 'good' ? 'bg-ok' : tone === 'bad' ? 'bg-bad' : tone === 'warn' ? 'bg-warn' : tone === 'info' ? 'bg-info' : 'bg-line';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="surface relative flex min-h-[80px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3 text-left active:bg-raised disabled:opacity-50"
    >
      <span aria-hidden className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full ${bar}`} />
      <span className="flex w-full min-w-0 items-center justify-between gap-1">
        <span className="label min-w-0 truncate">{title}</span>
        {badge !== undefined && badge > 0 && (
          <span className="flex h-5 min-w-5 shrink-0 animate-pop items-center justify-center rounded-full bg-bad px-1.5 text-[11px] font-bold leading-none text-bg tabular-nums">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="block w-full truncate font-display text-xl font-bold leading-tight text-ink tabular-nums">{value}</span>
      {sub && <span className={`block w-full truncate text-xs font-semibold tabular-nums ${color}`}>{sub}</span>}
    </button>
  );
}

/** Fila grande de salto (Mercado, Finanzas): rótulo, detalle de una línea y contador. */
export function JumpRow({ title, sub, count, onClick, tone, compact }: { title: string; sub?: ReactNode; count?: number; onClick: () => void; tone?: 'warn' | 'bad'; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`surface flex w-full min-w-0 items-center gap-2 rounded-2xl px-3.5 text-left active:bg-raised ${compact ? 'min-h-[48px]' : 'min-h-[56px]'}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{title}</span>
        {sub && <span className={`block truncate text-xs tabular-nums ${tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : 'text-mute'}`}>{sub}</span>}
      </span>
      {count !== undefined && (
        <span
          className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-2 text-xs font-bold tabular-nums ${count > 0 ? 'bg-bad text-bg' : 'bg-raised text-mute'}`}
        >
          {count}
        </span>
      )}
      <span aria-hidden className="shrink-0 text-xl text-dim">
        ›
      </span>
    </button>
  );
}

/** Lista vacía / estado sin datos. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-mute">{children}</p>;
}
