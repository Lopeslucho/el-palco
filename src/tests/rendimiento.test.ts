/**
 * Bloque 5 · Fase 4: rendimiento visible. Selectores puros (`getTeamReadiness`, `getOptionImpact`, curso y estilo),
 * coherencia con `simulateMatch`, signos del impacto de los dilemas, extremos sin NaN y UI sin scroll lógico.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  READINESS,
  DILEMMAS,
  DILEMMA_BY_ID,
  MANAGER,
  MATCH,
  createCareer,
  createDilemma,
  getCourseImpact,
  getOptionImpact,
  getStyleChangeImpact,
  getTeamReadiness,
  lambdas,
  moraleWeeks,
  simulateMatch,
  sideFactors,
  bestXI,
  userClub,
  winChancePerPoint,
  winProbability,
  type Game,
  type OptionImpact,
  type Tier,
} from '../engine';
import { DecisionCard } from '../ui/decisions/DecisionCard';
import { fmtPoints, impactLine, impactParts } from '../ui/decisions/impact';
import { ReadinessScreen } from '../ui/squad/ReadinessScreen';
import { BOTS, botWeek } from './bots';

const noop = (() => '') as never;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function career(tier: Tier = 4, seed = 3, weeks = 15): Game {
  const g = createCareer({ seed, tier });
  while (g.week < weeks && !g.gameOver) botWeek(g, BOTS.competent);
  return g;
}

function numbers(o: unknown, path = ''): string[] {
  if (typeof o === 'number') return Number.isFinite(o) ? [] : [path];
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => numbers(v, `${path}.${k}`));
  return [];
}

describe('Estado del equipo (getTeamReadiness)', () => {
  const g = career();

  it('es puro: no muta la partida ni toca g.rng', () => {
    const before = JSON.stringify(g);
    const rngBefore = { ...g.rng };
    getTeamReadiness(g);
    const d = createDilemma(clone(g), DILEMMAS[0]!, null);
    getCourseImpact(g);
    getStyleChangeImpact(g, 'Directo');
    expect(d).toBeTruthy();
    expect(JSON.stringify(g)).toBe(before);
    expect(g.rng).toEqual(rngBefore);
  });

  it('los factores salen de las fórmulas del partido (simulateMatch)', () => {
    const c = clone(g);
    const u = userClub(c);
    const rival = Object.values(c.clubs).find((x) => !x.isUser && x.tier === u.tier && x.manager.style === u.manager.style)!;
    const r = getTeamReadiness(c);
    const played = simulateMatch(c, u, rival, { comp: 'Liga', round: '1', neutral: false, knockout: false });
    const det = played.result.bars.home.detail;
    const f = (k: string) => r.factors.find((x) => x.key === k)!.value;
    expect(f('moral')).toBeCloseTo(det.moral, 9);
    expect(f('form')).toBeCloseTo(det.form, 9);
    expect(f('tactic')).toBeCloseTo(det.tactic, 9);
    expect(f('home')).toBeCloseTo(det.home, 9);
    expect(f('physical')).toBeCloseTo(det.physical, 9);
    expect(r.level.ovr).toBeCloseTo(det.base, 9);
  });

  it('más moral → más rendimiento, en la magnitud del modelo (frecuencia de victorias)', () => {
    const lo = clone(g);
    const hi = clone(g);
    for (const p of userClub(lo).squad) p.morale = 25;
    for (const p of userClub(hi).squad) p.morale = 85;
    const mLo = getTeamReadiness(lo).factors.find((x) => x.key === 'moral')!.value;
    const mHi = getTeamReadiness(hi).factors.find((x) => x.key === 'moral')!.value;
    expect(mHi).toBeGreaterThan(mLo);
    // Misma moral rival: simulamos el mismo partido 2.500 veces con cada moral.
    const rate = (game: Game): number => {
      const u = userClub(game);
      const rival = Object.values(game.clubs).find((x) => !x.isUser && x.tier === u.tier)!;
      let w = 0;
      const n = 2500;
      for (let i = 0; i < n; i++) if (simulateMatch(game, u, rival, { comp: 'Liga', round: 'x', neutral: false, knockout: false }).result.winner === u.id) w++;
      return w / n;
    };
    const base = (game: Game) => {
      const u = userClub(game);
      const rival = Object.values(game.clubs).find((x) => !x.isUser && x.tier === u.tier)!;
      const f = sideFactors(u, bestXI(u), { home: true, neutral: false, opponent: rival });
      const fr = sideFactors(rival, bestXI(rival), { home: false, neutral: false, opponent: u });
      return f.base + f.moral + f.form + f.tactic + f.home + f.physical - (fr.base + fr.moral + fr.form + fr.tactic + fr.home + fr.physical);
    };
    const expected = winProbability(base(hi)) - winProbability(base(lo));
    const seen = rate(hi) - rate(lo);
    expect(seen).toBeGreaterThan(0);
    expect(Math.abs(seen - expected)).toBeLessThan(0.05);
  });

  it('1 punto de rendimiento ≈ 3,3 % de chance de ganar (número del modelo)', () => {
    const per = winChancePerPoint();
    expect(per).toBeGreaterThan(3);
    expect(per).toBeLessThan(3.6);
    expect(winProbability(1) - winProbability(0)).toBeCloseTo(per / 100, 1);
    expect(getTeamReadiness(g).winPerPoint).toBeCloseTo(per, 9);
    expect(lambdas(1)[0]).toBeGreaterThan(lambdas(0)[0]);
  });

  it('nivel del plantel en escala global y top de mejoras ordenado', () => {
    const r = getTeamReadiness(g);
    const all = Object.values(g.clubs).length;
    expect(r.level.of).toBe(all);
    expect(r.level.rank).toBeGreaterThanOrEqual(1);
    expect(r.level.rank).toBeLessThanOrEqual(all);
    expect(r.level.tierRank).toBeLessThanOrEqual(r.level.tierOf);
    expect(r.level.best).toBeGreaterThanOrEqual(r.level.ovr);
    expect(r.level.worst).toBeLessThanOrEqual(r.level.ovr);
    expect(r.pct).toBeGreaterThanOrEqual(0);
    expect(r.pct).toBeLessThanOrEqual(100);
    expect(r.factors.map((f) => f.key)).toEqual(['moral', 'form', 'tactic', 'home', 'physical']);
    expect(r.top.length).toBeLessThanOrEqual(READINESS.topImprovements);
    for (let i = 1; i < r.top.length; i++) expect(r.top[i - 1]!.gap).toBeGreaterThanOrEqual(r.top[i]!.gap);
    for (const f of r.factors) {
      expect(f.cause.length).toBeGreaterThan(0);
      expect(f.action.length).toBeGreaterThan(0);
    }
    expect(numbers(r)).toEqual([]);
  });

  it('extremos: todo en el piso o en el techo sin NaN ni fuera de rango', () => {
    const cases: ((g: Game) => void)[] = [
      (x) => {
        const u = userClub(x);
        u.approval = 0;
        u.fatigue = 2.5;
        u.manager.confidence = 0;
        u.manager.styleAdaptLeft = 6;
        u.stadium.pitch = 0.1;
        u.form = ['P', 'P', 'P', 'P', 'P'];
        for (const p of u.squad) {
          p.morale = 0;
          p.underpaid = true;
        }
      },
      (x) => {
        const u = userClub(x);
        u.approval = 100;
        u.fatigue = 0;
        u.manager.confidence = 100;
        u.manager.C = 99;
        u.stadium.pitch = 1;
        u.form = ['G', 'G', 'G', 'G', 'G'];
        for (const p of u.squad) p.morale = 100;
      },
      (x) => {
        const u = userClub(x);
        for (const p of u.squad) p.injury = 5;
        u.form = [];
      },
    ];
    for (const apply of cases) {
      const c = clone(g);
      apply(c);
      const r = getTeamReadiness(c);
      expect(numbers(r)).toEqual([]);
      expect(r.pct).toBeGreaterThanOrEqual(0);
      expect(r.pct).toBeLessThanOrEqual(100);
      for (const d of DILEMMAS.slice(0, 12)) {
        const dec = createDilemma(c, d, userClub(c).squad[0] ?? null);
        for (const o of dec.options) expect(numbers(getOptionImpact(c, dec.id, o.id)), `${d.id}/${o.id}`).toEqual([]);
      }
      expect(numbers(getCourseImpact(c))).toEqual([]);
      expect(numbers(getStyleChangeImpact(c, 'Posesión'))).toEqual([]);
    }
    const lo = clone(g);
    const hi = clone(g);
    cases[0]!(lo);
    cases[1]!(hi);
    expect(getTeamReadiness(hi).pct).toBeGreaterThan(getTeamReadiness(lo).pct);
  });
});

describe('Impacto de las opciones (getOptionImpact)', () => {
  it('es puro y devuelve null fuera de los dilemas', () => {
    const g = career();
    const d = createDilemma(g, DILEMMAS[0]!, userClub(g).squad[0] ?? null);
    const before = JSON.stringify(g);
    const rng = { ...g.rng };
    for (const o of d.options) getOptionImpact(g, d.id, o.id);
    expect(JSON.stringify(g)).toBe(before);
    expect(g.rng).toEqual(rng);
    expect(getOptionImpact(g, 999999, 'A')).toBeNull();
    expect(getOptionImpact(g, d.id, 'Z')).toBeNull();
  });

  it('signos correctos en los 3 tipos de dilema, en todas las divisiones', () => {
    for (const tier of [6, 4, 2, 1] as Tier[]) {
      const g = career(tier, 7, 12);
      for (const def of DILEMMAS.filter((x) => x.tiers[0] <= tier && tier <= x.tiers[1])) {
        const c = clone(g);
        const u = userClub(c);
        for (const p of u.squad) p.morale = 55; // lejos de los topes para ver el signo
        const d = createDilemma(c, def, u.squad.find((p) => p.pos === 'DEL') ?? u.squad[0]!);
        for (const o of def.options) {
          const i = getOptionImpact(c, d.id, o.id) as OptionImpact;
          const tag = `${def.id}/${o.id}`;
          expect(i, tag).not.toBeNull();
          expect(numbers(i), tag).toEqual([]);
          const e = o.effects;
          if (e.squadMorale && e.squadMorale > 0) expect(i.moral!.delta, tag).toBeGreaterThan(0);
          if (e.squadMorale && e.squadMorale < 0) expect(i.moral!.delta, tag).toBeLessThan(0);
          if (e.approval) expect(Math.sign(i.approval!.delta), tag).toBe(Math.sign(e.approval));
          if (e.confidence) expect(Math.sign(i.confidence!.delta), tag).toBe(Math.sign(e.confidence));
          if (e.fatigue && e.fatigue > 0) expect(i.performance.parts.physical, tag).toBeLessThanOrEqual(0);
          // El césped sigue el signo del efecto (sube con tope de resiembra, baja con piso).
          if (e.pitch && e.pitch > 0) expect(i.pitch?.delta ?? 0, tag).toBeGreaterThanOrEqual(0);
          if (e.pitch && e.pitch < 0) expect(i.pitch?.delta ?? 0, tag).toBeLessThan(0);
          if (e.squadMorale && e.squadMorale > 0 && !e.fatigue && !e.playerOut) expect(i.performance.parts.moral, tag).toBeGreaterThan(0);
          const cash = o.cost < 0 ? 1 : o.cost > 0 ? -1 : 0;
          expect(Math.sign(i.cash?.delta ?? 0), tag).toBe(cash);
        }
      }
    }
  });

  it('traduce a rendimiento: moral +4 vale lo que dice el modelo y dura ~3 semanas', () => {
    const g = career();
    const c = clone(g);
    const u = userClub(c);
    for (const p of u.squad) p.morale = 55;
    const def = { ...DILEMMAS[0]!, id: 'prueba-moral', options: [{ ...DILEMMAS[0]!.options[0], id: 'A', cost: 0, effects: { squadMorale: 6 } }, DILEMMAS[0]!.options[1]!] } as never;
    const d = createDilemma(c, def, null);
    const i = getOptionImpact(c, d.id, 'A');
    // El DILEMMA_BY_ID no conoce la plantilla de prueba: sin catálogo no hay impacto.
    expect(i).toBeNull();
    (DILEMMA_BY_ID as Record<string, unknown>)['prueba-moral'] = def;
    try {
      const j = getOptionImpact(c, d.id, 'A')!;
      expect(j.moral!.after - j.moral!.before).toBeCloseTo(6, 6);
      expect(j.performance.points).toBeCloseTo(6 / MATCH.moral.div, 6);
      expect(j.performance.weeks).toBe(moraleWeeks());
      expect(moraleWeeks()).toBe(3);
      expect(j.performance.winChancePct).toBeCloseTo(j.performance.points * winChancePerPoint(), 9);
    } finally {
      delete (DILEMMA_BY_ID as Record<string, unknown>)['prueba-moral'];
    }
  });

  it('el campo why de la opción se devuelve cuando existe', () => {
    const g = career();
    const def = DILEMMAS.find((x) => x.tiers[0] <= 4 && 4 <= x.tiers[1])!;
    const d = createDilemma(g, def, userClub(g).squad[0] ?? null);
    const o = def.options[0]!;
    const saved = o.why;
    try {
      expect(getOptionImpact(g, d.id, o.id)!.why).toBe(saved ?? null);
      (o as { why?: string }).why = 'Hoy: sube la moral. Después: baja la caja.';
      expect(getOptionImpact(g, d.id, o.id)!.why).toBe('Hoy: sube la moral. Después: baja la caja.');
    } finally {
      if (saved === undefined) delete (o as { why?: string }).why;
      else (o as { why?: string }).why = saved;
    }
  });

  it('curso del DT mejora y cambio de estilo cuesta', () => {
    const g = career();
    const course = getCourseImpact(g);
    expect(course.performance.points).toBeGreaterThanOrEqual(0);
    const style = getStyleChangeImpact(g, userClub(g).manager.style === 'Directo' ? 'Mixto' : 'Directo');
    expect(style.performance.points).toBeLessThan(0);
    expect(style.confidence!.delta).toBe(MANAGER.styleChangeConfidence);
    expect(style.performance.weeks).toBe(MANAGER.styleAdaptMatches);
  });
});

describe('UI de rendimiento (render)', () => {
  it('la línea de impacto no lleva montos (salvo el riesgo de costo, A3) y usa signo con coma decimal', () => {
    expect(fmtPoints(0.34)).toBe('+0,3');
    expect(fmtPoints(-1.5)).toBe('−1,5');
    const g = career();
    for (const def of DILEMMAS.filter((x) => x.tiers[0] <= 4 && 4 <= x.tiers[1])) {
      const c = clone(g);
      const d = createDilemma(c, def, userClub(c).squad[0] ?? null);
      for (const o of d.options) {
        const line = impactLine(getOptionImpact(c, d.id, o.id));
        // Auditoría F6 · A3: el único monto permitido es el del riesgo de costo («Riesgo 40 %: +£480»), exacto y solo si la opción lo tiene.
        const sinRiesgo = line.replace(/Riesgo \d+ %: \+£[\d.]+/, '');
        expect(sinRiesgo, `${def.id}/${o.id}`).not.toContain('£');
        expect(line.includes('Riesgo'), `${def.id}/${o.id}`).toBe(!!def.options.find((x) => x.id === o.id)?.effects.costRisk);
        expect(line, `${def.id}/${o.id}`).not.toContain('NaN');
        expect(impactParts(getOptionImpact(c, d.id, o.id)!).length).toBeLessThanOrEqual(6);
      }
    }
  });

  it('la tarjeta del dilema muestra el impacto y el why bajo cada opción', () => {
    const g = career();
    const def = DILEMMAS.find((x) => x.tiers[0] <= 4 && 4 <= x.tiers[1] && x.options.every((o) => o.effects.squadMorale || o.effects.approval))!;
    const c = clone(g);
    const d = createDilemma(c, def, userClub(c).squad[0] ?? null);
    c.decisions = [d];
    const o0 = def.options[0]!;
    (o0 as { why?: string }).why = 'Hoy: algo. Después: otra cosa.';
    try {
      const html = renderToStaticMarkup(createElement(DecisionCard, { game: c, d, act: noop, say: noop }));
      expect(html.split('data-impact').length - 1).toBeGreaterThanOrEqual(1);
      expect(html).toContain('Hoy: algo. Después: otra cosa.');
    } finally {
      delete (o0 as { why?: string }).why;
    }
  });

  it('Estado del equipo: Nivel, Estado en %, 3 mejoras, 5 factores de 44 px y sin scroll lógico', () => {
    const g = career();
    const html = renderToStaticMarkup(createElement(ReadinessScreen, { game: g, onBack: () => undefined }));
    expect(html).toContain('Nivel del plantel');
    expect(html).toMatch(/\d+ %/);
    expect(html.split('data-improvement=').length - 1).toBeLessThanOrEqual(3);
    expect(html.split('role="radio"').length - 1).toBe(5);
    expect(html.split('min-h-[44px]').length - 1).toBeGreaterThanOrEqual(5);
    expect(html).toContain('data-scroll-body="fixed"');
    expect(html).not.toContain('NaN');
    expect(html).toContain('de chance de ganar');
  });
});
