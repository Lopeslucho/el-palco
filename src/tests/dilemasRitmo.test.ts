/**
 * Bloque 3 — dilemas contextuales: ritmo real en carrera (N4–N1: 6–9 por temporada y 3 semanas entre dos; club chico
 * N6–N5: 9–11 y 2 semanas, según `dilemmaPace`; silencio en las semanas cargadas, sin repetir dentro del año). Separado de `dilemasContextuales.test.ts` para que las carreras
 * completas corran en paralelo con el resto de la suite.
 */
import { describe, expect, it } from 'vitest';
import { SOUL, createCareer, dilemmaCandidates, dilemmaPace, isSilentWeek, maybeDilemma, type Game, type Tier } from '../engine';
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
  seasons: { season: number; tier: Tier; entries: { week: number; id: string }[] }[];
}
let cache: Career[] | null = null;
function careers(): Career[] {
  if (cache) return cache;
  cache = [];
  for (const tier of [6, 4, 2] as Tier[]) {
    for (const seed of [1, 2, 3]) {
      const g = newBotCareer({ seed, tier });
      while (!g.gameOver && g.history.length < 4) botWeek(g, BOTS.competent);
      cache.push({
        tier,
        seed,
        seasons: g.history.map(({ season, tier: t }) => ({ season, tier: t, entries: g.soul.dilemmaLog.filter((l) => l.season === season).map(({ week, id }) => ({ week, id })) })),
      });
    }
  }
  return cache;
}

describe('Bloque 3 — ritmo en carrera completa', () => {
  it('cada temporada entra en el ritmo de su división (N4–N1 6–9, N6–N5 9–11) y la primera no se comprime', () => {
    const groups = (): { per: number[]; first: number[]; firstGaps: number[]; laterGaps: number[] } => ({ per: [], first: [], firstGaps: [], laterGaps: [] });
    const big = groups();
    const small = groups();
    for (const c of careers()) {
      for (const [i, s] of c.seasons.entries()) {
        const n = s.entries.length;
        const t1 = i === 0;
        const pace = dilemmaPace(s.tier);
        const out = pace.maxSpacing === undefined ? big : small;
        // Los de contexto pueden pasar el objetivo hasta el tope duro (en la T1 del club grande nunca pasó de su rango).
        const lo = (t1 ? pace.firstSeasonPerSeason : pace.perSeason)[0];
        const hi = t1 && out === big ? pace.firstSeasonPerSeason[1] : pace.hardCap;
        expect(n, `N${s.tier} seed ${c.seed} T${i + 1}`).toBeGreaterThanOrEqual(lo);
        expect(n, `N${s.tier} seed ${c.seed} T${i + 1}`).toBeLessThanOrEqual(hi);
        (t1 ? out.first : out.per).push(n);
        const gaps = t1 ? out.firstGaps : out.laterGaps;
        for (let k = 1; k < n; k++) gaps.push(s.entries[k]!.week - s.entries[k - 1]!.week);
      }
    }
    const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    for (const [name, r, tier, minSeasons] of [['N4–N1', big, 4, 18], ['N6–N5', small, 6, 6]] as const) {
      const pace = dilemmaPace(tier);
      const mean = avg(r.per);
      console.log(`(B3 ${name}) dilemas por temporada: T2+ media ${mean.toFixed(2)} sobre ${r.per.length} temporadas (min ${Math.min(...r.per)}, max ${Math.max(...r.per)}); T1 media ${avg(r.first).toFixed(2)} (min ${Math.min(...r.first)}, max ${Math.max(...r.first)}); semanas entre dos: T1 ${avg(r.firstGaps).toFixed(2)}, T2+ ${avg(r.laterGaps).toFixed(2)}`);
      expect(r.per.length, name).toBeGreaterThanOrEqual(minSeasons);
      expect(mean, name).toBeGreaterThanOrEqual(pace.perSeason[0]);
      expect(mean, name).toBeLessThanOrEqual(pace.perSeason[1] + (name === 'N4–N1' ? 1 : 0));
      expect(avg(r.first), name).toBeGreaterThanOrEqual(pace.firstSeasonPerSeason[0]);
      expect(avg(r.first), name).toBeLessThanOrEqual(pace.firstSeasonPerSeason[1]);
      // T1 (Sem 6–42) no se comprime: la separación media no baja de la del resto de las temporadas (el club chico
      // tiene el mismo objetivo en 4 semanas menos, así que se tolera esa diferencia).
      expect(avg(r.firstGaps), name).toBeGreaterThanOrEqual(avg(r.laterGaps) - (name === 'N4–N1' ? 0.25 : 0.5));
    }
  });

  it('intervalo mínimo de la división, silencio en semanas cargadas y cero repeticiones dentro de la temporada', () => {
    for (const c of careers()) {
      for (const s of c.seasons) {
        const ws = s.entries.map((e) => e.week);
        for (let i = 1; i < ws.length; i++) expect(ws[i]! - ws[i - 1]!, `N${s.tier} seed ${c.seed} T${s.season}`).toBeGreaterThanOrEqual(dilemmaPace(s.tier).gap);
        for (const e of s.entries) {
          expect(isSilentWeek(e.week), `semana ${e.week} es silencio (${e.id})`).toBe(false);
          expect(e.week).toBeGreaterThanOrEqual(SOUL.dilemmas.firstWeek);
          expect(e.week).toBeLessThanOrEqual(SOUL.dilemmas.lastWeek);
          expect(s.season === 1 ? e.week >= SOUL.dilemmas.firstSeasonWeek : true).toBe(true);
        }
        expect(new Set(s.entries.map((e) => e.id)).size, `N${s.tier} seed ${c.seed} T${s.season} repetido`).toBe(s.entries.length);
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
