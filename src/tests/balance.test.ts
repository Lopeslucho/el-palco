/**
 * Invariantes de balance de largo plazo: 4 (solvencia de la IA), 8 (correlación OVR–tabla)
 * y 10 (25 temporadas estables y ascenso del bot competente de N6 a N1 en 13–24 temporadas).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { CALENDAR, TIER_LIST, TIERS, standings, teamOvr, userClub, type Game } from '../engine';
import { BOTS, botWeek, newBotCareer, solvent } from './bots';

const log = (s: string): void => console.log(s);

const SEEDS = [1, 2, 3, 4, 5, 6, 7];
const SEASONS = 25;

interface CareerRun {
  seed: number;
  reachedN1: number | null;
  solventAt10: number;
  aiAt10: number;
  problems: string[];
  path: string;
  correlations: number[];
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xs[i] as number) - mx;
    const dy = (ys[i] as number) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** Busca NaN, cajas no finitas y planteles por debajo de 16 en todos los clubes. */
function audit(g: Game, out: string[]): void {
  for (const c of Object.values(g.clubs)) {
    const nums = [c.balance, c.approval, c.fanbase, c.reputation, c.stadium.capacity, c.manager.confidence];
    if (nums.some((v) => !Number.isFinite(v))) out.push(`T${g.season} ${c.name}: valor no finito`);
    if (c.squad.length < 16) out.push(`T${g.season} ${c.name}: plantel de ${c.squad.length}`);
    for (const p of c.squad) {
      if (!Number.isFinite(p.ovr) || !Number.isFinite(p.wage) || !Number.isFinite(p.morale)) {
        out.push(`T${g.season} ${c.name}: jugador ${p.name} con NaN`);
        break;
      }
    }
  }
}

const runs: CareerRun[] = [];

beforeAll(() => {
  for (const seed of SEEDS) {
    const g = newBotCareer({ seed });
    const run: CareerRun = { seed, reachedN1: null, solventAt10: 0, aiAt10: 0, problems: [], path: '', correlations: [] };
    while (!g.gameOver && g.history.length < SEASONS) {
      const season = g.season;
      const ovrAtStart = new Map<string, number>();
      while (!g.gameOver && g.season === season) {
        // OVR de cada club al arrancar la liga (plantel armado tras la pretemporada).
        if (g.week === CALENDAR.leagueStart) for (const c of Object.values(g.clubs)) ovrAtStart.set(c.id, teamOvr(c));
        // Liga terminada (38 fechas): correlación OVR inicial → puntos, por división.
        if (g.week === CALENDAR.leagueEnd + 1) {
          for (const tier of TIER_LIST) {
            const rows = standings(g, tier);
            run.correlations.push(pearson(rows.map((r) => ovrAtStart.get(r.id) ?? 0), rows.map((r) => r.pts)));
          }
        }
        const week = g.week;
        botWeek(g, BOTS.competent);
        if (!g.gameOver && g.season === season && g.week === week) throw new Error('la semana no avanzó');
      }
      audit(g, run.problems);
      if (userClub(g).tier === 1 && run.reachedN1 === null) run.reachedN1 = g.history.length;
      if (g.history.length === 10) {
        const ai = Object.values(g.clubs).filter((c) => !c.isUser);
        run.aiAt10 = ai.length;
        run.solventAt10 = ai.filter(solvent).length;
      }
    }
    run.path = g.history.map((h) => `${TIERS[h.tier].code}:${h.position}`).join(' ');
    if (g.gameOver) run.path += ` · GAME OVER T${g.gameOver.season}: ${g.gameOver.reason}`;
    runs.push(run);
    log(`Inv10 seed ${seed}: N1 tras ${run.reachedN1 ?? '—'} temporadas · ${run.path}`);
  }
});

describe('Invariante 4 — solvencia de la IA', () => {
  it('al menos 85 % de los clubes IA son solventes tras 10 temporadas', () => {
    const measured = runs.filter((r) => r.aiAt10 > 0);
    expect(measured.length).toBeGreaterThan(0);
    for (const r of measured) {
      const share = r.solventAt10 / r.aiAt10;
      log(`Inv4 seed ${r.seed}: ${r.solventAt10}/${r.aiAt10} solventes (${(100 * share).toFixed(1)} %)`);
      expect(share).toBeGreaterThanOrEqual(0.85);
    }
  });
});

describe('Invariante 8 — correlación OVR → tabla', () => {
  it('r medio entre 0.65 y 0.80 en 38 fechas', () => {
    const all = runs.flatMap((r) => r.correlations);
    const mean = all.reduce((s, v) => s + v, 0) / all.length;
    const sorted = [...all].sort((a, b) => a - b);
    log(
      `Inv8: r medio ${mean.toFixed(3)} en ${all.length} tablas (p10 ${sorted[Math.floor(all.length * 0.1)]?.toFixed(2)}, p90 ${sorted[Math.floor(all.length * 0.9)]?.toFixed(2)})`,
    );
    expect(mean).toBeGreaterThanOrEqual(0.65);
    expect(mean).toBeLessThanOrEqual(0.8);
  });
});

describe('Invariante 10 — 25 temporadas estables y ascenso del bot competente', () => {
  it('sin crash, sin NaN y sin planteles por debajo de 16', () => {
    const problems = runs.flatMap((r) => r.problems);
    log(`Inv10 estabilidad: ${problems.length} problemas${problems.length ? ` (${problems.slice(0, 3).join('; ')})` : ''}`);
    expect(problems).toEqual([]);
  });

  it('el bot competente sube de N6 a N1 en 13–24 temporadas (mediana de las semillas)', () => {
    const years = runs.map((r) => r.reachedN1 ?? Number.POSITIVE_INFINITY).sort((a, b) => a - b);
    const median = years[Math.floor(years.length / 2)] as number;
    log(`Inv10 ascenso: temporadas hasta N1 = ${years.map((y) => (Number.isFinite(y) ? y : '—')).join(', ')} · mediana ${Number.isFinite(median) ? median : '—'}`);
    // Piso 13 (antes 14): decisión del usuario del 2026-12-20 para conservar los premios por ascenso ("hacerse rico de golpe").
    expect(median).toBeGreaterThanOrEqual(13);
    expect(median).toBeLessThanOrEqual(24);
  });
});
