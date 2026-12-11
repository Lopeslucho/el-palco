/**
 * Persistencia de la partida: autoguardado en localStorage y exportar/importar JSON.
 * Es la única capa que toca el navegador; el motor nunca importa este archivo.
 */
import { migrateGame, type Game } from '../engine';

const SAVE_KEY = 'chairman-xi:partida:v1';

/** Validación mínima de forma para no cargar cualquier JSON como partida. */
export function isGame(value: unknown): value is Game {
  if (typeof value !== 'object' || value === null) return false;
  const g = value as Partial<Omit<Game, 'version'>> & { version?: number };
  return (
    (g.version === 1 || g.version === 2) &&
    typeof g.seed === 'number' &&
    typeof g.season === 'number' &&
    typeof g.week === 'number' &&
    typeof g.userId === 'string' &&
    typeof g.rng === 'object' &&
    g.rng !== null &&
    typeof g.clubs === 'object' &&
    g.clubs !== null &&
    g.userId in g.clubs
  );
}

export function saveGame(g: Game): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isGame(parsed) ? migrateGame(parsed) : null;
  } catch {
    return null;
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* sin almacenamiento disponible */
  }
}

export function hasSave(): boolean {
  return loadGame() !== null;
}

/** Descarga la partida como archivo JSON. */
export function exportGame(g: Game, clubShort: string): void {
  const blob = new Blob([JSON.stringify(g, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chairman-xi-${clubShort.toLowerCase()}-t${g.season}-s${g.week}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Lee un archivo JSON elegido por el usuario y lo valida como partida. */
export async function importGame(file: File): Promise<Game> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (!isGame(parsed)) throw new Error('El archivo no es una partida de Chairman XI.');
  return migrateGame(parsed);
}
