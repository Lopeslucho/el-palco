/**
 * Objetivo de la temporada: qué se espera del presidente según el puesto esperado (`Club.expectedRank`, ranking
 * salarial de la división, fijado al empezar la temporada). Selector puro: no muta `g` ni toca `g.rng`. Los números
 * salen de las mismas constantes que usa el cierre (`season.ts`): `APPROVAL.positionK`, `MANAGER.seasonConfidenceK`,
 * ascenso, descenso y título. Umbrales y frases: `OBJECTIVE` en `tiers.config.ts`.
 */
import { APPROVAL, LATE_GAME, LOWEST_TIER, MANAGER, OBJECTIVE } from './tiers.config';
import { heatOf, titleMissPenalty } from './lateGame';
import { expectationLift } from './exigencias';
import type { Game, Tier } from './types';
import { fmtDecimal, fmtExact, positionOf, userClub } from './util';

export type ObjectiveKind = 'title' | 'promotion' | 'continental' | 'playoff' | 'mid' | 'survive';
/** Frente al puesto esperado: por encima (más de `onLine` puestos mejor), en línea (±`onLine`) o por debajo. */
export type ObjectiveStatus = 'above' | 'on' | 'below';

export interface SeasonObjective {
  kind: ObjectiveKind;
  tier: Tier;
  expectedRank: number;
  /** Frase completa de la meta («Mitad de tabla, cerca del 9°»). */
  text: string;
  /** Meta en pocas palabras, para la línea compacta de Club. */
  short: string;
  /** Puesto actual en la tabla; null antes de jugar la fecha 1. */
  position: number | null;
  /** Estado frente al puesto esperado; null antes de la fecha 1. */
  status: ObjectiveStatus | null;
  /** Puestos por encima (+) o por debajo (−) de lo esperado: esperado − actual. Null antes de la fecha 1. */
  gap: number | null;
  /** Si la temporada terminara hoy: ¿se cumple (en línea o mejor y sin descender)? Null antes de la fecha 1. */
  met: boolean | null;
  /** Qué mueve el cierre por la diferencia de puestos, si terminara hoy (aprobación y confianza del DT). */
  ifEndedToday: { approval: number; confidence: number } | null;
  /** Qué está en juego al cierre, una línea por consecuencia (con los números de las constantes). */
  stakes: string[];
}

const num = (v: number): string => (Number.isInteger(v) ? String(v) : fmtDecimal(v));
const fill = (tpl: string, vars: Record<string, string | number>): string => tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

/** Clase de meta según la división y el puesto esperado. */
export function objectiveKind(tier: Tier, expectedRank: number): ObjectiveKind {
  if (expectedRank <= OBJECTIVE.direct) return tier === 1 ? 'title' : 'promotion';
  if (tier === 1 && expectedRank <= OBJECTIVE.continental) return 'continental';
  if (tier > 1 && expectedRank <= OBJECTIVE.playoff) return 'playoff';
  return expectedRank >= OBJECTIVE.survive ? 'survive' : 'mid';
}

export function getSeasonObjective(g: Game): SeasonObjective {
  const u = userClub(g);
  const tier = u.tier;
  const exp = u.expectedRank;
  const kind = objectiveKind(tier, exp);
  const P = OBJECTIVE.phrases[kind];
  const vars = { slots: OBJECTIVE.continental, rank: exp };
  const played = g.tables[tier]?.[u.id]?.p ?? 0;
  const position = played > 0 ? positionOf(g, u.id) : null;
  const gap = position === null ? null : exp - position;
  const status: ObjectiveStatus | null = gap === null ? null : gap > OBJECTIVE.onLine ? 'above' : gap < -OBJECTIVE.onLine ? 'below' : 'on';
  const met = position === null || gap === null ? null : gap >= -OBJECTIVE.onLine && position < OBJECTIVE.relegationFrom;

  const stakes = [
    `Cada puesto sobre lo esperado (${exp}°) suma ${num(APPROVAL.positionK)} pts de aprobación y ${num(MANAGER.seasonConfidenceK)} de confianza del DT; cada uno por debajo los resta.`,
  ];
  const lift = expectationLift(g, u);
  if (lift > 0 && u.risen?.wageRank !== undefined)
    stakes.unshift(`Recién ascendidos: la hinchada espera más que tu masa salarial (puesto ${exp}° en vez del ${u.risen.wageRank}°).`);
  if (tier > 1) stakes.push(`Ascender: +${num(APPROVAL.promotion)} de aprobación y +${num(MANAGER.promotionConfidence)} de confianza del DT.`);
  stakes.push(`Salir campeón: +${num(APPROVAL.title)} de aprobación.`);
  const heat = heatOf(u);
  if (heat > 0) stakes.push(`La hinchada espera títulos (racha de ${heat}): no ganar la liga resta hasta ${num(Math.round(titleMissPenalty(u, 1 + LATE_GAME.fans.farRank) * 10) / 10)} pts más.`);
  stakes.push(
    tier === LOWEST_TIER
      ? 'Descender desde N6 termina la carrera (Game Over).'
      : `Descender: ${num(APPROVAL.relegation).replace('-', '−')} de aprobación y −${num(MANAGER.relegationConfidence)} de confianza del DT.`,
  );
  stakes.push(`El DT progresa si ascendés o terminás mejor que ${exp}°.`);
  if (u.sponsor?.kind === 'objective' && u.sponsor.target !== null && u.sponsor.bonus > 0)
    stakes.push(`Tu sponsor por objetivos paga ${fmtExact(u.sponsor.bonus)} si terminás ${u.sponsor.target}° o mejor.`);

  return {
    kind,
    tier,
    expectedRank: exp,
    text: fill(P.long, vars),
    short: fill(P.short, vars),
    position,
    status,
    gap,
    met,
    ifEndedToday: gap === null ? null : { approval: APPROVAL.positionK * gap, confidence: MANAGER.seasonConfidenceK * gap },
    stakes,
  };
}
