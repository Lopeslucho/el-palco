import type { Tab } from '../kit';

export const TABS: { id: Tab; label: string }[] = [
  { id: 'club', label: 'Club' },
  { id: 'plantel', label: 'Plantel' },
  { id: 'mercado', label: 'Mercado' },
  { id: 'finanzas', label: 'Finanzas' },
  { id: 'tabla', label: 'Tabla' },
];

/** STUB (agente Shell): barra inferior de 5 pestañas con insignias de pendientes. */
export function BottomNav({ tab, onTab, badges }: { tab: Tab; onTab: (t: Tab) => void; badges: Partial<Record<Tab, number>> }) {
  return (
    <nav className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-[480px] -translate-x-1/2 grid-cols-5 border-t border-[#2C2C2E] bg-[#121212] pb-[env(safe-area-inset-bottom)]">
      {TABS.map((t) => (
        <button key={t.id} type="button" onClick={() => onTab(t.id)} className={`min-h-[52px] text-xs font-semibold uppercase ${tab === t.id ? 'text-white' : 'text-neutral-500'}`}>
          {t.label}
          {badges[t.id] ? ` (${badges[t.id]})` : ''}
        </button>
      ))}
    </nav>
  );
}
