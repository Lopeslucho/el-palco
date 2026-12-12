/** Identidad del club del usuario en la portada: código del escudo y nombre corto derivados del nombre. */

/** Paleta curada de colores futboleros, calibrada para modo oscuro. */
export const CLUB_PALETTE: readonly { name: string; hex: string }[] = [
  { name: 'Rojo', hex: '#DC2626' },
  { name: 'Bordó', hex: '#7A263A' },
  { name: 'Azul real', hex: '#0057B8' },
  { name: 'Azul marino', hex: '#1D2D5C' },
  { name: 'Celeste', hex: '#6CABDD' },
  { name: 'Verde', hex: '#00843D' },
  { name: 'Verde lima', hex: '#6CC24A' },
  { name: 'Amarillo', hex: '#FFD200' },
  { name: 'Naranja', hex: '#F58220' },
  { name: 'Violeta', hex: '#6D28D9' },
  { name: 'Rosa', hex: '#DB2777' },
  { name: 'Gris acero', hex: '#64748B' },
  { name: 'Blanco', hex: '#FFFFFF' },
  { name: 'Negro', hex: '#111111' },
];

export const NAME_MAX = 24;
export const SHORT_MAX = 14;

/** Palabras que no aportan iniciales (FC, de, the…). */
const FILLER = new Set(['FC', 'AFC', 'AC', 'CF', 'SC', 'CA', 'CD', 'CLUB', 'DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL', 'Y', 'THE', 'OF', 'AND']);

function plainWords(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);
}

/** 2–3 letras para el escudo: iniciales de hasta 3 palabras, o las 3 primeras letras si es una sola. */
export function deriveCode(name: string): string {
  const all = plainWords(name);
  const words = all.filter((w) => !FILLER.has(w));
  const use = words.length > 0 ? words : all;
  if (use.length === 0) return '';
  if (use.length === 1) return (use[0] as string).slice(0, 3);
  return use
    .slice(0, 3)
    .map((w) => w[0])
    .join('');
}

/** Nombre para tablas y marcador: el nombre si entra en 14 caracteres; si no, sus primeras palabras. */
export function deriveShort(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length <= SHORT_MAX) return clean;
  let out = '';
  for (const w of clean.split(' ')) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > SHORT_MAX) break;
    out = next;
  }
  return out || `${clean.slice(0, SHORT_MAX - 1)}.`;
}

/** Limpia espacios y recorta al máximo permitido. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
}
