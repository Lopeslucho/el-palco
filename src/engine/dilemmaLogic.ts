import { chance, int, pick, weighted, type RngState } from './rng';
import { CALENDAR, ECONOMY, MERCH_SELLOUT, SOUL, TIERS, type Tier } from './tiers.config';
import type { Club, Decision, Game, LedgerKey, Player } from './types';
import { INCOME_KEYS, credit, debit, pitchAfterEffect, pitchOf } from './economy';
import { bestXI } from './players';
import { applyManagerConfidence, addDecision, clamp, club as getClub, fmtExact, fmtExactWeekly, fmtOrdinal, positionOf, standings, userClub, winStreak, winlessRun } from './util';
import { soulRng } from './soulRng';
import { roundMoney } from './valuation';
import { type DilemmaCategory, type DilemmaMood, type Needs, type DilemmaOptionDef, type DilemmaDef, type DilemmaContext } from './dilemmaTypes';
import { DILEMMAS_A } from './dilemmaDataA';
import { DILEMMAS_B } from './dilemmaDataB';
import { DILEMMAS_C } from './dilemmaDataC';

export const DILEMMAS: readonly DilemmaDef[] = [...DILEMMAS_A, ...DILEMMAS_B, ...DILEMMAS_C];

export const DILEMMA_BY_ID: Readonly<Record<string, DilemmaDef>> = Object.fromEntries(DILEMMAS.map((d) => [d.id, d]));

/* ------------------------------------------------------------------ */
/* Contexto                                                            */
/* ------------------------------------------------------------------ */

export function inTiers(d: DilemmaDef, tier: Tier): boolean {
  return tier >= d.tiers[0] && tier <= d.tiers[1];
}

/** Protagonista del dilema, determinístico con la sub-semilla. */
function protagonist(rng: RngState, c: Club, needs: Needs | undefined): Player | null {
  if (!needs) return null;
  const xi = bestXI(c)
    .map((x) => x.player)
    .filter((p): p is Player => p !== null && p.id >= 0 && !p.loanFrom && p.injury <= 0); // id < 0: juvenil de emergencia (no es del plantel)
  const own = c.squad.filter((p) => !p.loanFrom && p.injury <= 0);
  switch (needs) {
    case 'starter':
      return xi.length ? pick(rng, xi) : null;
    case 'key': {
      const top = [...xi].sort((a, b) => b.ovr - a.ovr).slice(0, 3);
      return top.length ? pick(rng, top) : null;
    }
    case 'captain':
      return [...xi].sort((a, b) => b.seasonsAtClub - a.seasonsAtClub || b.age - a.age)[0] ?? null;
    case 'youth': {
      const ys = own.filter((p) => p.youth && p.age <= 21).sort((a, b) => b.pot - a.pot);
      return ys[0] ?? null;
    }
    case 'veteran': {
      const vs = xi.filter((p) => p.age >= 32).sort((a, b) => b.seasonsAtClub - a.seasonsAtClub);
      return vs[0] ?? null;
    }
    case 'keeper':
      return xi.find((p) => p.pos === 'POR') ?? null;
    case 'substitute': {
      // El mejor del banco (fuera del XI), sano y propio: el que más justifica reclamar minutos.
      const inXi = new Set(xi.map((p) => p.id));
      const bench = own.filter((p) => !inXi.has(p.id)).sort((a, b) => b.ovr - a.ovr).slice(0, 3);
      return bench.length ? pick(rng, bench) : null;
    }
  }
}

function fill(text: string, ctx: DilemmaContext): string {
  const rival = getClub(ctx.g, ctx.club.rivalClubId);
  return text
    .replaceAll('{playerName}', ctx.player?.name ?? 'Un titular')
    .replaceAll('{managerName}', ctx.club.manager.name)
    .replaceAll('{rival}', rival.name)
    .replaceAll('{winless}', String(ctx.winless))
    .replaceAll('{position}', fmtOrdinal(ctx.position))
    .replaceAll('{streak}', String(ctx.streak))
    .replaceAll('{injured}', String(ctx.injured));
}

/**
 * Estado de ánimo del club del usuario (puro, sin azar). Umbrales en `SOUL.dilemmas.mood`.
 * - crisis: sin ganar `badWinless` partidos seguidos, o en la zona de descenso, con la tabla ya en juego.
 * - éxito: `goodStreak` victorias seguidas, o en la pelea de arriba (`topZone`), sin estar en crisis.
 * - neutral: el resto, y toda la pretemporada.
 */
export function dilemmaMood(g: Game): DilemmaMood {
  const c = userClub(g);
  const M = SOUL.dilemmas.mood;
  const table = standings(g, c.tier);
  const row = table.find((r) => r.id === c.id);
  const played = row?.p ?? 0;
  const position = table.findIndex((r) => r.id === c.id) + 1;
  const tableCounts = played >= M.minPlayed;
  const top = tableCounts && position <= M.topZone;
  const bottom = tableCounts && position > table.length - M.bottomZone;
  const winless = winlessRun(c) >= M.badWinless;
  const streak = winStreak(c) >= M.goodStreak;
  // El puesto en la tabla manda: una racha contraria solo lo neutraliza, nunca lo invierte.
  if (top) return winless ? 'neutral' : 'exito';
  if (bottom) return streak ? 'neutral' : 'crisis';
  if (winless) return 'crisis';
  if (streak) return 'exito';
  return 'neutral';
}

/** Contexto de la semana para disparadores y textos. */
function buildContext(g: Game, player: Player | null): DilemmaContext {
  const u = userClub(g);
  return {
    g,
    club: u,
    tier: u.tier,
    week: g.week,
    position: positionOf(g, u.id),
    winless: winlessRun(u),
    streak: winStreak(u),
    injured: u.squad.filter((p) => !p.loanFrom && p.injury > 0).length,
    pitch: pitchOf(u),
    mood: dilemmaMood(g),
    player,
  };
}

/* ------------------------------------------------------------------ */
/* Montos                                                              */
/* ------------------------------------------------------------------ */
export function dilemmaAmount(o: DilemmaOptionDef, tier: Tier): number {
  return roundMoney(Math.abs(o.cost) * TIERS[tier].annualRevenue);
}

/** Monto exacto que se suma si «sale mal» una opción con `costRisk` (lo que se cobra y lo que se avisa antes de elegir). */
export function dilemmaRiskAmount(o: DilemmaOptionDef, tier: Tier): number {
  return o.effects.costRisk ? roundMoney(o.effects.costRisk[1] * TIERS[tier].annualRevenue) : 0;
}

function moneyText(o: DilemmaOptionDef, tier: Tier, p: Player | null): string {
  const e = o.effects;
  if (e.wageRaise && p) {
    const extra = o.cost !== 0 ? `${fmtExact(dilemmaAmount(o, tier))} + ` : '';
    return `${extra}+${fmtExactWeekly(Math.round(p.wage * e.wageRaise))}`;
  }
  if (e.extendYear && p) return `${fmtExactWeekly(p.wage)} un año más`;
  const amount = dilemmaAmount(o, tier);
  const base = o.cost < 0 ? `+${fmtExact(amount)}` : fmtExact(amount);
  if (e.costRisk) return `${base} (riesgo de ${fmtExact(dilemmaRiskAmount(o, tier))} más)`;
  return base;
}

export function optionConsequence(o: DilemmaOptionDef, tier: Tier, p: Player | null): string {
  return [moneyText(o, tier, p), ...o.tags].join(' · ');
}

/* ------------------------------------------------------------------ */
/* Ritmo                                                               */
/* ------------------------------------------------------------------ */
/** El mismo dilema no se repite dentro de la temporada. */
export function seenThisSeason(g: Game, id: string): boolean {
  return g.soul.dilemmaLog.some((l) => l.season === g.season && l.id === id);
}

/** Dilemas que pueden rellenar el ritmo en una división (sin contexto obligatorio). */
export function fillerPool(tier: Tier): DilemmaDef[] {
  return DILEMMAS.filter((d) => inTiers(d, tier) && !d.strict);
}

/** Semana en la que no aparece ningún dilema (pretemporada, cierre de ventanas, play-offs). */
export const isSilentWeek = (week: number): boolean => SOUL.dilemmas.silentWeeks.includes(week);

/** Semana del calendario en la que puede nacer un dilema (sin contar el intervalo mínimo entre dos). */
function dilemmaWeek(g: Game, week: number): boolean {
  const S = SOUL.dilemmas;
  return week >= (isFirstSeason(g) ? S.firstSeasonWeek : S.firstWeek) && week <= S.lastWeek && !isSilentWeek(week);
}

/** Ritmo de dilemas de una división. */
export interface DilemmaPace {
  perSeason: readonly [number, number];
  firstSeasonPerSeason: readonly [number, number];
  hardCap: number;
  /** Semanas mínimas entre dos dilemas. */
  gap: number;
  /** Solo club chico: separación máxima buscada (ver `SOUL.dilemmas.smallClub`). */
  maxSpacing?: number;
}

export function dilemmaPace(tier: Tier): DilemmaPace {
  const S = SOUL.dilemmas;
  return S.smallClub.tiers.includes(tier) ? S.smallClub : S;
}

/** Máximo de dilemas que todavía entran desde `from` respetando el intervalo mínimo (llenado temprano, óptimo). */
function slotsFrom(g: Game, from: number, gap: number): number {
  let n = 0;
  for (let w = from; w <= SOUL.dilemmas.lastWeek; w++) {
    if (!dilemmaWeek(g, w)) continue;
    n++;
    w += gap - 1;
  }
  return n;
}

/**
 * Chance de que hoy nazca un dilema: la mínima (`weeklyChance`) o la que reparte los que faltan en las semanas que
 * quedan (intervalo medio = semanas útiles / faltantes), así se esparcen por el año en vez de apretarse al final.
 */
function weeklyHazard(g: Game, need: number, gap: number): number {
  const S = SOUL.dilemmas;
  let left = 0;
  for (let w = g.week; w <= S.lastWeek; w++) if (dilemmaWeek(g, w)) left++;
  const spacing = left / Math.max(1, need);
  return clamp(1 / Math.max(1, spacing - gap + 1), S.weeklyChance, 1);
}

/**
 * Club chico: reparte los que faltan de forma pareja. Cede la semana si ya hay algo que decidir y la chance crece con
 * las semanas desde el último dilema (segura al llegar a la separación que corresponde); pasada `maxSpacing`, aparece.
 */
function smallClubDue(g: Game, rng: RngState, need: number, gap: number, maxSpacing: number, lastWeek: number | undefined): boolean {
  const S = SOUL.dilemmas;
  const since = g.week - (lastWeek ?? (isFirstSeason(g) ? S.firstSeasonWeek : S.firstWeek) - 1);
  if (since >= maxSpacing) return true;
  if (g.decisions.length > 0) return false;
  let left = 0;
  for (let w = g.week; w <= S.lastWeek; w++) if (dilemmaWeek(g, w)) left++;
  const interval = Math.max(gap, left / need);
  return chance(rng, clamp((since - gap + 1) / (interval - gap + 1), S.weeklyChance, 1));
}

/** Objetivo de la temporada, sorteado con una sub-semilla aislada (nunca consume `g.rng`). */
function seasonTarget(g: Game): number {
  const pace = dilemmaPace(userClub(g).tier);
  const [lo, hi] = isFirstSeason(g) ? pace.firstSeasonPerSeason : pace.perSeason;
  return int(soulRng(g, 'dilemma-target'), lo, hi);
}

/** Primera temporada de la carrera: arranque protegido. */
export const isFirstSeason = (g: Game): boolean => g.history.length === 0;

/**
 * Un dilema castiga el arranque si su opción equilibrada (la que se aplica si vence) cuesta más del 1 % del
 * ingreso anual o daña al plantel: bajas, lesiones, moral colectiva o desgaste.
 */
export function harshOnStart(def: DilemmaDef): boolean {
  const o = def.options.find((x) => x.id === def.balanced) ?? def.options[0];
  const e = o.effects;
  return (
    o.cost > SOUL.dilemmas.firstSeasonMaxCost ||
    (e.squadMorale ?? 0) < 0 ||
    (e.fatigue ?? 0) > 0 ||
    !!e.playerOut ||
    !!e.injuryRisk ||
    !!e.injuryAfterMatch ||
    !!e.outRisk ||
    (e.approval ?? 0) < -3
  );
}

export function dilemmasThisSeason(g: Game): number {
  return g.soul.dilemmaLog.filter((l) => l.season === g.season).length;
}

export interface DilemmaCandidate {
  def: DilemmaDef;
  player: Player | null;
  /** Peso en el sorteo: ánimo del momento, neutral y preferencia blanda por los no vistos la temporada pasada. */
  weight: number;
}

/**
 * Dilemas que podrían aparecer hoy para el club del usuario (determinístico con sub-semillas; no consume `g.rng`).
 * `ignoreWhen` es el recurso de último momento cuando el ritmo obliga y nada con contexto entra.
 */
export function dilemmaCandidates(g: Game, ignoreWhen = false): DilemmaCandidate[] {
  const S = SOUL.dilemmas;
  const u = userClub(g);
  const first = isFirstSeason(g);
  const mood = dilemmaMood(g);
  const rng = soulRng(g, 'dilemma-week');
  const out: DilemmaCandidate[] = [];
  for (const def of DILEMMAS) {
    if (!inTiers(def, u.tier) || seenThisSeason(g, def.id)) continue;
    if (ignoreWhen && def.strict) continue;
    // Éxito y crisis son excluyentes: en racha buena no aparecen los choques y en crisis no los pedidos de la bonanza.
    if (def.mood !== 'neutral' && def.mood !== mood) continue;
    // Arranque protegido: en la primera temporada no aparecen dilemas que castiguen caja o vestuario.
    if (first && !def.strict && harshOnStart(def)) continue;
    const player = protagonist(rng, u, def.needs);
    if (def.needs && !player) continue;
    if (!ignoreWhen && def.when && !def.when(buildContext(g, player))) continue;
    const seen = g.soul.dilemmaSeen[def.id];
    let weight = def.mood === mood ? S.moodWeight : 1;
    if (def.mood === 'neutral' && def.category === 'INSTITUCIONAL') weight *= S.institutionalWeight;
    if (seen !== undefined && g.season - seen === 1) weight *= S.lastSeasonWeight;
    out.push({ def, player, weight });
  }
  return out;
}

/**
 * Semana a semana (solo el club del usuario): ¿aparece un dilema? Devuelve la decisión creada o null.
 * Se llama al final de la semana, así el dilema queda en la bandeja para la semana siguiente.
 */
export function maybeDilemma(g: Game): Decision | null {
  const S = SOUL.dilemmas;
  if (g.soul.dilemmaTargetSeason !== g.season) {
    g.soul.dilemmaTarget = seasonTarget(g);
    g.soul.dilemmaTargetSeason = g.season;
  }
  const w = g.week;
  if (!dilemmaWeek(g, w)) return null;
  if (g.decisions.some((d) => d.kind === 'dilemma')) return null;
  const pace = dilemmaPace(userClub(g).tier);
  const done = dilemmasThisSeason(g);
  if (done >= pace.hardCap) return null;
  const need = g.soul.dilemmaTarget - done;
  const last = g.soul.dilemmaLog.filter((l) => l.season === g.season).at(-1);
  if (last && w - last.week < pace.gap) return null;
  const rng = soulRng(g, 'dilemma-pick');
  // Obligatorio cuando, salteando esta semana, ya no entran los que faltan con el intervalo mínimo.
  const forced = need > 0 && slotsFrom(g, w + 1, pace.gap) < need;
  let pool = dilemmaCandidates(g);
  // Los de contexto estricto (ultimátum, césped, lesiones, semifinal) tienen prioridad cuando aparece su contexto,
  // también pasado el objetivo (nunca más del tope duro).
  const ctxRng = soulRng(g, 'dilemma-ctx');
  const urgent = pool.filter((c) => c.def.strict && chance(ctxRng, c.def.odds ?? 1));
  if (urgent.length > 0) pool = urgent;
  else if (need <= 0) return null;
  else if (!forced) {
    if (pace.maxSpacing === undefined) {
      if (!chance(rng, weeklyHazard(g, need, pace.gap))) return null;
    } else if (!smallClubDue(g, rng, need, pace.gap, pace.maxSpacing, last?.week)) return null;
  }
  if (pool.length === 0 && forced) pool = dilemmaCandidates(g, true);
  if (pool.length === 0) return null;
  const { def, player } = weighted(
    rng,
    pool.map((c) => [c, c.weight] as const),
  );
  return createDilemma(g, def, player);
}

export function createDilemma(g: Game, def: DilemmaDef, player: Player | null): Decision {
  const u = userClub(g);
  const ctx = buildContext(g, player);
  g.soul.dilemmaSeen[def.id] = g.season;
  g.soul.dilemmaLog.push({ season: g.season, week: g.week, id: def.id });
  if (g.soul.dilemmaLog.length > SOUL.dilemmas.logMax) g.soul.dilemmaLog.splice(0, g.soul.dilemmaLog.length - SOUL.dilemmas.logMax);
  const amounts: Record<string, number> = {};
  for (const o of def.options) amounts[o.id] = dilemmaAmount(o, u.tier);
  return addDecision(g, {
    kind: 'dilemma',
    dilemmaId: def.id,
    playerId: player?.id ?? null,
    rivalId: u.rivalClubId,
    amounts,
    title: def.title,
    body: fill(def.text, ctx),
    options: def.options.map((o) => ({ id: o.id, label: o.label, consequence: optionConsequence(o, u.tier, player) })),
    defaultOption: def.balanced,
    expires: Math.min(CALENDAR.playoffFinal, g.week + SOUL.dilemmas.expiresIn),
  });
}

/* ------------------------------------------------------------------ */
/* Resolución                                                          */
/* ------------------------------------------------------------------ */
function payCost(c: Club, key: LedgerKey, amount: number, income: boolean): void {
  if (amount <= 0) return;
  if (income) {
    credit(c, key, amount);
    return;
  }
  // Un ingreso que se pierde se descuenta de su propio rubro.
  if (INCOME_KEYS.includes(key)) credit(c, key, -amount);
  else debit(c, key, amount);
}

export function resolveDilemma(g: Game, d: Extract<Decision, { kind: 'dilemma' }>, option: string): string {
  const def = DILEMMA_BY_ID[d.dilemmaId];
  if (!def) return 'El dilema ya no aplica.';
  const o = def.options.find((x) => x.id === option) ?? def.options.find((x) => x.id === def.balanced) ?? def.options[0];
  const u = userClub(g);
  const p = d.playerId !== null ? (u.squad.find((x) => x.id === d.playerId) ?? null) : null;
  const rng = soulRng(g, `dilemma-${def.id}-${o.id}`);
  const e = o.effects;
  const amount = d.amounts[o.id] ?? dilemmaAmount(o, u.tier);
  payCost(u, o.ledger, amount, o.cost < 0);
  const notes: string[] = [];
  if (e.approval) u.approval = clamp(u.approval + e.approval, 0, 100);
  if (e.confidence) applyManagerConfidence(u.manager, e.confidence);
  if (e.squadMorale) for (const q of u.squad) q.morale = clamp(q.morale + e.squadMorale, 0, 100);
  if (e.fatigue) u.fatigue = clamp(u.fatigue + e.fatigue, 0, 2.5);
  if (e.reputation) u.reputation = clamp(u.reputation + e.reputation, 0, 1);
  if (e.consumption) u.consumptionBoost = Math.min(ECONOMY.consumptionBoostMax, (u.consumptionBoost ?? 0) + e.consumption);
  if (e.pitch) u.stadium.pitch = pitchAfterEffect(u, e.pitch);
  if (e.poachBlock) g.soul.poachingSeason = g.season;
  if (e.merchBoost) u.merchBoost = Math.min(MERCH_SELLOUT.maxBoost, (u.merchBoost ?? 0) + e.merchBoost);
  if (e.backManager) g.soul.backedManager = { season: g.season, week: g.week, name: u.manager.name };
  if (e.protest && chance(rng, e.protest[0])) {
    u.approval = clamp(u.approval + e.protest[1], 0, 100);
    notes.push('La hinchada protestó en la tribuna.');
  }
  if (e.costRisk && chance(rng, e.costRisk[0])) {
    const extra = dilemmaRiskAmount(o, u.tier);
    payCost(u, o.ledger, extra, false);
    notes.push(`Salió mal: ${fmtExact(extra)} más.`);
  }
  if (p) {
    if (e.playerMorale) p.morale = clamp(p.morale + e.playerMorale, 0, 100);
    if (e.playerOut) p.injury = Math.max(p.injury, e.playerOut);
    if (e.injuryRisk && chance(rng, e.injuryRisk[0])) {
      p.injury = Math.max(p.injury, e.injuryRisk[1]);
      notes.push(`${p.name} se lesionó: ${e.injuryRisk[1]} semanas.`);
    }
    if (e.outRisk && chance(rng, e.outRisk[0])) {
      p.injury = Math.max(p.injury, e.outRisk[1]);
      notes.push(`${p.name} queda suspendido ${e.outRisk[1]} semanas.`);
    }
    if (e.injuryAfterMatch) g.soul.delayedInjury = { season: g.season, week: g.week + 1, playerId: p.id, chance: e.injuryAfterMatch[0], weeks: e.injuryAfterMatch[1] };
    if (e.wageRaise) {
      p.wage = Math.round(p.wage * (1 + e.wageRaise));
      p.underpaid = false;
      p.noRenew = false;
    }
    if (e.extendYear) p.years += 1;
    if (e.wantsOutChance && chance(rng, e.wantsOutChance)) {
      p.wantsOut = true;
      notes.push(`${p.name} pidió irse.`);
    }
  }
  return `${def.title}: ${o.label}.${notes.length ? ' ' + notes.join(' ') : ''}`;
}

/** Rótulo de contexto de un dilema en la bandeja (partidas viejas incluidas: sale del catálogo). */
export function dilemmaCategoryOf(d: Extract<Decision, { kind: 'dilemma' }>): DilemmaCategory {
  return DILEMMA_BY_ID[d.dilemmaId]?.category ?? 'INSTITUCIONAL';
}

/** Bots headless: opción equilibrada, determinística. */
export function balancedDilemmaOption(d: Extract<Decision, { kind: 'dilemma' }>): string {
  return DILEMMA_BY_ID[d.dilemmaId]?.balanced ?? d.defaultOption;
}
