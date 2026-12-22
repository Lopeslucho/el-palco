/**
 * Bloque 5 · Fase 4: rendimiento visible. Selectores puros (no mutan `Game`, no tocan `g.rng`) que traducen moral,
 * forma, táctica, localía y físico a puntos de rendimiento con las mismas fórmulas del partido (`match.ts`), y el
 * antes → después estimado de una opción de dilema, del curso del DT o de un cambio de estilo.
 */
import { APPROVAL_BANDS, MANAGER, MANAGER_MARKET, MATCH, PLAYERS, READINESS, type Tier } from './tiers.config';
import type { Club, Game, Manager, Player, Style } from './types';
import { approvalBand, pitchAfterEffect, pitchHomeFactor, pitchOf } from './economy';
import { formDelta, homeDelta, lambdas, moraleDelta, physicalDelta, tacticDelta } from './match';
import { bestXI, usualXI, xiMorale, xiOvr } from './players';
import { clamp, fmtDecimal, userClub } from './util';
import { DILEMMA_BY_ID, dilemmaAmount, dilemmaRiskAmount } from './dilemmas';

/* ------------------------------------------------------------------ */
/* Chance de ganar por punto de rendimiento                            */
/* ------------------------------------------------------------------ */
function poissonPmf(lambda: number, k: number): number {
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

/** Probabilidad de ganar (0–1) con una diferencia de rendimiento `dR` (mismas lambdas que `simulateMatch`). */
export function winProbability(dR: number): number {
  const [lh, la] = lambdas(dR);
  const n = READINESS.goalsCap;
  let win = 0;
  for (let i = 0; i <= n; i++) {
    const ph = poissonPmf(lh, i);
    for (let j = 0; j < i; j++) win += ph * poissonPmf(la, j);
  }
  return win;
}

/** Puntos porcentuales de chance de ganar que vale 1 punto de rendimiento (alrededor de un partido parejo). */
export function winChancePerPoint(): number {
  return (winProbability(0.5) - winProbability(-0.5)) * 100;
}

/* ------------------------------------------------------------------ */
/* Estado del equipo                                                   */
/* ------------------------------------------------------------------ */
export type FactorKey = 'moral' | 'form' | 'tactic' | 'home' | 'physical';

export interface ReadinessFactor {
  key: FactorKey;
  label: string;
  /** Puntos de rendimiento que aporta hoy (con signo). */
  value: number;
  min: number;
  max: number;
  /** Cuánto de su rango útil está rindiendo (0–100). */
  pct: number;
  /** Lo que sumaría llevarlo a lo alcanzable (≥ 0). */
  gap: number;
  cause: string;
  action: string;
}

export interface SquadLevel {
  /** OVR medio del once (escala global, igual en todas las divisiones). */
  ovr: number;
  /** Puesto entre todos los clubes de todas las divisiones (1 = el mejor). */
  rank: number;
  of: number;
  best: number;
  worst: number;
  /** Puesto dentro de su división. */
  tierRank: number;
  tierOf: number;
  tierAvg: number;
}

export interface TeamReadiness {
  level: SquadLevel;
  /** Estado del equipo, 0–100 %: rendimiento actual frente al rango alcanzable de sus cinco factores. */
  pct: number;
  /** Suma de los cinco factores en puntos de rendimiento. */
  points: number;
  factors: ReadinessFactor[];
  /** Las mayores mejoras posibles, de mayor a menor. */
  top: ReadinessFactor[];
  /** Puntos porcentuales de chance de ganar por 1 punto de rendimiento. */
  winPerPoint: number;
}

const sgn = (v: number): string => (v > 0 ? '+' : '');

/** Rangos de cada factor, derivados de las constantes del partido. */
function factorRanges(): Record<FactorKey, [number, number]> {
  const homeMax = Math.max(...APPROVAL_BANDS.map((b) => b.home));
  const homeMin = Math.min(...APPROVAL_BANDS.map((b) => b.home));
  return {
    moral: [MATCH.moral.min, MATCH.moral.max],
    form: [-MATCH.form.max, MATCH.form.max],
    tactic: [-MATCH.tactic.max, MATCH.tactic.max],
    home: [homeMin, homeMax],
    physical: [MATCH.physical.min, 0],
  };
}

export function getSquadLevel(g: Game, club: Club = userClub(g)): SquadLevel {
  const all = Object.values(g.clubs).map((c) => ({ tier: c.tier, ovr: xiOvr(usualXI(c)), id: c.id }));
  const mine = xiOvr(usualXI(club));
  const same = all.filter((x) => x.tier === club.tier);
  return {
    ovr: mine,
    rank: 1 + all.filter((x) => x.ovr > mine + 1e-9).length,
    of: all.length,
    best: Math.max(...all.map((x) => x.ovr)),
    worst: Math.min(...all.map((x) => x.ovr)),
    tierRank: 1 + same.filter((x) => x.ovr > mine + 1e-9).length,
    tierOf: same.length,
    tierAvg: same.reduce((s, x) => s + x.ovr, 0) / Math.max(1, same.length),
  };
}

export function getTeamReadiness(g: Game, club: Club = userClub(g)): TeamReadiness {
  const xi = bestXI(club);
  const m = club.manager;
  const R = factorRanges();
  const moralAvg = xiMorale(xi);
  const underpaid = xi.filter((x) => x.player?.underpaid && !x.player.loanFrom).length;
  const fit = club.squad.filter((p) => p.injury <= 0).length;
  const band = approvalBand(club.approval);
  const pitchF = pitchHomeFactor(club);
  const last = club.form.slice(-5);

  const moral = moraleDelta(moralAvg);
  const form = formDelta(club.form);
  const tactic = tacticDelta(club, null);
  const home = homeDelta(club);
  const physical = physicalDelta(club);

  // Lo alcanzable: moral y localía hasta el tope; la forma no se compra (no suma mejora); la táctica hasta lo que da
  // el potencial del DT sin penalizaciones.
  const tacticReach = Math.min(MATCH.tactic.max, ((m.pot - 50) / 49) * MATCH.tactic.max);
  const reach: Record<FactorKey, number> = { moral: R.moral[1], form, tactic: tacticReach, home: R.home[1], physical: 0 };

  const moralCause =
    underpaid > 0
      ? `El once tiene moral ${Math.round(moralAvg)} (neutra ${MATCH.moral.center}): ${underpaid} ${underpaid === 1 ? 'titular mal pago' : 'titulares mal pagos'}.`
      : `El once tiene moral ${Math.round(moralAvg)} (neutra ${MATCH.moral.center}).`;
  const moralAction =
    underpaid > 0
      ? 'Subí el sueldo de los titulares mal pagos.'
      : moralAvg < MATCH.moral.center
        ? 'Ganá y rotá a los que no juegan.'
        : 'Seguí ganando y con sueldos al día.';

  const tacticCauses: string[] = [`DT con nivel táctico ${m.C}`];
  if (m.confidence < MATCH.tactic.lowConfidence) tacticCauses.push(`confianza ${Math.round(m.confidence)} (bajo ${MATCH.tactic.lowConfidence} juega con miedo)`);
  if (m.styleAdaptLeft > 0) tacticCauses.push(`${m.styleAdaptLeft} partidos de adaptación al nuevo estilo`);
  const tacticAction =
    m.confidence < MATCH.tactic.lowConfidence
      ? 'Respaldá al DT: sube con resultados.'
      : m.styleAdaptLeft > 0
        ? 'Esperá que termine la adaptación.'
        : m.C < m.pot
          ? 'Mandalo a capacitación o cambiá de DT.'
          : 'Ya rinde en su techo.';

  const homeCauses: string[] = [`Aprobación ${Math.round(club.approval)} (${band.name})`];
  if (pitchF < 1) homeCauses.push(`césped al ${Math.round(pitchOf(club) * 100)} %`);
  const homeAction =
    band.home < R.home[1] ? 'Subí la aprobación: ganá y cuidá precios.' : pitchF < 1 ? 'Resembrá el césped.' : 'Ya rinde en su techo.';

  const thin = Math.max(0, MATCH.physical.thinSquad - fit);
  const physCauses = [`Fatiga ${fmtDecimal(club.fatigue)}`];
  if (thin > 0) physCauses.push(`solo ${fit} sanos (mínimo ${MATCH.physical.thinSquad})`);

  const raw: Omit<ReadinessFactor, 'pct' | 'gap'>[] = [
    { key: 'moral', label: 'Moral', value: moral, min: R.moral[0], max: R.moral[1], cause: moralCause, action: moralAction },
    {
      key: 'form',
      label: 'Forma',
      value: form,
      min: R.form[0],
      max: R.form[1],
      cause: last.length ? `Últimos ${last.length}: ${last.join(' ')}.` : 'Todavía no hay partidos.',
      action: 'Sube con victorias: cuidá moral y físico.',
    },
    { key: 'tactic', label: 'Táctica', value: tactic, min: R.tactic[0], max: R.tactic[1], cause: `${tacticCauses.join('; ')}.`, action: tacticAction },
    { key: 'home', label: 'Localía', value: home, min: R.home[0], max: R.home[1], cause: `${homeCauses.join('; ')}.`, action: homeAction },
    {
      key: 'physical',
      label: 'Físico',
      value: physical,
      min: R.physical[0],
      max: R.physical[1],
      cause: `${physCauses.join('; ')}.`,
      action: physical < 0 ? 'Rotá y sumá jugadores si hay pocos sanos.' : 'El plantel llega descansado.',
    },
  ];
  const factors: ReadinessFactor[] = raw.map((f) => ({
    ...f,
    pct: f.max > f.min ? clamp(((f.value - f.min) / (f.max - f.min)) * 100, 0, 100) : 100,
    gap: Math.max(0, reach[f.key] - f.value),
  }));
  const points = factors.reduce((s, f) => s + f.value, 0);
  const lo = factors.reduce((s, f) => s + f.min, 0);
  const hi = factors.reduce((s, f) => s + f.max, 0);
  const top = factors
    .filter((f) => f.gap >= READINESS.noiseFloor)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, READINESS.topImprovements);
  return {
    level: getSquadLevel(g, club),
    pct: clamp(((points - lo) / (hi - lo)) * 100, 0, 100),
    points,
    factors,
    top,
    winPerPoint: winChancePerPoint(),
  };
}

/** Texto corto de una mejora: «Moral −1,7: pagá sueldos al día…». */
export function improvementText(f: ReadinessFactor): string {
  return `${f.label} ${sgn(f.value)}${fmtDecimal(f.value)}: ${f.action}`;
}

/* ------------------------------------------------------------------ */
/* Impacto estimado de una opción                                      */
/* ------------------------------------------------------------------ */
export interface StatChange {
  before: number;
  after: number;
  delta: number;
}

export interface PerformanceImpact {
  /** Puntos de rendimiento por partido (promedio local/visitante), con signo. */
  points: number;
  /** Semanas que dura el efecto dominante (null = mientras no cambien los resultados). */
  weeks: number | null;
  /** Puntos porcentuales de chance de ganar (≈ puntos × `winPerPoint`). */
  winChancePct: number;
  parts: { base: number; moral: number; tactic: number; home: number; physical: number };
}

export interface OptionImpact {
  /** Moral media del once. */
  moral: StatChange | null;
  confidence: StatChange | null;
  approval: StatChange | null;
  cash: StatChange | null;
  /** Estado del césped en %. */
  pitch: StatChange | null;
  fatigue: StatChange | null;
  performance: PerformanceImpact;
  /** Riesgo de costo extra de una opción de dilema («sale mal»): probabilidad y monto exacto que se sumaría. */
  costRisk?: { chance: number; amount: number };
  /** Efectos jugables en palabras (banda de aprobación, riesgos, umbrales de confianza). */
  gameplay: string[];
  why: string | null;
}

/** Rendimiento de partido de un club (promedio local/visitante) sin la forma y sin rival. */
function matchParts(c: Club): { base: number; moral: number; tactic: number; home: number; physical: number } {
  const xi = bestXI(c);
  return {
    base: xiOvr(xi),
    moral: moraleDelta(xiMorale(xi)),
    tactic: tacticDelta(c, null),
    home: homeDelta(c) * READINESS.homeShare,
    physical: physicalDelta(c),
  };
}

interface Change {
  moral?: number;
  playerMorale?: number;
  confidence?: number;
  approval?: number;
  fatigue?: number;
  pitch?: number;
  playerOut?: number;
  cash?: number;
  style?: Style;
  styleAdaptLeft?: number;
  manager?: Partial<Pick<Manager, 'C' | 'M' | 'S'>>;
}

function applyChange(u: Club, p: Player | null, ch: Change): Club {
  const squad = u.squad.map((q) => {
    let morale = q.morale + (ch.moral ?? 0);
    if (p && q.id === p.id) morale += ch.playerMorale ?? 0;
    const injury = p && q.id === p.id ? Math.max(q.injury, ch.playerOut ?? 0) : q.injury;
    return { ...q, morale: clamp(morale, 0, 100), injury };
  });
  // Misma fórmula que aplica el dilema (sube con tope o baja con piso).
  const pitch = ch.pitch ? pitchAfterEffect(u, ch.pitch) : pitchOf(u);
  return {
    ...u,
    squad,
    approval: clamp(u.approval + (ch.approval ?? 0), 0, 100),
    fatigue: clamp(u.fatigue + (ch.fatigue ?? 0), 0, -MATCH.physical.min),
    stadium: { ...u.stadium, pitch },
    manager: {
      ...u.manager,
      ...(ch.manager ?? {}),
      confidence: clamp(u.manager.confidence + (ch.confidence ?? 0), 0, 100),
      style: ch.style ?? u.manager.style,
      styleAdaptLeft: ch.styleAdaptLeft ?? u.manager.styleAdaptLeft,
    },
  };
}

const stat = (before: number, after: number): StatChange | null => (Math.abs(after - before) < 1e-9 ? null : { before, after, delta: after - before });

/** Semanas que tarda la moral en volver (queda `decayShare` del efecto): ln(share) / ln(1 − drift). */
export function moraleWeeks(): number {
  return Math.max(1, Math.round(Math.log(READINESS.decayShare) / Math.log(1 - PLAYERS.morale.drift)));
}

function compare(u: Club, p: Player | null, ch: Change, weeksHint: number | null, extra: { why?: string | null; gameplay?: string[] } = {}): OptionImpact {
  const after = applyChange(u, p, ch);
  const a = matchParts(u);
  const b = matchParts(after);
  const parts = { base: b.base - a.base, moral: b.moral - a.moral, tactic: b.tactic - a.tactic, home: b.home - a.home, physical: b.physical - a.physical };
  const points = parts.base + parts.moral + parts.tactic + parts.home + parts.physical;
  // Duración del efecto dominante: la moral vuelve sola, el físico se recupera de a `0,5` por semana, una baja dura lo que dura.
  const dom = (Object.entries(parts) as [keyof typeof parts, number][]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
  let weeks: number | null = null;
  if (dom && Math.abs(dom[1]) >= READINESS.noiseFloor) {
    if (dom[0] === 'moral') weeks = moraleWeeks();
    else if (dom[0] === 'physical') weeks = Math.max(1, Math.ceil(Math.abs(after.fatigue - u.fatigue) / MATCH.physical.decay));
    else if (dom[0] === 'base') weeks = weeksHint;
    else weeks = weeksHint;
  }
  const xiBefore = bestXI(u);
  const xiAfter = bestXI(after);
  const gameplay: string[] = [...(extra.gameplay ?? [])];
  const bandB = approvalBand(u.approval);
  const bandA = approvalBand(after.approval);
  if (bandA.name !== bandB.name)
    gameplay.push(`Aprobación ${bandB.name} → ${bandA.name}: asistencia ×${fmtDecimal(bandA.attendance, 2)}, localía ${fmtDecimal(bandB.home)} → ${fmtDecimal(bandA.home)}.`);
  const c0 = u.manager.confidence;
  const c1 = after.manager.confidence;
  if (c0 >= MATCH.tactic.lowConfidence && c1 < MATCH.tactic.lowConfidence) gameplay.push(`Confianza del DT bajo ${MATCH.tactic.lowConfidence}: juega con miedo (−${MATCH.tactic.lowConfidencePenalty} de táctica).`);
  if (c0 < MATCH.tactic.lowConfidence && c1 >= MATCH.tactic.lowConfidence) gameplay.push(`Confianza del DT sobre ${MATCH.tactic.lowConfidence}: el DT recupera la táctica.`);
  if (c0 >= MANAGER.resignBelow && c1 < MANAGER.resignBelow) gameplay.push(`Confianza del DT bajo ${MANAGER.resignBelow}: riesgo de renuncia.`);
  if (c0 >= MANAGER.ganarYaMin && c1 < MANAGER.ganarYaMin) gameplay.push(`Confianza bajo ${MANAGER.ganarYaMin}: no podés pedir «Ganar Ya».`);
  return {
    moral: stat(xiMorale(xiBefore), xiMorale(xiAfter)),
    confidence: stat(c0, c1),
    approval: stat(u.approval, after.approval),
    cash: ch.cash ? { before: u.balance, after: u.balance + ch.cash, delta: ch.cash } : null,
    pitch: stat(pitchOf(u) * 100, pitchOf(after) * 100),
    fatigue: stat(u.fatigue, after.fatigue),
    performance: { points, weeks, winChancePct: points * winChancePerPoint(), parts },
    gameplay,
    why: extra.why ?? null,
  };
}

const pct = (p: number): string => `${Math.round(p * 100)} %`;

/**
 * Antes → después estimado de una opción de dilema (y su traducción a rendimiento). Para el resto de las decisiones
 * devuelve null. No resuelve nada ni usa azar: los riesgos (lesión, protesta) van como probabilidades en `gameplay`.
 */
export function getOptionImpact(g: Game, decisionId: number, optionId: string): OptionImpact | null {
  const d = g.decisions.find((x) => x.id === decisionId);
  if (!d || d.kind !== 'dilemma') return null;
  const def = DILEMMA_BY_ID[d.dilemmaId];
  const o = def?.options.find((x) => x.id === optionId);
  if (!def || !o) return null;
  const u = userClub(g);
  const p = d.playerId !== null ? (u.squad.find((x) => x.id === d.playerId) ?? null) : null;
  const e = o.effects;
  const amount = d.amounts[o.id] ?? dilemmaAmount(o, u.tier as Tier);
  const gameplay: string[] = [];
  if (p && e.injuryRisk) gameplay.push(`${pct(e.injuryRisk[0])} de que ${p.name} se lesione (${e.injuryRisk[1]} sem).`);
  if (p && e.injuryAfterMatch) gameplay.push(`${pct(e.injuryAfterMatch[0])} de lesión larga tras el próximo partido (${e.injuryAfterMatch[1]} sem).`);
  if (p && e.outRisk) gameplay.push(`${pct(e.outRisk[0])} de que ${p.name} quede afuera ${e.outRisk[1]} sem.`);
  if (p && e.wantsOutChance) gameplay.push(`${pct(e.wantsOutChance)} de que ${p.name} pida irse.`);
  if (e.protest) gameplay.push(`${pct(e.protest[0])} de protesta de la hinchada (aprobación ${e.protest[1]}).`);
  const ch: Change = {
    ...(e.squadMorale ? { moral: e.squadMorale } : {}),
    ...(e.playerMorale ? { playerMorale: e.playerMorale } : {}),
    ...(e.confidence ? { confidence: e.confidence } : {}),
    ...(e.approval ? { approval: e.approval } : {}),
    ...(e.fatigue ? { fatigue: e.fatigue } : {}),
    ...(e.pitch ? { pitch: e.pitch } : {}),
    ...(e.playerOut ? { playerOut: e.playerOut } : {}),
    cash: o.cost < 0 ? amount : -amount,
  };
  const imp = compare(u, p, ch, e.playerOut ?? null, { why: o.why ?? null, gameplay });
  return e.costRisk ? { ...imp, costRisk: { chance: e.costRisk[0], amount: dilemmaRiskAmount(o, u.tier as Tier) } } : imp;
}

/** Capacitación del DT: mejora media de C y M (hasta su potencial) y su efecto en táctica y moral del plantel. */
export function getCourseImpact(g: Game): OptionImpact {
  const u = userClub(g);
  const m = u.manager;
  const [a, b] = MANAGER.courseGain;
  const mean = (a + b) / 2;
  const dC = Math.max(0, Math.min(m.pot, m.C + mean) - m.C);
  const dM = Math.max(0, Math.min(m.pot, m.M + mean) - m.M);
  const imp = compare(u, null, { manager: { C: m.C + dC, M: m.M + dM } }, null);
  // La mejora de M sube el objetivo de moral de todo el plantel ((M − 50) / 10) y la moral lo alcanza de a poco.
  const moralTarget = dM / 10;
  const moralPts = moraleDelta(xiMorale(bestXI(u)) + moralTarget) - moraleDelta(xiMorale(bestXI(u)));
  const points = imp.performance.points + moralPts;
  const [w1, w2] = MANAGER_MARKET.course.weeks;
  return {
    ...imp,
    performance: { ...imp.performance, points, weeks: null, winChancePct: points * winChancePerPoint(), parts: { ...imp.performance.parts, moral: moralPts } },
    gameplay: [`Termina en ${w1}–${w2} semanas; la mejora de nivel es permanente.`],
  };
}

/** Cambio de estilo del DT: −confianza y `styleAdaptMatches` partidos de adaptación con castigo táctico. */
export function getStyleChangeImpact(g: Game, style: Style): OptionImpact {
  const u = userClub(g);
  return compare(u, null, { confidence: MANAGER.styleChangeConfidence, style, styleAdaptLeft: MANAGER.styleAdaptMatches }, MANAGER.styleAdaptMatches, {
    gameplay: [`${MANAGER.styleAdaptMatches} partidos de adaptación al nuevo estilo.`],
  });
}
