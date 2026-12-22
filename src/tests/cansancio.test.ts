/**
 * Cansancio por jugador y rotación (mejora 2): reglas, simetría IA/usuario, pedido al DT, alineación de Copa,
 * partidas sin los campos nuevos y extremos.
 */
import { describe, expect, it } from 'vitest';
import {
  addMatchLoad,
  afterCupMatch,
  aftermath,
  benchXI,
  bestXI,
  CALENDAR,
  createCareer,
  effectiveOvr,
  facilityEffectText,
  getDecisionConsequences,
  getRotationInfo,
  getUrgentDecisions,
  injuryChance,
  LOAD,
  MATCH,
  POSITIONS,
  loadGain,
  loadPenalty,
  loadRetention,
  migrateGame,
  offerCupLineup,
  plannedXI,
  recoverLoad,
  resolveDecision,
  setRotation,
  usualXI,
  userClub,
  type Club,
  type Game,
  type Player,
  type XISlot,
} from '../engine';
import { botWeek, competent } from './bots';

const ids = (xi: XISlot[]): number[] => xi.flatMap((x) => (x.player ? [x.player.id] : [])).sort((a, b) => a - b);
const clone = <T>(v: T): T => structuredClone(v);
const someClub = (g: Game): Club => Object.values(g.clubs).find((c) => !c.isUser)!;

/** Cansancio con el que sale a jugar tras `weeks` semanas de `perWeek` partidos sin descanso. */
function steadyLoad(club: Club, p: Player, weeks: number, perWeek = 1): number {
  const q = { ...p, load: undefined as number | undefined };
  for (let w = 0; w < weeks; w++) {
    for (let i = 0; i < perWeek; i++) addMatchLoad(q);
    recoverLoad(q, loadRetention(club));
  }
  return q.load ?? 0;
}

/** Avanza con el bot hasta la semana `week` (sin jugarla). */
function until(g: Game, week: number): void {
  while (!g.gameOver && g.week < week) botWeek(g, competent);
}

/** Copa a la vista: el usuario sigue vivo y arranca la semana `week` de copa. */
function cupWeek(seed: number): Game {
  const g = createCareer({ seed, tier: 3 });
  until(g, CALENDAR.cupWeeks[0]);
  g.decisions = g.decisions.filter((d) => d.kind !== 'cupLineup');
  g.cup.alive = [...new Set([...g.cup.alive, g.userId])];
  offerCupLineup(g);
  return g;
}

describe('Cansancio — reglas', () => {
  const g = createCareer({ seed: 5, tier: 3 });
  const c = userClub(g);
  const p = c.squad.find((x) => x.pos === 'MED')!;

  it('hasta el umbral no cuesta nada; después resta hasta el máximo', () => {
    expect(loadPenalty({})).toBe(0);
    expect(loadPenalty({ load: LOAD.free })).toBe(0);
    expect(loadPenalty({ load: (LOAD.free + LOAD.full) / 2 })).toBeCloseTo(LOAD.maxPenalty / 2, 1);
    expect(loadPenalty({ load: LOAD.full })).toBe(LOAD.maxPenalty);
    expect(loadPenalty({ load: LOAD.max })).toBe(LOAD.maxPenalty);
    expect(effectiveOvr({ ...p, load: 100 })).toBeCloseTo(effectiveOvr(p) - LOAD.maxPenalty, 6);
    expect(effectiveOvr({ ...p, load: 100 }, { ignoreLoad: true })).toBe(effectiveOvr(p));
  });

  it('cansa más con la edad y menos al arquero', () => {
    expect(loadGain({ age: 34, pos: 'MED' })).toBeGreaterThan(loadGain({ age: 32, pos: 'MED' }));
    expect(loadGain({ age: 32, pos: 'MED' })).toBeGreaterThan(loadGain({ age: 25, pos: 'MED' }));
    expect(loadGain({ age: 25, pos: 'POR' })).toBeLessThan(loadGain({ age: 25, pos: 'MED' }));
  });

  it('un partido por semana casi no se nota hasta los 29; con dos partidos o desde los 32, sí', () => {
    const at = (age: number, perWeek = 1): number => loadPenalty({ load: steadyLoad(c, { ...p, age }, 30, perWeek) });
    expect(at(27)).toBeLessThanOrEqual(0.3);
    expect(at(33)).toBeGreaterThanOrEqual(0.8);
    expect(at(35)).toBeGreaterThan(at(33));
    // Segundo partido de una semana de copa, viniendo de la rutina de una fecha por semana.
    const q = { ...p, age: 27, load: steadyLoad(c, { ...p, age: 27 }, 30) };
    addMatchLoad(q);
    expect(loadPenalty(q)).toBeGreaterThan(1.5);
  });

  it('el centro de entrenamiento descarga más rápido', () => {
    const trained: Club = { ...c, stadium: { ...c.stadium, training: { level: 10, opex: 0 } } };
    expect(loadRetention(trained)).toBeLessThan(loadRetention(c));
    expect(LOAD.trainingRecovery).toHaveLength(11);
  });

  it('la ficha del centro de entrenamiento dice que ayuda a recuperarse', () => {
    expect(facilityEffectText(c, 'training', 1)).toMatch(/recupera \+3 %/);
    expect(facilityEffectText(c, 'training', 10)).toMatch(/recupera \+19 %/);
  });

  it('el pedido de rotación mueve el riesgo de lesión: cuidar lo baja y «siempre los mejores» lo sube; la IA queda en el de siempre', () => {
    const careful: Club = { ...c, rotation: 'cuidar' };
    expect(injuryChance(careful, p, c)).toBeCloseTo(injuryChance(c, p, c) * LOAD.rotation.options.cuidar.injury, 12);
    expect(injuryChance({ ...c, rotation: 'titulares' }, p, c)).toBeCloseTo(injuryChance(c, p, c) * LOAD.rotation.options.titulares.injury, 12);
    // Sin este costo, pedir siempre los mejores convenía siempre (+2 a +3 puntos por temporada).
    expect(LOAD.rotation.options.titulares.injury).toBeGreaterThanOrEqual(1.3);
    expect(LOAD.rotation.options.cuidar.injury).toBeLessThan(1);
    expect(LOAD.rotation.options[LOAD.rotation.default].injury).toBe(1);
    expect(Object.values(g.clubs).every((x) => x.rotation === undefined)).toBe(true);
  });

  it('sube el riesgo de lesión', () => {
    expect(injuryChance(c, { ...p, load: 90 }, c)).toBeGreaterThan(injuryChance(c, p, c) * 1.5);
    expect(injuryChance(c, { ...p, load: LOAD.injury.from }, c)).toBeCloseTo(injuryChance(c, p, c), 12);
  });

  it('el DT rota al cansado; planificación y titulares habituales lo ignoran', () => {
    const club = clone(c);
    const usual = ids(usualXI(club));
    const planned = ids(plannedXI(club));
    for (const q of club.squad) if (usual.includes(q.id) && q.pos !== 'POR') q.load = 100;
    expect(ids(bestXI(club))).not.toEqual(usual);
    expect(ids(usualXI(club))).toEqual(usual);
    expect(ids(plannedXI(club))).toEqual(planned);
    expect(plannedXI(club).every((x) => !x.player || x.eff >= x.player.ovr - 6 - 3)).toBe(true);
  });
});

describe('Cansancio — todos los clubes por igual', () => {
  it('jugar suma lo mismo al usuario y a la IA, y la semana lo descarga', () => {
    const g = createCareer({ seed: 8, tier: 4 });
    for (const club of [userClub(g), someClub(g)]) {
      const xi = bestXI(club);
      aftermath(g, club, xi, 0, 0, 'Liga', null);
      for (const x of xi) if (x.player) expect(x.player.load).toBe(Math.round(loadGain(x.player) * 10) / 10);
    }
  });

  it('en una temporada rotan más jugadores y las lesiones siguen en 4–7 por plantel', () => {
    const g = createCareer({ seed: 21 });
    let injuries = 0;
    while (!g.gameOver && g.week <= CALENDAR.leagueEnd) {
      const before = new Map<number, number>();
      for (const c of Object.values(g.clubs)) for (const q of c.squad) before.set(q.id, q.injury);
      botWeek(g, competent);
      for (const c of Object.values(g.clubs)) for (const q of c.squad) if (q.injury > Math.max((before.get(q.id) ?? 0) - 1, 0)) injuries++;
    }
    const clubs = Object.values(g.clubs);
    const regulars = clubs.reduce((s, c) => s + c.squad.filter((q) => q.apps >= 5).length, 0) / clubs.length;
    expect(regulars).toBeGreaterThanOrEqual(16);
    expect(regulars).toBeLessThanOrEqual(20);
    expect(injuries / clubs.length).toBeGreaterThanOrEqual(4);
    expect(injuries / clubs.length).toBeLessThanOrEqual(7);
    // El receso recupera a todos.
    while (!g.gameOver && g.season === 1) botWeek(g, competent);
    expect(Object.values(g.clubs).every((c) => c.squad.every((q) => q.load === undefined))).toBe(true);
  });
});

describe('Cansancio — pedido al DT', () => {
  it('cuesta confianza (según la paciencia), tiene espera y no usa g.rng', () => {
    const g = createCareer({ seed: 9, tier: 3 });
    const u = userClub(g);
    u.manager.patience = 1.5;
    u.manager.confidence = 70;
    const rng = JSON.stringify(g.rng);
    const info = getRotationInfo(g);
    expect(info.current).toBe('equilibrado');
    expect(info.canChange).toBe(true);
    expect(info.confidenceCost).toBeCloseTo(LOAD.rotation.confidenceCost * 1.5, 6);
    expect(info.options.map((o) => o.id)).toEqual(['titulares', 'equilibrado', 'cuidar']);
    expect(setRotation(g, 'equilibrado').ok).toBe(false);
    expect(setRotation(g, 'cuidar').ok).toBe(true);
    expect(u.manager.confidence).toBeCloseTo(70 - info.confidenceCost, 6);
    const after = getRotationInfo(g);
    expect(after.current).toBe('cuidar');
    expect(after.canChange).toBe(false);
    expect(after.nextChange).toEqual({ season: 1, week: g.week + LOAD.rotation.cooldownWeeks });
    expect(setRotation(g, 'titulares').ok).toBe(false);
    g.week += LOAD.rotation.cooldownWeeks;
    expect(setRotation(g, 'titulares').ok).toBe(true);
    expect(JSON.stringify(g.rng)).toBe(rng);
  });

  it('cambia a quién elige, no cuánto rinde el cansado', () => {
    const g = createCareer({ seed: 9, tier: 3 });
    const u = userClub(g);
    for (const q of u.squad) if (ids(usualXI(u)).includes(q.id)) q.load = 45;
    const fit = (r: 'titulares' | 'equilibrado' | 'cuidar'): number => getRotationInfo(g).options.find((o) => o.id === r)!.rested.length;
    expect(fit('cuidar')).toBeGreaterThanOrEqual(fit('equilibrado'));
    expect(fit('cuidar')).toBeGreaterThan(fit('titulares'));
    for (const x of bestXI(u, { rotation: 'cuidar' })) if (x.player && x.player.pos === x.pos) expect(x.eff).toBe(effectiveOvr(x.player));
    const tired = getRotationInfo(g).tired;
    expect(tired.length).toBe(LOAD.rotation.tiredShown);
    expect(tired[0]!.load).toBe(45);
    expect(tired[0]!.penalty).toBe(loadPenalty({ load: 45 }));
  });
});

describe('Cansancio — Copa Nacional', () => {
  it('llega la decisión en la semana de copa, con 3 opciones y mixto por defecto', () => {
    const g = createCareer({ seed: 12, tier: 3 });
    until(g, CALENDAR.cupWeeks[0]);
    const d = g.decisions.find((x) => x.kind === 'cupLineup')!;
    expect(d.options.map((o) => o.id)).toEqual(['titulares', 'mixto', 'suplentes']);
    expect(d.defaultOption).toBe('mixto');
    expect(d.expires).toBe(CALENDAR.cupWeeks[0]);
    expect(getUrgentDecisions(g).some((x) => x.decisionId === d.id)).toBe(true);
    expect(getDecisionConsequences(g, d.id)!.options).toHaveLength(3);
    // Sin tocarla, al avanzar vence en «mixto».
    botWeek(g, competent);
    expect(g.decisions.some((x) => x.id === d.id)).toBe(false);
    expect(g.cupPlan?.choice).toBe('mixto');
  });

  it('no llega si el club ya quedó afuera, ni consume g.rng', () => {
    const g = cupWeek(13);
    const rng = JSON.stringify(g.rng);
    const d = g.decisions.find((x) => x.kind === 'cupLineup')!;
    resolveDecision(g, d.id, 'suplentes');
    expect(JSON.stringify(g.rng)).toBe(rng);
    g.cup.alive = g.cup.alive.filter((x) => x !== g.userId);
    expect(offerCupLineup(g)).toBeNull();
  });

  it('suplentes: descansan los habituales; titulares: juegan aunque estén cansados', () => {
    const g = cupWeek(14);
    const u = userClub(g);
    const usual = ids(usualXI(u));
    // En cada puesto, todos los que no son habituales juegan antes que un habitual.
    for (const pos of POSITIONS) {
      const spare = u.squad.filter((q) => q.pos === pos && q.injury <= 0 && !usual.includes(q.id));
      const playing = benchXI(u).filter((x) => x.pos === pos && x.player && !usual.includes(x.player.id));
      expect(playing.length).toBeGreaterThanOrEqual(Math.min(spare.length, MATCH.formation[pos]));
    }
    for (const q of u.squad) if (usual.includes(q.id)) q.load = 100;
    expect(ids(bestXI(u, { rotation: 'usual' }))).toEqual(usual);
  });

  it('con suplentes: moral para los que juegan y enojo de la hinchada solo si quedan afuera', () => {
    const g = cupWeek(14);
    const u = userClub(g);
    resolveDecision(g, g.decisions.find((x) => x.kind === 'cupLineup')!.id, 'suplentes');
    const xi = benchXI(u);
    const usual = ids(usualXI(u));
    for (const q of u.squad) q.morale = 50;
    u.approval = 60;
    afterCupMatch(g, xi, true);
    expect(u.approval).toBe(60);
    for (const x of xi) expect(x.player!.morale).toBe(usual.includes(x.player!.id) ? 50 : 50 + LOAD.cup.benchMorale);
    afterCupMatch(g, xi, false);
    expect(u.approval).toBe(60 - LOAD.cup.exitApproval);
    // Con otra alineación no pasa nada.
    g.cupPlan = { season: g.season, week: g.week, choice: 'mixto' };
    afterCupMatch(g, xi, false);
    expect(u.approval).toBe(60 - LOAD.cup.exitApproval);
  });

  it('cada opción cambia quién juega la copa', () => {
    const base = cupWeek(14);
    const usual = ids(usualXI(userClub(base)));
    const play = (option: string): { g: Game; starters: number } => {
      const g = clone(base);
      const d = g.decisions.find((x) => x.kind === 'cupLineup')!;
      resolveDecision(g, d.id, option);
      const before = new Map(userClub(g).squad.map((q) => [q.id, q.apps]));
      botWeek(g, competent);
      const starters = userClub(g).squad.filter((q) => usual.includes(q.id)).reduce((s, q) => s + q.apps - (before.get(q.id) ?? 0), 0);
      return { g, starters };
    };
    const first = play('titulares');
    const bench = play('suplentes');
    expect(first.starters).toBeGreaterThan(bench.starters);
  });
});

describe('Cansancio — partidas viejas y extremos', () => {
  it('una partida sin los campos nuevos carga y avanza; valores inválidos se descartan', () => {
    const g = createCareer({ seed: 15 });
    const old = migrateGame(clone(g));
    expect(userClub(old).rotation).toBeUndefined();
    expect(old.cupPlan).toBeUndefined();
    const bad = clone(g);
    const u = userClub(bad);
    u.squad[0]!.load = Number.NaN;
    u.squad[1]!.load = 500;
    (u as { rotation?: string }).rotation = 'nunca';
    u.rotationChange = { season: Number.NaN, week: 1 };
    (bad as { cupPlan?: unknown }).cupPlan = { season: 1, week: 1, choice: 'x' };
    migrateGame(bad);
    expect(u.squad[0]!.load).toBeUndefined();
    expect(u.squad[1]!.load).toBe(LOAD.max);
    expect(u.rotation).toBeUndefined();
    expect(u.rotationChange).toBeUndefined();
    expect(bad.cupPlan).toBeUndefined();
  });

  it('16 jugadores agotados: siempre salen 11 y la temporada no se traba', () => {
    const g = createCareer({ seed: 16, tier: 6 });
    const u = userClub(g);
    u.squad = [...usualXI(u).flatMap((x) => (x.player ? [x.player] : [])), ...u.squad].filter((p, i, a) => a.indexOf(p) === i).slice(0, 16);
    for (const q of u.squad) q.load = 100;
    for (const r of ['titulares', 'equilibrado', 'cuidar'] as const) {
      u.rotation = r;
      for (const xi of [bestXI(u), benchXI(u)]) {
        expect(xi).toHaveLength(11);
        expect(new Set(ids(xi)).size).toBe(11);
      }
    }
    for (let i = 0; i < 12 && !g.gameOver; i++) {
      for (const q of userClub(g).squad) q.load = 100;
      botWeek(g, competent);
    }
    expect(g.week).toBeGreaterThan(12);
  });
});
