/**
 * Generador de textos por gramática (siguiente paso · historia, periodista y crónica). Puro: sin estado global,
 * sin `Math.random` y sin tocar `g.rng` (el azar sale del `RngState` que se le pasa, siempre una sub-semilla).
 *
 * - `#regla#` se reemplaza por una variante elegida de `grammar[regla]` (recursivo, con tope de profundidad).
 *   `#regla.cap#` la devuelve con la primera letra en mayúscula.
 * - `{var}` se reemplaza por `vars[var]` al final (sin volver a interpretar el valor); una variable que falta queda vacía.
 * - El resultado nunca contiene restos de `#` ni `{`: reglas desconocidas y llaves sueltas se descartan.
 */
import { pick, type RngState } from './rng';

export type Grammar = Record<string, readonly string[]>;
export type TextVars = Record<string, string | number>;

/** Profundidad máxima de reglas anidadas: más allá, la regla se descarta (evita bucles infinitos). */
export const TEXTGEN_MAX_DEPTH = 8;

const RULE = /#([A-Za-z_][\w]*)(?:\.(cap))?#/g;

function expandText(grammar: Grammar, text: string, rng: RngState, depth: number): string {
  if (depth >= TEXTGEN_MAX_DEPTH) return text.replace(RULE, '');
  return text.replace(RULE, (_m, name: string, mod: string | undefined) => {
    const options = grammar[name];
    if (!options || options.length === 0) return '';
    const out = expandText(grammar, pick(rng, options), rng, depth + 1);
    return mod === 'cap' ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
}

/** Limpia espacios dobles y signos pegados que dejan las reglas o variables vacías. */
function tidy(text: string): string {
  return text
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Expande la regla `origin` de la gramática con el azar de `rng` y las variables `vars`. */
export function expand(grammar: Grammar, origin: string, rng: RngState, vars: TextVars = {}): string {
  const options = grammar[origin];
  if (!options || options.length === 0) return '';
  const raw = expandText(grammar, pick(rng, options), rng, 0).replace(/#/g, '');
  // Las variables se reemplazan en una sola pasada: un valor con `#` o `{` no se vuelve a interpretar.
  // Lo que no sea `{var}` (llaves sueltas de la plantilla) se descarta.
  const out = raw
    .split(/(\{\w+\})/)
    .map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      return m ? String(vars[m[1] as string] ?? '') : part.replace(/[{}]/g, '');
    })
    .join('');
  return tidy(out);
}
