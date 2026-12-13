import { useLayoutEffect, useRef, useState } from 'react';

/** Una forma de decir lo mismo: el texto y, si hace falta, su tamaño o espaciado propio. */
export interface FitVariant {
  text: string;
  className?: string;
}

/**
 * Texto de una línea que muestra la primera variante que entra entera en el ancho disponible (nombre completo →
 * abreviatura → código), en vez de cortarlo con «…». Mide copias invisibles y recalcula al cambiar el ancho
 * (ResizeObserver) y cuando terminan de cargar las fuentes. Si ninguna entra, la última se recorta, o pasa a dos
 * renglones con `wrapLast` (nombres de club largos).
 * Las clases comunes (fuente, peso, mayúsculas, color) van en `className`; las de cada variante, en la variante.
 */
export function FitText({
  variants,
  className = '',
  wrapLast = false,
  label,
}: {
  variants: FitVariant[];
  className?: string;
  wrapLast?: boolean;
  /** Texto completo para lectores de pantalla (por defecto, la primera variante). */
  label?: string;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const probes = useRef<(HTMLSpanElement | null)[]>([]);
  const [picked, setPicked] = useState(0);
  const sig = variants.map((v) => `${v.className ?? ''}|${v.text}`).join('\n');

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width <= 0) return;
      let pick = variants.length - 1;
      for (let i = 0; i < variants.length; i++) {
        const p = probes.current[i];
        if (p && p.getBoundingClientRect().width <= width + 0.5) {
          pick = i;
          break;
        }
      }
      setPicked((prev) => (prev === pick ? prev : pick));
    };
    measure();
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => {
        alive = false;
        window.removeEventListener('resize', measure);
      };
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
    // `sig` resume el contenido de `variants`: se vuelve a medir solo si cambia algún texto o clase.
  }, [sig]);

  const idx = Math.min(picked, variants.length - 1);
  const v = variants[idx];
  const last = idx === variants.length - 1;
  return (
    <span ref={box} className={`relative block min-w-0 ${className}`}>
      <span className="sr-only">{label ?? variants[0]?.text}</span>
      <span aria-hidden className={`block ${last && wrapLast ? 'line-clamp-2 break-words' : 'truncate'} ${v?.className ?? ''}`}>
        {v?.text}
      </span>
      {/* Copias invisibles a su ancho natural (una línea): de acá sale qué variante entra. */}
      <span aria-hidden className="pointer-events-none invisible absolute left-0 top-0 h-0 overflow-hidden">
        {variants.map((x, i) => (
          <span
            key={`${i}:${x.text}`}
            ref={(n) => {
              probes.current[i] = n;
            }}
            className={`block w-max whitespace-nowrap ${x.className ?? ''}`}
          >
            {x.text}
          </span>
        ))}
      </span>
    </span>
  );
}
