/**
 * Control segmentado (secciones de una pestaña o chips de división). Botones de 44 px como mínimo.
 */
export interface SegmentOption<T extends string | number> {
  id: T;
  label: string;
  /** Pendientes: se muestran como insignia numérica. */
  badge?: number;
  /** Marca sutil (por ejemplo, la división del usuario). */
  mark?: boolean;
  /** Nombre accesible si el texto visible es una abreviatura. */
  ariaLabel?: string;
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className={`mb-3 grid ${options.length >= 6 ? "gap-0 p-0" : "gap-1 p-1"} rounded-xl border border-[#2C2C2E] bg-[#1C1C1E]`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={String(o.id)}
            type="button"
            aria-pressed={on}
            aria-label={o.ariaLabel}
            onClick={() => onChange(o.id)}
            className={`relative min-h-[44px] min-w-0 rounded-lg px-1 font-semibold uppercase ${options.length >= 4 ? 'text-[11px] tracking-normal' : 'text-xs tracking-wide'} ${on ? 'bg-[#2C2C2E] text-white' : 'text-neutral-400'}`}
          >
            <span className="block truncate">{o.label}</span>
            {o.mark && <span aria-hidden="true" className="absolute inset-x-0 bottom-1 mx-auto h-1 w-1 rounded-full bg-emerald-400" />}
            {o.badge ? (
              <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold tabular-nums text-white">
                {o.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
