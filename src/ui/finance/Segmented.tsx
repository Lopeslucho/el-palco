/**
 * Control segmentado (secciones de una pestaña o chips de división). Botones de 44 px como mínimo; cada segmento
 * toma el ancho de su texto (los rótulos largos no se cortan) y una pastilla con filete lima se desliza al activo.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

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
  const wrap = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const [slide, setSlide] = useState(false);

  // Qué se ve en cada botón: si cambia un rótulo o una insignia, el ancho de los segmentos cambia y se vuelve a medir.
  const shape = options.map((o) => `${String(o.id)}:${o.label}:${o.badge ?? 0}:${o.mark ? 1 : 0}`).join('|');

  useLayoutEffect(() => {
    const measure = () => {
      const b = buttons.current.get(value);
      const next = b ? { x: b.offsetLeft, w: b.offsetWidth } : null;
      setPill((prev) => (prev && next && prev.x === next.x && prev.w === next.w ? prev : next));
    };
    measure();
    let alive = true;
    // Las fuentes web cambian el ancho de los rótulos al terminar de cargar.
    void document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      // Sin ResizeObserver: al menos acompaña los cambios de ancho de la ventana (rotar el celular).
      window.addEventListener('resize', measure);
      return () => {
        alive = false;
        window.removeEventListener('resize', measure);
      };
    }
    // Se observan el contenedor y cada botón: la pastilla sigue al activo si cambia el viewport o el ancho de un segmento.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const b of buttons.current.values()) ro.observe(b);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [value, shape]);

  // La pastilla aparece en su lugar en el primer cuadro y recién después se desliza entre segmentos.
  useEffect(() => {
    const id = requestAnimationFrame(() => setSlide(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const dense = options.length >= 5;
  return (
    <div ref={wrap} role="group" aria-label={label} className="relative mb-3 flex shrink-0 gap-0.5 rounded-xl border border-line bg-card p-1">
      {pill && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-1 left-0 top-1 rounded-lg bg-raised shadow-[inset_0_0_0_1px_var(--color-line)] ${slide ? 'transition-[transform,width] duration-300 ease-out-soft' : ''}`}
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
        >
          <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />
        </span>
      )}
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={String(o.id)}
            ref={(el) => {
              if (el) buttons.current.set(o.id, el);
              else buttons.current.delete(o.id);
            }}
            type="button"
            aria-pressed={on}
            aria-label={o.ariaLabel}
            onClick={() => onChange(o.id)}
            className={`relative min-h-[44px] min-w-[44px] flex-auto rounded-lg font-semibold uppercase ${dense ? 'px-1 text-[11px] tracking-normal' : 'px-2 text-xs tracking-[0.06em]'} ${on ? 'text-ink' : 'text-mute active:text-ink'}`}
          >
            <span className="block truncate">{o.label}</span>
            {o.mark && <span aria-hidden="true" className="absolute inset-x-0 top-1.5 mx-auto h-1 w-1 rounded-full bg-accent" />}
            {o.badge ? (
              <span className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold tabular-nums text-bg">
                {o.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
