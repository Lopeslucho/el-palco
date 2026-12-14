import type { ReactNode } from 'react';

/**
 * Botón principal único (Bloque 5 · Fase 1): 56 px de alto, ancho completo, SIEMPRE en el mismo lugar (encima de las
 * 5 pestañas). Solo cambia el texto: Continuar / Resolver pendientes (N) / Jugar Fecha X vs Rival / Avanzar semana /
 * Saltar a Fecha 1 / Iniciar cierre. Nunca anima su entrada ni lleva `key` por estado: así no se mueve ni parpadea.
 * Con `money` (variante con dinero) el monto va una sola vez a la derecha.
 */
export const DOCK_BUTTON_H = 56;

/** Espacio de las 5 pestañas (56 px + 1 px de borde + zona segura): los pies de pantallas sin pestañas lo reservan para caer en el mismo rect. */
export const NAV_SPACE = 'calc(57px + env(safe-area-inset-bottom))';

export function DockButton({
  children,
  sub,
  money,
  disabled,
  onClick,
  ariaLabel,
}: {
  children: ReactNode;
  /** Renglón chico bajo el texto (solo los pies del cierre: la consecuencia del paso). */
  sub?: string;
  money?: string;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      data-dock-button
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onClick}
      className={`flex h-14 w-full min-w-0 items-center justify-center gap-3 rounded-xl px-4 text-center font-extrabold transition-colors duration-150 ${
        disabled
          ? 'bg-raised text-mute ring-1 ring-inset ring-line'
          : 'bg-accent text-on-accent shadow-lg shadow-accent/20 inset-shadow-2xs inset-shadow-white/40 active:brightness-95'
      }`}
    >
      <span className="min-w-0">
        <span className={`block min-w-0 text-[15px] leading-tight ${sub ? 'truncate' : 'line-clamp-2'}`}>{children}</span>
        {sub && <span className="block truncate text-[11px] font-medium leading-tight tabular-nums opacity-80">{sub}</span>}
      </span>
      {money && <span className="shrink-0 font-display text-lg font-bold leading-none tabular-nums">{money}</span>}
    </button>
  );
}

/** El botón principal en su lugar fijo: encima de las pestañas (o del borde inferior cuando `aboveNav`). */
export function ActionDock(props: { label: ReactNode; money?: string; disabled?: boolean; onClick: () => void; ariaLabel?: string }) {
  return (
    <div data-dock className="z-20 shrink-0 border-t border-line/70 bg-bg/90 px-3 py-1.5 backdrop-blur">
      <DockButton money={props.money} disabled={props.disabled} onClick={props.onClick} ariaLabel={props.ariaLabel}>
        {props.label}
      </DockButton>
    </div>
  );
}

/**
 * Pie de las pantallas que no tienen pestañas (partido en vivo, cierre, Game Over): reserva el lugar de las pestañas
 * para que el botón caiga exactamente en el mismo rectángulo que el del dock.
 */
export function DockFooter({ children }: { children: ReactNode }) {
  // Dentro de un <main> con px-3: los márgenes negativos devuelven el ancho completo, así el botón calza con el del dock.
  return (
    <div data-dock className="-mx-3 shrink-0 border-t border-line/70 bg-bg px-3 pt-1.5" style={{ paddingBottom: `calc(${NAV_SPACE} + 6px)` }}>
      {children}
    </div>
  );
}
