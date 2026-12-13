import type { ReactNode } from 'react';
import type { Tab } from '../kit';

export const TABS: { id: Tab; label: string }[] = [
  { id: 'club', label: 'Club' },
  { id: 'plantel', label: 'Plantel' },
  { id: 'mercado', label: 'Mercado' },
  { id: 'finanzas', label: 'Finanzas' },
  { id: 'tabla', label: 'Tabla' },
];

/** Íconos de trazo simple (24×24), heredan el color del texto. */
const ICONS: Record<Tab, ReactNode> = {
  club: (
    <>
      <path d="M12 3 4 6v6c0 4.5 3.4 8.1 8 9 4.6-.9 8-4.5 8-9V6l-8-3Z" />
      <path d="M12 8v8M8.5 12h7" />
    </>
  ),
  plantel: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16.2 14.6c2.6.2 4.3 2.2 4.3 5.4" />
    </>
  ),
  mercado: (
    <>
      <path d="M4 8h13l-3-3" />
      <path d="M20 16H7l3 3" />
    </>
  ),
  finanzas: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
    </>
  ),
  tabla: (
    <>
      <path d="M4 5h16M4 10h16M4 15h16M4 20h16" />
      <path d="M8 3v19" />
    </>
  ),
};

/** Barra inferior fija de 5 pestañas con insignias numéricas de pendientes. Alto 56 px + zona segura; solo en las 5 pestañas raíz. */
export function BottomNav({ tab, onTab, badges }: { tab: Tab; onTab: (t: Tab) => void; badges: Partial<Record<Tab, number>> }) {
  return (
    <nav
      aria-label="Secciones"
      className="z-20 grid shrink-0 grid-cols-5 border-t border-line/70 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      {TABS.map((t) => {
        const active = tab === t.id;
        const n = badges[t.id] ?? 0;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onTab(t.id)}
            aria-current={active ? 'page' : undefined}
            aria-label={n > 0 ? `${t.label}: ${n} pendiente${n === 1 ? '' : 's'}` : t.label}
            className={`relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 ${active ? 'text-accent' : 'text-mute active:text-ink'}`}
          >
            <span className="relative flex h-7 w-12 items-center justify-center">
              {/* Indicador de pestaña activa: cápsula lima translúcida detrás del ícono. */}
              {active && <span aria-hidden className="absolute inset-0 animate-pop rounded-full bg-accent/15 ring-1 ring-inset ring-accent/25" />}
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={active ? 2.2 : 1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
                className="relative"
              >
                {ICONS[t.id]}
              </svg>
              {n > 0 && (
                <span className="absolute -top-1 right-0.5 flex h-4 min-w-4 items-center justify-center animate-pop rounded-full bg-bad px-1 text-[10px] font-bold leading-none text-bg tabular-nums ring-2 ring-card">
                  {n > 9 ? '9+' : n}
                </span>
              )}
            </span>
            <span className={`max-w-full truncate px-0.5 text-[10px] uppercase tracking-[0.08em] ${active ? 'font-bold' : 'font-semibold'}`}>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
