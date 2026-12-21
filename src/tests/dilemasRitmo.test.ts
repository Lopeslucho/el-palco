/**
 * Bloque 3 — dilemas contextuales: ritmo real en carrera (6–9 por temporada, 3 semanas entre dos, silencio en las
 * semanas cargadas, sin repetir dentro del año). Separado de `dilemasContextuales.test.ts` para que las carreras
 * completas corran en paralelo con el resto de la suite.
 */
import { describe, expect, it } from 'vitest';
import { SOUL, createCareer, dilemmaCandidates, isSilentWeek, maybeDilemma, type Game, type Tier } from '../engine';
import { BOTS, botWeek, newBotCareer } from './bots';

/** Partida a mitad de liga, sin decisiones pendientes ni dilemas registrados. */
function midSeason(seed: number, tier: Tier, week = 20): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  g.soul.dilemmaLog = [];
  g.soul.dilemmaSeen = {};
  return g;
}

/** Carreras completas (bot competente): registro de dilemas por temporada. */
interface Career {
  tier: Tier;
  seed: number;
  seasons: { season: number; entries: { week: number; id: string }[] }[];
}
let cache: Career[] | null = null;
function careers(): Career[] {
  if (cache) return cache;
  cache = [];
  for (const tier of [6, 4, 2] as Tier[]) {
    for (const seed of [1, 2, 3]) {
      const g = newBotCareer({ seed, tier });
      while (!g.gameOver && g.history.length < 4) botWeek(g, BOTS.competent);
      const done = [...new Set(g.history.map((h) => h.season))];
      cache.push({
        tier,
        seed,
        seasons: done.map((season) => ({ season, entries: g.soul.dilemmaLog.filter((l) => l.season === season).map(({ week, id }) => ({ week, id })) })),
      });
    }
  }
  return cache;
}

describe('Bloque 3 — ritmo en carrera completa', () => {
  it('promedio de 6–9 dilemas por temporada desde la T2 (nunca menos de 6 ni más de 10) y 6–8 en la T1 (desde la Sem 6), con la misma densidad semanal', () => {
    const per: number[] = [];
    const first: number[] = [];
    const firstGaps: number[] = [];
    const laterGaps: number[] = [];
    for (const c of careers()) {
      for (const [i, s] of c.seasons.entries()) {
        const n = s.entries.length;
        const t1 = i === 0;
        const [lo, hi] = t1 ? SOUL.dilemmas.firstSeasonPerSeason : [SOUL.dilemmas.perSeason[0], SOUL.dilemmas.hardCap];
        expect(n, `N${c.tier} seed ${c.seed} T${i + 1}`).toBeGreaterThanOrEqual(lo);
        expect(n, `N${c.tier} seed ${c.seed} T${i + 1}`).toBeLessThanOrEqual(hi);
        (t1 ? first : per).push(n);
        const gaps = t1 ? firstGaps : laterGaps;
        for (let k = 1; k < n; k++) gaps.push(s.entries[k]!.week - s.entries[k - 1]!.week);
      }
    }
    const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    const mean = avg(per);
    console.log(`(B3) dilemas por temporada: T2+ media ${mean.toFixed(2)} sobre ${per.length} temporadas (min ${Math.min(...per)}, max ${Math.max(...per)}); T1 media ${avg(first).toFixed(2)} (min ${Math.min(...first)}, max ${Math.max(...first)}); semanas entre dos: T1 ${avg(firstGaps).toFixed(2)}, T2+ ${avg(laterGaps).toFixed(2)}`);
    expect(per.length).toBeGreaterThanOrEqual(18);
    expect(mean).toBeGreaterThanOrEqual(6);
    expect(mean).toBeLessThanOrEqual(10);
    expect(avg(first)).toBeGreaterThanOrEqual(SOUL.dilemmas.firstSeasonPerSeason[0]);
    expect(avg(first)).toBeLessThanOrEqual(SOUL.dilemmas.firstSeasonPerSeason[1]);
    // T1 (Sem 6–42) no se comprime: la separación media no baja de la del resto de las temporadas.
    expect(avg(firstGaps)).toBeGreaterThanOrEqual(avg(laterGaps) - 0.25);
  });

  it('3 semanas de intervalo mínimo, silencio en semanas cargadas y cero repeticiones dentro de la temporada', () => {
    for (const c of careers()) {
      for (const s of c.seasons) {
        const ws = s.entries.map((e) => e.week);
        for (let i = 1; i < ws.length; i++) expect(ws[i]! - ws[i - 1]!, `N${c.tier} seed ${c.seed} T${s.season}`).toBeGreaterThanOrEqual(SOUL.dilemmas.gap);
        for (const e of s.entries) {
          expect(isSilentWeek(e.week), `semana ${e.week} es silencio (${e.id})`).toBe(false);
          expect(e.week).toBeGreaterThanOrEqual(SOUL.dilemmas.firstWeek);
          expect(e.week).toBeLessThanOrEqual(SOUL.dilemmas.lastWeek);
          expect(s.season === 1 ? e.week >= SOUL.dilemmas.firstSeasonWeek : true).toBe(true);
        }
        expect(new Set(s.entries.map((e) => e.id)).size, `N${c.tier} seed ${c.seed} T${s.season} repetido`).toBe(s.entries.length);
      }
    }
  });

  it('las semanas de silencio son pretemporada, cierre de ventanas y play-offs', () => {
    expect([...SOUL.dilemmas.silentWeeks].sort((a, b) => a - b)).toEqual([1, 4, 27, 43, 44]);
    const g = midSeason(2, 4, 10);
    for (const w of SOUL.dilemmas.silentWeeks) {
      g.week = w;
      g.decisions = [];
      g.soul.dilemmaTarget = SOUL.dilemmas.hardCap;
      g.soul.dilemmaTargetSeason = g.season;
      expect(maybeDilemma(g), `semana ${w}`).toBeNull();
    }
  });

  it('el mismo dilema no vuelve a salir dentro de la temporada, aunque la plantilla sea la única disponible', () => {
    const g = midSeason(2, 4, 20);
    const first = dilemmaCandidates(g)[0]!.def;
    g.soul.dilemmaLog.push({ season: g.season, week: g.week - 5, id: first.id });
    expect(dilemmaCandidates(g).map((c) => c.def.id)).not.toContain(first.id);
    // En otra temporada vuelve a estar disponible.
    g.season += 1;
    expect(dilemmaCandidates(g).map((c) => c.def.id)).toContain(first.id);
  });
});
