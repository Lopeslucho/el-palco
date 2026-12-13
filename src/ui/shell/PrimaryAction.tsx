import type { ReactNode } from 'react';

/**
 * Acción principal de la pantalla (acento lima, ≥48 px): título en una línea, subtítulo opcional y un ícono al final.
 * Es el único botón lleno de lima por pantalla; el resto de los controles usa superficies neutras.
 * Candidato a pasar a kit.tsx si otros módulos lo necesitan.
 */
export function PrimaryAction({
  children,
  sub,
  onClick,
  ariaLabel,
  icon,
  money,
  disabled,
  tall,
}: {
  children: ReactNode;
  sub?: ReactNode;
  onClick: () => void;
  ariaLabel?: string;
  /** Ícono al final (por ejemplo, ▶ para jugar o › para seguir). */
  icon?: ReactNode;
  /** Monto a la derecha (en vez del ícono): se muestra una sola vez. */
  money?: string;
  disabled?: boolean;
  /** 52 px en lugar de 48 (portada). */
  tall?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`relative flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-xl bg-accent px-3.5 text-on-accent shadow-lg shadow-accent/20 inset-shadow-2xs inset-shadow-white/40 active:brightness-95 disabled:opacity-40 disabled:shadow-none ${
        tall ? 'min-h-[52px]' : 'min-h-[48px]'
      } ${money || icon ? 'justify-between text-left' : 'justify-center text-center'}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-extrabold leading-tight min-[360px]:text-[15px]">{children}</span>
        {sub && <span className="block truncate text-[11px] font-semibold leading-tight tabular-nums opacity-70">{sub}</span>}
      </span>
      {money ? (
        <span className="shrink-0 font-display text-lg font-bold leading-none tabular-nums">{money}</span>
      ) : icon ? (
        <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-on-accent/10">
          {icon}
        </span>
      ) : null}
    </button>
  );
}

/** Íconos de trazo para la acción principal (heredan el color del texto). */
export function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5Z" />
    </svg>
  );
}

export function NextIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}
