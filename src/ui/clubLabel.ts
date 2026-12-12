import type { Club } from '../engine';

/** Nombre corto para vistas apretadas (tablas, cruces, marcador). Partidas viejas sin `displayName` usan el nombre completo. */
export function clubLabel(c: Pick<Club, 'name'> & { displayName?: string } | undefined, fallback = ''): string {
  return c ? (c.displayName ?? c.name) : fallback;
}
