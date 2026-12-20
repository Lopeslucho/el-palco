/**
 * Realismo: el motor de partidos comparado con el fútbol inglés real (openfootball/england, CC0).
 * Datos resumidos en `data/futbolInglesReal.json` (se regeneran con `scripts/futbol-real.py`).
 * Solo lee la partida: no toca el motor ni `g.rng`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createCareer, type Game, type TableRow, type Tier } from '../engine';
import { botWeek, competent } from './bots';

const TIERS_ALL: Tier[] = [1, 2, 3, 4, 5, 6];

interface RealDivision { partidos: number; local: number; empate: number; goles: number; cero_cero: number; pts38: { sixth: number; rel: number } }
const real = JSON.parse(readFileSync(new URL('./data/futbolInglesReal.json', import.meta.url), 'utf8')) as { divisiones: Record<string, RealDivision> };

interface Tally { n: number; home: number; draw: number; goals: number; homeGoals: number; awayGoals: number; nil: number }

/** Juega carreras con el bot competente y reconstruye cada resultado de liga desde la diferencia de la tabla. */
function simulate(seeds: number[]): { all: Tally; sixth: number[]; rel: number[] } {
  const all: Tally = { n: 0, home: 0, draw: 0, goals: 0, homeGoals: 0, awayGoals: 0, nil: 0 };
  const sixth: number[] = [];
  const rel: number[] = [];
  for (const seed of seeds) {
    const g: Game = createCareer({ seed });
    const season = g.season;
    while (!g.gameOver && g.season === season) {
      const wk = g.week;
      const before = wk >= 5 && wk <= 42 ? (structuredClone(g.tables) as Game['tables']) : null;
      botWeek(g, competent);
      if (!before || g.season !== season) continue;
      for (const t of TIERS_ALL) {
        for (const [h, a] of g.fixtures[t]?.[wk - 5] ?? []) {
          const bh = before[t][h] as TableRow, ah = g.tables[t][h] as TableRow;
          const ba = before[t][a] as TableRow, aa = g.tables[t][a] as TableRow;
          if (!bh || !ah || !ba || !aa || ah.p === bh.p) continue;
          const hg = ah.gf - bh.gf;
          const ag = aa.gf - ba.gf;
          all.n++;
          all.goals += hg + ag;
          all.homeGoals += hg;
          all.awayGoals += ag;
          if (hg > ag) all.home++;
          else if (hg === ag) all.draw++;
          if (hg + ag === 0) all.nil++;
        }
      }
      if (wk === 42) {
        for (const t of TIERS_ALL) {
          const pts = Object.values(g.tables[t]).map((r) => r.pts).sort((x, y) => y - x);
          sixth.push(pts[5]!);
          rel.push(pts[pts.length - 3]!);
        }
      }
    }
  }
  return { all, sixth, rel };
}

const realDivs = Object.values(real.divisiones);
const totalReal = realDivs.reduce((s, d) => s + d.partidos, 0);
const realAvg = (k: 'local' | 'empate' | 'goles' | 'cero_cero'): number => realDivs.reduce((s, d) => s + d[k] * d.partidos, 0) / totalReal;
const median = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
const realMedian = (k: 'sixth' | 'rel'): number => median(realDivs.map((d) => d.pts38[k]));

describe('Realismo del motor de partidos (fútbol inglés 2010–2025)', () => {
  const { all, sixth, rel } = simulate([901, 902, 903]);
  const pct = (x: number): number => (100 * x) / all.n;

  it('reconstruye suficientes partidos de liga', () => {
    expect(all.n).toBeGreaterThan(6000);
  });

  it('victorias de local y empates dentro de ±4 puntos porcentuales de la realidad', () => {
    expect(Math.abs(pct(all.home) - realAvg('local'))).toBeLessThan(4);
    expect(Math.abs(pct(all.draw) - realAvg('empate'))).toBeLessThan(4);
  });

  it('goles por partido dentro de ±0,3 y el local hace más goles que el visitante', () => {
    expect(Math.abs(all.goals / all.n - realAvg('goles'))).toBeLessThan(0.3);
    expect(all.homeGoals).toBeGreaterThan(all.awayGoals);
  });

  it('0-0 dentro de ±3 puntos porcentuales', () => {
    expect(Math.abs(pct(all.nil) - realAvg('cero_cero'))).toBeLessThan(3);
  });

  it('puntos del 6.º y de la línea de descenso dentro de ±6 de la realidad (38 fechas)', () => {
    expect(Math.abs(median(sixth) - realMedian('sixth'))).toBeLessThan(6);
    expect(Math.abs(median(rel) - realMedian('rel'))).toBeLessThan(6);
  });
});
