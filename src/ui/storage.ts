/**
 * Persistencia de la partida: autoguardado en localStorage y exportar/importar JSON.
 * Es la única capa que toca el navegador; el motor nunca importa este archivo.
 */
import { migrateGame, type Game } from '../engine';
import { EMPTY_GUIDE, type GuideState } from './guide/tips';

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

/* ------------------------------------------------------------------ */
/* Respaldo opcional en un GitHub Gist privado                         */
/* ------------------------------------------------------------------ */

/**
 * Credenciales del respaldo en la nube. Viven SOLO en localStorage, bajo su propia clave:
 * nunca forman parte del objeto `Game` ni del JSON que se exporta o se sube.
 */
export interface GistCredentials {
  token: string;
  /** Vacío hasta que la primera subida crea el gist. */
  gistId: string;
}

export type GistUploadResult = { ok: true; gistId: string; created: boolean } | { ok: false; error: string };
export type GistDownloadResult = { ok: true; game: Game } | { ok: false; error: string };

const GIST_KEY = 'chairman-xi:gist:v1';
export const GIST_FILENAME = 'chairman-xi-partida.json';
const GIST_API = 'https://api.github.com/gists';
/** Una partida pesa ~1 MB: margen amplio para redes móviles lentas. */
const GIST_TIMEOUT_MS = 60_000;

const MSG_OFFLINE = 'Sin conexión: no se pudo contactar a GitHub. Revisá tu red e intentá de nuevo.';
const MSG_TIMEOUT = 'GitHub tardó demasiado en responder. Revisá tu conexión e intentá de nuevo.';
const MSG_NO_TOKEN = 'Falta el token de GitHub (Personal Access Token con permiso gist).';
const MSG_BAD_ID = 'El Gist ID no es válido: pegá el código que aparece al final de la dirección del gist.';

/**
 * Normaliza lo que el usuario pegó como Gist ID: acepta el ID suelto o la URL completa del gist.
 * Devuelve '' si está vacío y `null` si no parece un ID de gist.
 */
export function normalizeGistId(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  const path = trimmed.split(/[?#]/)[0] ?? '';
  const last = path.split('/').filter(Boolean).pop() ?? '';
  return /^[0-9a-z]{1,64}$/i.test(last) ? last : null;
}

export function loadGistCredentials(): GistCredentials | null {
  try {
    const raw = localStorage.getItem(GIST_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { token, gistId } = parsed as Record<string, unknown>;
    if (typeof token !== 'string' || token.trim() === '') return null;
    return { token, gistId: typeof gistId === 'string' ? (normalizeGistId(gistId) ?? '') : '' };
  } catch {
    return null;
  }
}

export function saveGistCredentials(creds: GistCredentials): boolean {
  try {
    const token = creds.token.trim();
    if (token === '') return false;
    localStorage.setItem(GIST_KEY, JSON.stringify({ token, gistId: normalizeGistId(creds.gistId) ?? '' }));
    return true;
  } catch {
    return false;
  }
}

export function clearGistCredentials(): void {
  try {
    localStorage.removeItem(GIST_KEY);
  } catch {
    /* sin almacenamiento disponible */
  }
}

type Fetched = { ok: true; res: Response } | { ok: false; error: string };

function timeoutSignal(): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(GIST_TIMEOUT_MS) : undefined;
}

/** `fetch` que nunca lanza: traduce los fallos de red a un mensaje en español. */
async function safeFetch(url: string, init: RequestInit): Promise<Fetched> {
  try {
    return { ok: true, res: await globalThis.fetch(url, { ...init, signal: timeoutSignal() }) };
  } catch (err) {
    const name = typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
    return { ok: false, error: name === 'TimeoutError' || name === 'AbortError' ? MSG_TIMEOUT : MSG_OFFLINE };
  }
}

function githubHeaders(token: string, withBody: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (withBody) headers['Content-Type'] = 'application/json';
  return headers;
}

/** Mensaje claro para cada respuesta de error de la API de GitHub. */
function httpError(res: Response, notFound: string): string {
  if (res.status === 401) return 'GitHub rechazó el token (401): es inválido o venció. Generá uno nuevo con permiso gist.';
  if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) {
    return 'GitHub limitó las solicitudes por un rato. Esperá unos minutos y volvé a intentar.';
  }
  if (res.status === 403) return 'El token no tiene permiso para usar gists (403). Revisá que tenga el permiso gist.';
  if (res.status === 404) return notFound;
  if (res.status === 413 || res.status === 422) return `GitHub rechazó el contenido del respaldo (${res.status}). Puede ser demasiado grande.`;
  if (res.status >= 500) return `GitHub no está respondiendo bien (${res.status}). Probá de nuevo más tarde.`;
  return `GitHub respondió con un error inesperado (${res.status}).`;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return (await res.json()) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Sube la partida a un gist PRIVADO. Sin Gist ID crea uno nuevo (POST); con ID lo actualiza (PATCH).
 * Si sale bien, guarda token e ID en localStorage y devuelve el ID.
 */
export async function uploadToGist(game: Game, creds: GistCredentials): Promise<GistUploadResult> {
  const token = creds.token.trim();
  if (token === '') return { ok: false, error: MSG_NO_TOKEN };
  const gistId = normalizeGistId(creds.gistId);
  if (gistId === null) return { ok: false, error: MSG_BAD_ID };

  // Solo la partida: token e ID viajan en la URL y los headers, nunca dentro del archivo.
  const content = JSON.stringify(game);
  const created = gistId === '';
  const files = { [GIST_FILENAME]: { content } };
  const description = `Chairman XI · respaldo de partida (temporada ${game.season}, semana ${game.week})`;
  const body = created ? { description, public: false, files } : { description, files };

  const fetched = await safeFetch(created ? GIST_API : `${GIST_API}/${encodeURIComponent(gistId)}`, {
    method: created ? 'POST' : 'PATCH',
    headers: githubHeaders(token, true),
    body: JSON.stringify(body),
  });
  if (!fetched.ok) return fetched;
  const { res } = fetched;
  if (!res.ok) {
    const notFound = created
      ? 'GitHub no dejó crear el gist (404): el token no tiene el permiso gist.'
      : 'No se encontró el gist (404). Revisá el Gist ID y que sea de la cuenta del token, o dejalo vacío para crear uno nuevo.';
    return { ok: false, error: httpError(res, notFound) };
  }

  const data = await readJson(res);
  const id = typeof data === 'object' && data !== null ? (data as { id?: unknown }).id : undefined;
  const finalId = typeof id === 'string' && id !== '' ? id : gistId;
  if (finalId === '') return { ok: false, error: 'GitHub no devolvió el ID del gist creado. Probá de nuevo.' };

  saveGistCredentials({ token, gistId: finalId });
  return { ok: true, gistId: finalId, created };
}

/**
 * Baja la partida del gist, la parsea y la valida con `isGame`.
 * Si el archivo es grande (`truncated`), lo pide completo a su `raw_url`.
 * Si sale bien, guarda las credenciales; la partida actual NO se toca acá.
 */
export async function downloadFromGist(creds: GistCredentials): Promise<GistDownloadResult> {
  const token = creds.token.trim();
  if (token === '') return { ok: false, error: MSG_NO_TOKEN };
  const gistId = normalizeGistId(creds.gistId);
  if (gistId === null) return { ok: false, error: MSG_BAD_ID };
  if (gistId === '') return { ok: false, error: 'Falta el Gist ID: subí la partida una vez o pegá el ID de tu gist.' };

  const fetched = await safeFetch(`${GIST_API}/${encodeURIComponent(gistId)}`, {
    method: 'GET',
    headers: githubHeaders(token, false),
    cache: 'no-store',
  });
  if (!fetched.ok) return fetched;
  const { res } = fetched;
  if (!res.ok) {
    return { ok: false, error: httpError(res, 'No se encontró el gist (404). Revisá el Gist ID y que sea de la cuenta del token.') };
  }

  const data = await readJson(res);
  const files = typeof data === 'object' && data !== null ? (data as { files?: unknown }).files : undefined;
  const file = typeof files === 'object' && files !== null ? (files as Record<string, unknown>)[GIST_FILENAME] : undefined;
  if (typeof file !== 'object' || file === null) {
    return { ok: false, error: `El gist no tiene el archivo ${GIST_FILENAME}. ¿Es el gist correcto?` };
  }
  const { content, truncated, raw_url: rawUrl } = file as { content?: unknown; truncated?: unknown; raw_url?: unknown };

  let text: string;
  if (truncated !== true && typeof content === 'string') {
    text = content;
  } else {
    if (typeof rawUrl !== 'string' || !rawUrl.startsWith('https://')) {
      return { ok: false, error: 'El archivo del gist vino incompleto y GitHub no dio cómo bajarlo entero.' };
    }
    // raw_url ya identifica la revisión; se pide sin el token (no hace falta y no sale de api.github.com).
    const raw = await safeFetch(rawUrl, { method: 'GET' });
    if (!raw.ok) return raw;
    if (!raw.res.ok) return { ok: false, error: `No se pudo bajar el archivo completo del gist (${raw.res.status}).` };
    try {
      text = await raw.res.text();
    } catch {
      return { ok: false, error: MSG_OFFLINE };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo del gist no es un JSON válido.' };
  }
  if (!isGame(parsed)) return { ok: false, error: 'El archivo del gist no es una partida de Chairman XI.' };

  saveGistCredentials({ token, gistId });
  return { ok: true, game: parsed };
}

/* ------------------------------------------------------------------ */
/* Guía («Cómo funciona»): lo visto por carrera y el interruptor de consejos */
/* ------------------------------------------------------------------ */

const GUIDE_KEY = 'chairman-xi:guia:v1';
const GUIDE_EVENT = 'chairman-xi:guia';

/** Clave por carrera: semilla + club del usuario (nada de esto vive en `Game` ni en el JSON exportado). */
export const guideKey = (g: Pick<Game, 'seed' | 'userId'>): string => `${GUIDE_KEY}:${g.seed}:${g.userId}`;

export function loadGuide(g: Pick<Game, 'seed' | 'userId'>): GuideState {
  try {
    const raw = localStorage.getItem(guideKey(g));
    if (!raw) return EMPTY_GUIDE;
    const p = JSON.parse(raw) as Partial<GuideState>;
    return { enabled: p.enabled !== false, seen: Array.isArray(p.seen) ? p.seen.filter((k): k is string => typeof k === 'string') : [] };
  } catch {
    return EMPTY_GUIDE;
  }
}

export function saveGuide(g: Pick<Game, 'seed' | 'userId'>, state: GuideState): void {
  try {
    localStorage.setItem(guideKey(g), JSON.stringify(state));
  } catch {
    /* sin almacenamiento: queda solo en memoria */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(GUIDE_EVENT));
}

/** Suscripción a cambios de la guía (otra pantalla marcó algo visto o tocó «Consejos»). Devuelve la baja. */
export function onGuideChange(fn: () => void): () => void {
  window.addEventListener(GUIDE_EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(GUIDE_EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}
