/**
 * Bloque 5 · «IA con las mismas reglas»: la IA construye gastronomía, tienda e instalaciones con las mismas cotizaciones y
 * costos que el usuario, solo con excedente y según su perfil; el plantel IA no tiene tamaño fijo (lo fijan los sueldos y
 * la necesidad, con freno técnico de 40); `g.rng` no se consume al construir; anclas de la liga dentro de tolerancia.
 */
import { describe, expect, it } from 'vitest';
import {
  AI,
  AI_BUILD,
  CALENDAR,
  PLAYERS,
  TIERS,
  advanceWeek,
  aiBuild,
  aiManageSquad,
  aiWageTarget,
  createCareer,
  facilityOf,
  facilityQuoteFor,
  facilitiesOpex,
  infraWeekly,
  leagueAttendance,
  makePlayer,
  venueOf,
  venueProjection,
  venuesOpex,
  worksQuote,
  weeklyWages,
  type AiProfile,
  type Club,
  type Game,
  type Tier,
} from '../engine';

const PROFILES: AiProfile[] = ['Agresivo', 'Equilibrado', 'Austero'];

/** Un club IA de la división pedida con caja de `excessShare` × ingreso anual por encima del tope de reservas. */
function aiClub(seed: number, tier: Tier, excessShare: number, profile: AiProfile = 'Equilibrado'): { g: Game; c: Club } {
  const g = createCareer({ seed, tier });
  const c = Object.values(g.clubs).find((x) => !x.isUser && x.tier === tier) as Club;
  c.aiProfile = profile;
  c.balance = TIERS[tier].annualRevenue * (AI.reserveCap + excessShare);
  return { g, c };
}

const levelsSum = (c: Club): number =>
  (['catering', 'shop'] as const).reduce((s, k) => s + venueOf(c, k).level, 0) +
  (['training', 'medical', 'museum', 'parking'] as const).reduce((s, k) => s + facilityOf(c, k).level, 0);
const queued = (c: Club): number => c.stadium.works.filter((w) => ['catering', 'shop', 'training', 'medical', 'museum', 'parking'].includes(w.kind)).length;

describe('La IA construye · solo con excedente', () => {
  it('sin excedente (caja en el tope de reservas o por debajo) no construye ni gasta', () => {
    for (const share of [0, -0.3, -2]) {
      const { g, c } = aiClub(3, 4, share);
      const before = c.balance;
      expect(aiBuild(g, c)).toEqual([]);
      expect(c.balance).toBe(before);
      expect(queued(c)).toBe(0);
    }
  });

  it('nunca gasta más que la parte del excedente de su perfil y deja la caja por encima del tope de reservas', () => {
    for (const profile of PROFILES) {
      for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
        const { g, c } = aiClub(5, tier, 0.8, profile);
        const cap = TIERS[tier].annualRevenue * AI.reserveCap;
        const excess = c.balance - cap;
        const before = c.balance;
        aiBuild(g, c);
        const spent = before - c.balance;
        expect(spent).toBeLessThanOrEqual(excess * AI_BUILD.share[profile] + 1e-6);
        expect(c.balance).toBeGreaterThanOrEqual(cap);
      }
    }
  });

  it('el costo y el mantenimiento de cada obra son los de la cotización del usuario', () => {
    const { g, c } = aiClub(7, 3, 3);
    const quotes = new Map<string, { cost: number; opex: number; weeks: number }>();
    for (const k of ['catering', 'shop'] as const) {
      const q = worksQuote(c, k);
      quotes.set(k, { cost: q.cost, opex: q.opex ?? 0, weeks: q.weeks });
    }
    for (const k of ['training', 'medical', 'museum', 'parking'] as const) {
      const q = facilityQuoteFor(g, c, k);
      quotes.set(k, { cost: q.cost, opex: q.opexWeekly, weeks: q.weeks });
    }
    const before = c.balance;
    const built = aiBuild(g, c);
    expect(built.length).toBeGreaterThan(0);
    let total = 0;
    for (const w of c.stadium.works.filter((x) => built.includes(x.kind as never))) {
      const q = quotes.get(w.kind)!;
      expect(w.cost).toBe(q.cost);
      expect(w.opex).toBeCloseTo(q.opex, 6);
      expect(w.weeksLeft).toBe(q.weeks);
      total += w.cost;
    }
    expect(before - c.balance).toBeCloseTo(total, 6);
    expect(c.ledger.works ?? 0).toBeCloseTo(total, 6);
  });

  it('al terminar la obra suma su mantenimiento a infraestructura (igual que al usuario)', () => {
    const { g, c } = aiClub(8, 3, 3);
    const infra0 = infraWeekly(c);
    const built = aiBuild(g, c);
    expect(built.length).toBeGreaterThan(0);
    const opexDue = c.stadium.works.reduce((s, w) => s + (w.opex ?? 0), 0);
    expect(infraWeekly(c)).toBeCloseTo(infra0, 6); // en obra todavía no se paga
    for (let i = 0; i < 30; i++) advanceWeek(g, { auto: true });
    expect(queued(c)).toBe(0);
    expect(venuesOpex(c) + facilitiesOpex(c)).toBeCloseTo(opexDue, 6);
    expect(levelsSum(c)).toBeGreaterThanOrEqual(built.length);
  });

  it('respeta el tope de mantenimiento y de obras por temporada aun con una caja inmensa', () => {
    for (const profile of PROFILES) {
      const { g, c } = aiClub(9, 2, 1e4, profile);
      const built = aiBuild(g, c);
      expect(built.length).toBeLessThanOrEqual(AI_BUILD.maxBuilds[profile]);
      const opex = c.stadium.works.reduce((s, w) => s + (w.opex ?? 0), 0);
      expect(opex).toBeLessThanOrEqual((AI_BUILD.opexCap[profile] * TIERS[2].annualRevenue) / CALENDAR.weeks + 1e-6);
      expect(Number.isFinite(c.balance)).toBe(true);
    }
  });

  it('acumula como máximo el total de niveles que rinden en caja de su perfil', () => {
    for (const profile of PROFILES) {
      const { g, c } = aiClub(16, 2, 1e4, profile);
      for (let i = 0; i < 8; i++) {
        c.balance = TIERS[2].annualRevenue * 1e4;
        aiBuild(g, c);
        for (const w of c.stadium.works) {
          const k = w.kind;
          if (k === 'catering' || k === 'shop') c.stadium[k] = { level: venueOf(c, k).level + 1, opex: venueOf(c, k).opex + (w.opex ?? 0) };
          else if (k === 'museum' || k === 'parking' || k === 'training' || k === 'medical') c.stadium[k] = { level: facilityOf(c, k).level + 1, opex: facilityOf(c, k).opex + (w.opex ?? 0) };
        }
        c.stadium.works = [];
      }
      const earners = venueOf(c, 'catering').level + venueOf(c, 'shop').level + facilityOf(c, 'museum').level + facilityOf(c, 'parking').level;
      expect(earners).toBeLessThanOrEqual(AI_BUILD.maxEarnerLevels[profile]);
    }
  });

  it('cada temporada una instalación sube de a un nivel (no hay dos obras del mismo tipo a la vez)', () => {
    const { g, c } = aiClub(10, 3, 1e4, 'Agresivo');
    aiBuild(g, c);
    aiBuild(g, c);
    const kinds = c.stadium.works.map((w) => w.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});

describe('La IA construye · perfiles y prioridad', () => {
  it('Agresivo invierte más que Equilibrado y este más que Austero con la misma caja', () => {
    const total = [0, 0, 0];
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const spent = PROFILES.map((p) => {
        const { g, c } = aiClub(11, tier, 1.2, p);
        const before = c.balance;
        aiBuild(g, c);
        return before - c.balance;
      });
      expect(spent[0] as number).toBeGreaterThanOrEqual(spent[1] as number);
      expect(spent[1] as number).toBeGreaterThanOrEqual(spent[2] as number);
      spent.forEach((v, i) => (total[i] = (total[i] as number) + v));
    }
    expect(total[0] as number).toBeGreaterThan(total[2] as number);
  });

  it('prioriza lo que se recupera en su división: nunca construye lo que no se paga en caja', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      const { g, c } = aiClub(12, tier, 50, 'Agresivo');
      const pay = new Map<string, number | null>();
      for (const k of ['catering', 'shop'] as const) pay.set(k, venueProjection(c, k).paybackSeasons);
      for (const k of ['museum', 'parking'] as const) pay.set(k, facilityQuoteFor(g, c, k).paybackSeasons);
      const built = aiBuild(g, c);
      for (const k of built) {
        if (k === 'training' || k === 'medical') continue;
        const p = pay.get(k);
        expect(p).not.toBeNull();
        expect(p as number).toBeLessThanOrEqual(AI_BUILD.maxPayback.Agresivo);
      }
    }
  });

  it('en N5–N6 no construye entrenamiento ni área médica', () => {
    for (const tier of [5, 6] as Tier[]) {
      const { g, c } = aiClub(17, tier, 1e4, 'Agresivo');
      const built = aiBuild(g, c);
      expect(built.includes('training') || built.includes('medical')).toBe(false);
    }
  });

  it('el entrenamiento y el área médica no pasan del nivel máximo de su perfil', () => {
    for (const profile of PROFILES) {
      const { g, c } = aiClub(13, 2, 1e4, profile);
      for (let i = 0; i < 12; i++) {
        c.balance = TIERS[2].annualRevenue * 1e4;
        aiBuild(g, c);
        for (const w of c.stadium.works) {
          const k = w.kind;
          if (k === 'training' || k === 'medical') c.stadium[k] = { level: facilityOf(c, k).level + 1, opex: facilityOf(c, k).opex + (w.opex ?? 0) };
        }
        c.stadium.works = [];
      }
      expect(facilityOf(c, 'training').level).toBeLessThanOrEqual(AI_BUILD.sportingMaxLevel[profile]);
      expect(facilityOf(c, 'medical').level).toBeLessThanOrEqual(AI_BUILD.sportingMaxLevel[profile]);
    }
  });
});

describe('La IA construye · azar y determinismo', () => {
  it('aiBuild no consume g.rng', () => {
    const { g, c } = aiClub(14, 3, 5, 'Agresivo');
    const before = JSON.stringify(g.rng);
    aiBuild(g, c);
    expect(JSON.stringify(g.rng)).toBe(before);
  });

  it('la misma semilla construye lo mismo', () => {
    const run = (): string => {
      const g = createCareer({ seed: 15, tier: 4 });
      for (let s = 0; s < 3; s++) {
        const s0 = g.season;
        while (g.season === s0 && !g.gameOver) advanceWeek(g, { auto: true });
      }
      return Object.values(g.clubs)
        .filter((c) => !c.isUser)
        .map((c) => `${c.id}:${levelsSum(c)}:${queued(c)}`)
        .join('|');
    };
    expect(run()).toBe(run());
  });
});

/** Juega `seasons` temporadas y lee a los clubes IA a mitad de la última. */
function playWorld(seed: number, tier: Tier, seasons: number): Game {
  const g = createCareer({ seed, tier });
  while (!g.gameOver && g.history.length < seasons) {
    const s0 = g.season;
    while (!g.gameOver && g.season === s0) {
      if (g.history.length === seasons - 1 && g.week === 20) return g;
      advanceWeek(g, { auto: true });
    }
  }
  return g;
}

describe('La IA construye · en la liga completa', () => {
  const worlds = [playWorld(21, 4, 5), playWorld(22, 6, 5)];

  it('la IA termina construyendo (hay niveles en clubes ricos) y nada se vuelve no finito', () => {
    let levels = 0;
    for (const g of worlds)
      for (const c of Object.values(g.clubs)) {
        if (c.isUser) continue;
        levels += levelsSum(c);
        expect(Number.isFinite(c.balance)).toBe(true);
        expect(Number.isFinite(infraWeekly(c))).toBe(true);
      }
    expect(levels).toBeGreaterThan(0);
  });

  it('anclas de la liga: ingreso de local y asistencia medios por división cerca de su ancla', () => {
    for (const g of worlds) {
      for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
        const ids = g.divisions[tier].filter((id) => !g.clubs[id]!.isUser);
        const att = ids.map((id) => leagueAttendance(g.clubs[id]!).attendance / TIERS[tier].avgAttendance);
        const mean = att.reduce((s, v) => s + v, 0) / att.length;
        expect(mean).toBeGreaterThan(0.85);
        expect(mean).toBeLessThan(1.25);
      }
    }
  });

  it('planteles IA razonables: entre el mínimo y el freno técnico, con tamaños distintos y sin 23 fijo', () => {
    const sizes: number[] = [];
    for (const g of worlds) for (const c of Object.values(g.clubs)) if (!c.isUser) sizes.push(c.squad.length);
    const mean = sizes.reduce((s, v) => s + v, 0) / sizes.length;
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(PLAYERS.minSquad);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(PLAYERS.maxSquad);
    expect(mean).toBeGreaterThan(19);
    expect(mean).toBeLessThan(28);
    expect(new Set(sizes).size).toBeGreaterThanOrEqual(5);
  });
});

describe('Plantel IA sin tamaño fijo', () => {
  it('conserva jugadores baratos de cantera por encima de 23 (ya no suelta lo que sobra)', () => {
    const { g, c } = aiClub(31, 4, 0);
    const base = c.squad.length;
    for (let i = 0; i < 6; i++) {
      const p = makePlayer(g, { pos: i % 2 ? 'MED' : 'DEF', ovr: TIERS[4].ovrMin - 3, age: 18, tier: 4, squad: c.squad });
      p.wage = 1;
      p.youth = true;
      c.squad.push(p);
    }
    aiManageSquad(g, c);
    expect(c.squad.length).toBeGreaterThan(Math.max(23, base - 2));
  });

  it('un plantel caro fuera de la convocatoria se libera por sueldos', () => {
    const { g, c } = aiClub(32, 4, 0, 'Austero');
    const WT = aiWageTarget(c);
    for (let i = 0; i < 8; i++) {
      const p = makePlayer(g, { pos: 'MED', ovr: TIERS[4].ovrMin, age: 29, tier: 4, squad: c.squad });
      p.wage = Math.round(WT / 4);
      p.years = 3;
      c.squad.push(p);
    }
    const before = weeklyWages(c);
    aiManageSquad(g, c);
    expect(weeklyWages(c)).toBeLessThan(before);
    expect(c.squad.length).toBeLessThan(PLAYERS.maxSquad);
  });

  it('el freno técnico de 40 nunca se supera y todo puesto queda cubierto', () => {
    for (const tier of [6, 4, 1] as Tier[]) {
      const { g, c } = aiClub(33, tier, 0);
      while (c.squad.length < 55) {
        const p = makePlayer(g, { pos: 'DEL', ovr: TIERS[tier].ovrMin, age: 25, tier, squad: c.squad });
        p.wage = 1;
        c.squad.push(p);
      }
      aiManageSquad(g, c);
      expect(c.squad.length).toBeLessThanOrEqual(PLAYERS.maxSquad);
      for (const pos of ['POR', 'DEF', 'MED', 'DEL'] as const) expect(c.squad.filter((p) => p.pos === pos).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('extremo: un club IA con caja hundida y plantel mínimo sigue con 16+ jugadores', () => {
    const { g, c } = aiClub(34, 5, -5);
    c.squad = c.squad.slice(0, PLAYERS.minSquad);
    aiManageSquad(g, c);
    expect(c.squad.length).toBeGreaterThanOrEqual(PLAYERS.minSquad);
    expect(Number.isFinite(weeklyWages(c))).toBe(true);
  });
});
