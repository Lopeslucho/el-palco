import { chance, createRng, hashSeed, next, poisson, weighted, type RngState } from './rng';
import { INJURIES, MATCH } from './tiers.config';
import type { Bars, Club, Comp, Game, MatchResult, Player, Result, SideFactors, Style } from './types';
import { approvalBand, medicalWeeks, pitchHomeFactor, pitchRiskFactor, trainingInjuryFactor } from './economy';
import { addNews } from './util';
import { xiMorale, xiOvr, type XISlot } from './players';
import { matchXI } from './rotation';
import { addMatchLoad, loadInjuryFactor, rotationInjuryFactor } from './load';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

const BEATS: Record<Style, Style> = { Posesión: 'Mixto', Mixto: 'Directo', Directo: 'Posesión' };

export function moraleDelta(morale: number): number {
  return clamp((morale - MATCH.moral.center) / MATCH.moral.div, MATCH.moral.min, MATCH.moral.max);
}

export function formDelta(form: readonly Result[]): number {
  const last = form.slice(-5);
  if (last.length === 0) return 0;
  const pts = last.reduce((s, r) => s + (r === 'G' ? 3 : r === 'E' ? 1 : 0), 0) / last.length;
  return clamp((pts - MATCH.form.avgPts) * MATCH.form.k * (last.length / 5), -MATCH.form.max, MATCH.form.max);
}

export function tacticDelta(club: Club, opponent: Club | null): number {
  const m = club.manager;
  let t = ((m.C - 50) / 49) * MATCH.tactic.max;
  if (opponent) {
    if (BEATS[m.style] === opponent.manager.style) t += MATCH.tactic.styleEdge;
    else if (BEATS[opponent.manager.style] === m.style) t -= MATCH.tactic.styleEdge;
  }
  if (m.confidence < MATCH.tactic.lowConfidence) t = Math.min(t, 0) - MATCH.tactic.lowConfidencePenalty;
  if (m.styleAdaptLeft > 0) t -= MATCH.tactic.styleChangePenalty;
  // Robo de DT: el que ya acordó irse a fin de temporada rinde algo menos en el banco.
  if (m.leaving) t -= MATCH.tactic.leavingPenalty;
  return clamp(t, -MATCH.tactic.max, MATCH.tactic.max);
}

export function physicalDelta(club: Club): number {
  const fit = club.squad.filter((p) => p.injury <= 0).length;
  const thin = Math.max(0, MATCH.physical.thinSquad - fit) * MATCH.physical.thinPenalty;
  return clamp(-(club.fatigue + thin), MATCH.physical.min, 0);
}

/** Ventaja de localía de un club: banda de aprobación × estado del césped. */
export function homeDelta(club: Club): number {
  return approvalBand(club.approval).home * pitchHomeFactor(club);
}

export function sideFactors(club: Club, xi: XISlot[], opts: { home: boolean; neutral: boolean; opponent: Club | null }): SideFactors {
  return {
    base: xiOvr(xi),
    moral: moraleDelta(xiMorale(xi)),
    form: formDelta(club.form),
    tactic: tacticDelta(club, opts.opponent),
    home: opts.home && !opts.neutral ? homeDelta(club) : 0,
    physical: physicalDelta(club),
  };
}

export function toBars(f: SideFactors): Bars {
  const moraleForm = f.moral + f.form;
  const tacticHomePhysical = f.tactic + f.home + f.physical;
  return { base: f.base, moraleForm, tacticHomePhysical, total: f.base + moraleForm + tacticHomePhysical, detail: f };
}

/** λ_L = clamp(1.25·e^(0.055·dR)), λ_V = clamp(1.25·e^(−0.055·dR)). */
export function lambdas(dR: number): [number, number] {
  return [
    clamp(MATCH.baseLambda * Math.exp(MATCH.k * dR), MATCH.lambdaHome[0], MATCH.lambdaHome[1]),
    clamp(MATCH.baseLambda * Math.exp(-MATCH.k * dR), MATCH.lambdaAway[0], MATCH.lambdaAway[1]),
  ];
}

function keeperOvr(xi: XISlot[]): number {
  const gk = xi.find((x) => x.pos === 'POR');
  return gk ? gk.eff : MATCH.missingPlayer;
}

export interface Shootout {
  home: number;
  away: number;
  homeWins: boolean;
  rounds: number;
}

/** Penales: 5 tiros + muerte súbita, ponderados por el arquero rival y la moral. Termina siempre. */
export function penaltyShootout(
  rng: RngState,
  home: { base: number; morale: number; keeper: number; total: number },
  away: { base: number; morale: number; keeper: number; total: number },
): Shootout {
  const P = MATCH.penalties;
  const prob = (s: typeof home, o: typeof home): number =>
    clamp(P.base - (o.keeper - s.base) * P.gkK + (s.morale - MATCH.moral.center) * P.moraleK, P.min, P.max);
  const ph = prob(home, away);
  const pa = prob(away, home);
  let h = 0;
  let a = 0;
  for (let i = 0; i < 5; i++) {
    if (chance(rng, ph)) h++;
    if (h > a + (5 - i) || a > h + (4 - i)) break;
    if (chance(rng, pa)) a++;
    if (h > a + (4 - i) || a > h + (4 - i)) break;
  }
  let rounds = 5;
  while (h === a && rounds < P.maxRounds) {
    rounds++;
    if (chance(rng, ph)) h++;
    if (chance(rng, pa)) a++;
  }
  if (h === a) {
    // Tope de seguridad: define el de mayor R_eff (sin bucles infinitos).
    if (home.total >= away.total) h++;
    else a++;
  }
  return { home: h, away: a, homeWins: h > a, rounds };
}

export interface MatchContext {
  comp: Comp;
  round: string;
  neutral: boolean;
  knockout: boolean;
}

export interface PlayedMatch {
  result: MatchResult;
  homeXI: XISlot[];
  awayXI: XISlot[];
}

export function simulateMatch(g: Game, home: Club, away: Club, ctx: MatchContext): PlayedMatch {
  const homeXI = matchXI(g, home, ctx.comp);
  const awayXI = matchXI(g, away, ctx.comp);
  const fh = sideFactors(home, homeXI, { home: true, neutral: ctx.neutral, opponent: away });
  const fa = sideFactors(away, awayXI, { home: false, neutral: ctx.neutral, opponent: home });
  const bh = toBars(fh);
  const ba = toBars(fa);
  const lam = lambdas(bh.total - ba.total);
  const hg = poisson(g.rng, lam[0]);
  const ag = poisson(g.rng, lam[1]);
  let pens: MatchResult['pens'] = null;
  let winner: string | null = hg > ag ? home.id : ag > hg ? away.id : null;
  if (ctx.knockout && hg === ag) {
    const so = penaltyShootout(
      g.rng,
      { base: fh.base, morale: xiMorale(homeXI), keeper: keeperOvr(homeXI), total: bh.total },
      { base: fa.base, morale: xiMorale(awayXI), keeper: keeperOvr(awayXI), total: ba.total },
    );
    pens = { home: so.home, away: so.away };
    winner = so.homeWins ? home.id : away.id;
  }
  return {
    result: {
      comp: ctx.comp,
      round: ctx.round,
      home: home.id,
      away: away.id,
      hg,
      ag,
      neutral: ctx.neutral,
      pens,
      winner,
      lambdas: lam,
      bars: { home: bh, away: ba },
      attendance: null,
    },
    homeXI,
    awayXI,
  };
}

const SCORER_W = { POR: 0.02, DEF: 0.6, MED: 2, DEL: 4 } as const;

/** Factor de edad del riesgo de lesión (31+ sube). */
export function injuryAgeFactor(age: number): number {
  for (const [max, f] of INJURIES.age) if (age <= max) return f;
  return (INJURIES.age[INJURIES.age.length - 1] as readonly [number, number])[1];
}

/**
 * Probabilidad de lesión de un titular en un partido (todos los clubes por igual): base × edad × carga (fatiga del
 * club) × césped del estadio (`venue`; cancha neutral = 1) × entrenamiento (coaching del DT) × cansancio del jugador × pedido de rotación.
 */
export function injuryChance(club: Club, p: Player, venue: Club | null): number {
  const load = 1 + INJURIES.fatigueK * club.fatigue;
  const pitch = venue ? pitchRiskFactor(venue) : 1;
  const training = 1 - (INJURIES.trainingK * (club.manager.C - 50)) / 49;
  return INJURIES.base * injuryAgeFactor(p.age) * load * pitch * training * trainingInjuryFactor(club) * loadInjuryFactor(p) * rotationInjuryFactor(club);
}

/**
 * Efectos posteriores: forma, apariciones, goles, lesiones, adaptación y fatiga.
 * Devuelve los goleadores en el orden en que se eligieron (uno por gol). Las lesiones usan un azar derivado propio.
 */
export function aftermath(g: Game, club: Club, xi: XISlot[], gf: number, ga: number, comp: Comp, venue: Club | null = null): Player[] {
  const res: Result = gf > ga ? 'G' : gf < ga ? 'P' : 'E';
  if (comp === 'Liga') {
    club.form.push(res);
    if (club.form.length > 5) club.form.shift();
  }
  const players = xi.map((x) => x.player).filter((p): p is Player => p !== null);
  for (const p of players) {
    p.apps++;
    if (comp === 'Liga') p.leagueApps = (p.leagueApps ?? p.apps - 1) + 1;
    if (p.adaptLeft > 0) p.adaptLeft--;
  }
  const scorers: Player[] = [];
  for (let i = 0; i < gf; i++) {
    if (players.length === 0) break;
    const s = weighted(g.rng, players.map((p) => [p, SCORER_W[p.pos]] as const));
    s.goals++;
    if (comp === 'Liga') s.leagueGoals = (s.leagueGoals ?? s.goals - 1) + 1;
    scorers.push(s);
  }
  for (const p of players) {
    if (p.id < 0) continue; // el juvenil de emergencia no es del plantel
    // Azar propio de lesiones, derivado de (semilla, temporada, semana, club, jugador, partido del jugador): no toca
    // g.rng, así agregar o calibrar lesiones nunca corre la secuencia de partidos, mercado ni creación de carrera.
    // `apps` (ya sumado) distingue dos partidos de la misma semana (semifinal y final de copa).
    const r = createRng(hashSeed(g.seed, 'lesion', g.season, g.week, club.id, p.id, p.apps));
    // El riesgo es con el cansancio con el que entró; el de este partido se suma después.
    const risk = injuryChance(club, p, venue);
    addMatchLoad(p);
    if (next(r) >= risk) continue;
    const weeks = medicalWeeks(club, weighted(r, INJURIES.weeks), r);
    // +1: la semana en curso se descuenta al cerrarla, así se pierde exactamente `weeks` semanas.
    p.injury = Math.max(p.injury, weeks + 1);
    if (club.isUser && p.id >= 0) addNews(g, `${p.name} se lesionó${comp === 'Liga' ? '' : ` (${comp})`}: ${weeks} ${weeks === 1 ? 'semana' : 'semanas'} de baja.`);
  }
  // El desgaste continental se aplica aparte (exactamente CONTINENTAL.fatigue).
  if (comp !== 'Liga' && comp !== 'Continental') club.fatigue = Math.min(-MATCH.physical.min, club.fatigue + MATCH.physical.cupFatigue);
  if (club.manager.styleAdaptLeft > 0) club.manager.styleAdaptLeft--;
  return scorers;
}
