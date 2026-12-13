import { TIERS, VISUAL_POLISH, type Club, type Tier } from '../engine';
import type { FitVariant } from './FitText';

/** Nombre corto para vistas apretadas (tablas, cruces, marcador). Partidas viejas sin `displayName` usan el nombre completo. */
export function clubLabel(c: Pick<Club, 'name'> & { displayName?: string } | undefined, fallback = ''): string {
  return c ? (c.displayName ?? c.name) : fallback;
}

/** Nombre abreviado de la división («National North/South»), para cuando el oficial no entra. */
export function tierShortName(tier: Tier): string {
  return VISUAL_POLISH.tierShortName[tier] ?? TIERS[tier].name;
}

/**
 * Variantes de «N6 · División» de más larga a más corta, para FitText: nombre oficial, abreviatura limpia,
 * la abreviatura un punto más chica y, si nada entra, solo el código. `lead` antepone un rótulo opcional
 * («Tu club») que es lo primero que se resigna.
 */
export function tierVariants(tier: Tier, lead?: string, tight = 'text-[10px] tracking-[0.04em]'): FitVariant[] {
  const t = TIERS[tier];
  const full = `${t.code} · ${t.name}`;
  const short = `${t.code} · ${tierShortName(tier)}`;
  const out: FitVariant[] = [];
  if (lead) out.push({ text: `${lead} · ${full}` });
  out.push({ text: full });
  if (short !== full) out.push({ text: short });
  out.push({ text: short, className: tight });
  out.push({ text: t.code });
  return out;
}
