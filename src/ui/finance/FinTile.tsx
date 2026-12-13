/**
 * Mosaico de salto de Finanzas: rótulo, cifra grande, una línea de estado y un medidor fino opcional al pie.
 * Variante local de JumpTile con espacio para el medidor (las barras crecen al entrar).
 */
import type { ReactNode } from 'react';
import { TONE_TEXT, type Tone } from './Bars';

export function FinTile({
  title,
  value,
  valueTone,
  sub,
  subTone,
  badge,
  meter,
  onClick,
  ariaLabel,
  textValue,
}: {
  title: string;
  value: ReactNode;
  valueTone?: Tone;
  sub?: ReactNode;
  subTone?: Tone;
  badge?: number;
  meter?: ReactNode;
  onClick: () => void;
  /** Nombre completo del salto para lectores de pantalla (el rótulo visible es una abreviatura). */
  ariaLabel?: string;
  /** El dato es un nombre (no una cifra): cuerpo menor para que entren 16 caracteres a 320 px. */
  textValue?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="surface flex min-h-[92px] min-w-0 flex-col rounded-2xl px-3 pb-3 pt-2.5 text-left active:bg-raised"
    >
      <span className="flex w-full min-w-0 items-center justify-between gap-1">
        <span className="label min-w-0 truncate" aria-hidden={ariaLabel ? true : undefined}>
          {title}
        </span>
        {ariaLabel && <span className="sr-only">{`${ariaLabel}: `}</span>}
        {badge !== undefined && badge > 0 ? (
          <span className="flex h-5 min-w-5 shrink-0 animate-pop items-center justify-center rounded-full bg-bad px-1.5 text-[11px] font-bold leading-none text-bg tabular-nums">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : (
          <span aria-hidden="true" className="shrink-0 text-base leading-none text-dim">
            ›
          </span>
        )}
      </span>
      <span
        className={`mt-1 block w-full truncate font-display font-bold tabular-nums ${textValue ? 'text-[17px] leading-[27px] min-[360px]:text-[19px]' : 'text-[22px] leading-tight'} ${valueTone ? TONE_TEXT[valueTone] : 'text-ink'}`}
      >
        {value}
      </span>
      {sub && <span className={`block w-full truncate text-xs tabular-nums ${subTone ? `font-semibold ${TONE_TEXT[subTone]}` : 'text-mute'}`}>{sub}</span>}
      {meter && <span className="mt-auto block w-full pt-2">{meter}</span>}
    </button>
  );
}
