/**
 * Bloque 5 · Fase 2 — cancha llena, taquilla por partido, ampliaciones y hinchada al ascender.
 * Las simulaciones usan al bot competente (gasto estándar); las cotas son más anchas que las metas del diseño porque
 * la muestra es chica (la medición de 20+ semillas está en el informe de la fase).
 */
import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_LIVE,
  CALENDAR,
  CUP_ROUNDS,
  ECONOMY,
  expectedPoints,
  EXPANSION,
  PROMOTION_FANS,
  TIERS,
  advanceWeek,
  aiPreseason,
  baseCapacity,
  convergeFanbase,
  createCareer,
  getExpansionQuotes,
  getGateLines,
  ledgerExpense,
  ledgerIncome,
  migrateGame,
  positionDemand,
  positionOf,
  promotionConvergence,
  resolveDecision,
  startExpansion,
  standings,
  stdCapacity,
  userClub,
  type Club,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek, type BotPolicy } from './bots';

const mean = (a: number[]): number => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

interface SeasonRead {
  tier: Tier;
  position: number;
  /** Resultado operativo del usuario / ingreso de la división (sin traspasos, obras, rescisiones ni préstamos). */
  op: number;
  occupancy: number;
  /** Taquilla (entradas + consumo) por club al cierre de la liga, con su puesto final. */
  clubs: { pos: number; gate: number }[];
}

/** Juega una temporada completa con el bot y lee el cierre antes de que arranque la siguiente. */
function readSeason(g: Game, bot: BotPolicy): SeasonRead {
  const u = userClub(g);
  const tier = u.tier;
  const s0 = g.season;
  const occ: number[] = [];
  let guard = 0;
  while (!g.gameOver && g.season === s0 && !g.closing && guard++ < 80) {
    bot.week(g);
    let n = 0;
    while (g.decisions.length > 0 && n++ < 50) {
      const d = g.decisions[0]!;
      resolveDecision(g, d.id, bot.decide(g, d));
    }
    const rep = advanceWeek(g, { auto: g.week < CALENDAR.playoffFinal });
    for (const m of rep.matches) if (m.comp === 'Liga' && m.home === g.userId && m.attendance !== null && m.capacity) occ.push(m.attendance / m.capacity);
  }
  const l = userClub(g).ledger;
  const incEx = (l.transfersIn ?? 0) + (l.managerIn ?? 0) + (l.fanFund ?? 0) + (l.promoPrize ?? 0);
  const expEx = (l.transfersOut ?? 0) + (l.signing ?? 0) + (l.managerOut ?? 0) + (l.works ?? 0) + (l.fines ?? 0) + (l.severance ?? 0) + (l.loans ?? 0);
  const op = (ledgerIncome(l) - incEx - (ledgerExpense(l) - expEx)) / TIERS[tier].annualRevenue;
  const table = standings(g, tier);
  const clubs = table.map((r, i) => ({ pos: i + 1, gate: (g.clubs[r.id]!.ledger.gate ?? 0) + (g.clubs[r.id]!.ledger.hospitality ?? 0) }));
  const position = table.findIndex((r) => r.id === g.userId) + 1;
  while (g.closing && !g.gameOver) advanceWeek(g, { auto: true });
  return { tier, position, op, occupancy: mean(occ), clubs };
}

describe('Fase 2 — cancha llena: números de la fórmula', () => {
  it('el estadio estándar es 1,3 veces la asistencia media y los pisos viven en la config', () => {
    expect(ECONOMY.stdCapacityFactor).toBe(1.3);
    expect(stdCapacity(4)).toBe(Math.round(TIERS[4].avgAttendance * 1.3));
    const g = createCareer({ seed: 3, tier: 4 });
    for (const c of Object.values(g.clubs)) {
      const floor = c.isUser ? ECONOMY.capacityFloorUser : ECONOMY.capacityFloorAi;
      // La hinchada de arranque ya cambió con la carrera: solo la capacidad mínima respecto del piso del club recién armado.
      expect(c.stadium.capacity, c.id).toBeGreaterThanOrEqual(Math.round(c.fanbase * floor) - 1);
    }
  });

  it('factor por posición: 1,24 el 1.º a 0,76 el 20.º, lineal, media 1 y solo desde la fecha 6', () => {
    const P = ATTENDANCE_LIVE.position;
    expect(P.fromMatchday).toBe(6);
    expect(positionDemand(1, 6)).toBeCloseTo(1.24, 9);
    expect(positionDemand(20, 6)).toBeCloseTo(0.76, 9);
    const all = Array.from({ length: 20 }, (_, i) => positionDemand(i + 1, 10));
    expect(mean(all)).toBeCloseTo(1, 9);
    for (let i = 1; i < all.length; i++) expect(all[i - 1]! - all[i]!).toBeCloseTo(0.48 / 19, 9);
    expect(positionDemand(1, 5)).toBe(1);
    expect(positionDemand(null, 20)).toBe(1);
  });
});

describe('Fase 2 — ocupación y economía por puesto (bot competente, gasto estándar)', () => {
  const runs: SeasonRead[] = [];
  it('simula N6 y N4 (dos temporadas por semilla, solo las que juega en la división de arranque)', { timeout: 180_000 }, () => {
    for (const tier of [6, 4] as const)
      for (let seed = 1; seed <= 12; seed++) {
        const g = createCareer({ seed, tier });
        for (let k = 0; k < 2 && !g.gameOver; k++) {
          const r = readSeason(g, BOTS.competent);
          if (r.tier === tier) runs.push(r);
        }
      }
    expect(runs.length).toBeGreaterThanOrEqual(30);
  });

  it('la ocupación sale de la tabla: Top 4 claramente por encima de la mitad y la zona baja por debajo', () => {
    const group = (f: (p: number) => boolean): number[] => runs.filter((r) => f(r.position)).map((r) => r.occupancy);
    const top = group((p) => p <= 4);
    const mid = group((p) => p >= 5 && p <= 12);
    const low = group((p) => p >= 13);
    expect(top.length).toBeGreaterThanOrEqual(2);
    expect(mid.length).toBeGreaterThanOrEqual(2);
    expect(mean(top)).toBeGreaterThan(0.8);
    expect(mean(top)).toBeGreaterThan(mean(mid) + 0.07);
    if (low.length) expect(mean(low)).toBeLessThan(mean(mid) - 0.04);
  });

  it('£ por partido de local según el puesto final: el Top 4 cobra más que la mitad y la zona baja menos (todos los clubes)', () => {
    const gate = (f: (p: number) => boolean): number => {
      const xs = runs.flatMap((r) => r.clubs.filter((c) => f(c.pos)).map((c) => c.gate / TIERS[r.tier].annualRevenue));
      return mean(xs);
    };
    const top = gate((p) => p <= 4);
    const mid = gate((p) => p >= 5 && p <= 12);
    const low = gate((p) => p >= 13);
    expect(top).toBeGreaterThan(mid * 1.1);
    expect(low).toBeLessThan(mid);
  });

  it('economía por puesto: pelear arriba deja caja positiva; mitad de tabla alrededor de cero; abajo, pérdida', () => {
    const op = (f: (p: number) => boolean): number[] => runs.filter((r) => f(r.position)).map((r) => r.op);
    const top = op((p) => p <= 4);
    const mid = op((p) => p >= 5 && p <= 12);
    const low = op((p) => p >= 13);
    // Metas del diseño (orientativas): Top 4 +8…+15 %, mitad −2…+5 %, descenso −5…−12 %. Cotas de muestra chica y N6 explicadas en el informe.
    expect(mean(top)).toBeGreaterThan(0.06);
    expect(mean(top)).toBeLessThan(0.3);
    expect(mean(mid)).toBeGreaterThan(-0.04);
    expect(mean(mid)).toBeLessThan(0.1);
    expect(mean(top)).toBeGreaterThan(mean(mid));
    if (low.length) expect(mean(low)).toBeLessThan(mean(mid));
  });
});

describe('Fase 2 — taquilla por partido', () => {
  it('cada partido de local con taquilla guarda MatchResult.gate y getGateLines lo lista (más reciente primero)', () => {
    const g = createCareer({ seed: 7, tier: 4 });
    const homes: { week: number; gate: number; att: number; cap: number }[] = [];
    while (g.week < CALENDAR.leagueStart + 12) {
      const l0 = userClub(g).ledger;
      const before = (l0.gate ?? 0) + (l0.cup ?? 0) + (l0.hospitality ?? 0);
      const wk = g.week;
      botWeek(g, BOTS.fair);
      const l1 = userClub(g).ledger;
      const homeMatches = (g.lastReport?.matches ?? []).filter((m) => m.home === g.userId && m.attendance !== null);
      // La taquilla guardada de los partidos de local de la semana (liga y copa) es exactamente lo que entró a caja.
      // El rubro de copa también cobra el premio de cada ronda ganada (de local o de visitante): se descuenta.
      const prizes = (g.lastReport?.matches ?? [])
        .filter((m) => m.comp === 'Copa' && m.winner === g.userId)
        .reduce((s, m) => s + ECONOMY.cupPrizes[CUP_ROUNDS.indexOf(m.round)]!, 0);
      expect(homeMatches.reduce((s, m) => s + (m.gate ?? 0), 0)).toBeCloseTo((l1.gate ?? 0) + (l1.cup ?? 0) + (l1.hospitality ?? 0) - before - prizes, 6);
      for (const m of homeMatches) {
        expect(m.gate, 'gate definido en cada partido de local').toBeDefined();
        homes.push({ week: wk, gate: m.gate!, att: m.attendance!, cap: m.capacity! });
      }
    }
    const lines = getGateLines(g);
    expect(lines.length).toBe(homes.length);
    expect(lines.map((x) => x.week)).toEqual(homes.map((x) => x.week).reverse());
    for (const ln of lines) {
      expect(ln.gate).toBeGreaterThan(0);
      expect(ln.attendance).toBeLessThanOrEqual(ln.capacity);
      expect(ln.turnedAway).toBeGreaterThanOrEqual(0);
      expect(g.clubs[ln.rivalId]).toBeDefined();
    }
  });

  it('la lista se vacía al empezar la temporada siguiente', () => {
    // En N4 ningún puesto termina la partida (en N6 un descenso sí, y la lista quedaría con la última temporada).
    const g = createCareer({ seed: 8, tier: 4 });
    readSeason(g, BOTS.fair);
    expect(g.season).toBe(2);
    expect(getGateLines(g)).toEqual([]);
  });
});

describe('Fase 2 — ampliaciones', () => {
  const fresh = (seed = 11, tier: Tier = 4): { g: Game; u: Club } => {
    const g = createCareer({ seed, tier });
    return { g, u: userClub(g) };
  };

  it('las 4 cotizaciones traen los números exactos del bloque EXPANSION', () => {
    const { g, u } = fresh();
    u.balance = TIERS[4].annualRevenue * 3;
    const qs = getExpansionQuotes(g);
    expect(qs.map((q) => q.size)).toEqual(['chica', 'mediana', 'grande', 'temporal']);
    const base = baseCapacity(u);
    for (const q of qs) {
      const E = EXPANSION[q.size];
      expect(q.seats).toBe(Math.max(Math.round(base * E.share), Math.round(stdCapacity(u.tier) * EXPANSION.minShare)));
      expect(q.weeks).toBe(E.weeks);
      expect(q.closedSeats).toBe(Math.round(base * E.closed));
      expect(q.cost).toBeGreaterThan(0);
      expect(q.available).toBe(true);
    }
    const perSeat = (s: string): number => {
      const q = qs.find((x) => x.size === s)!;
      return q.cost / q.seats;
    };
    expect(perSeat('mediana') / perSeat('chica')).toBeCloseTo(0.95, 2);
    expect(perSeat('grande') / perSeat('chica')).toBeCloseTo(0.9, 2);
    expect(qs.find((q) => q.size === 'temporal')!.closedSeats).toBe(0);
    expect(qs.find((q) => q.size === 'temporal')!.upkeepWeekly).toBe(0);
    expect(qs.find((q) => q.size === 'grande')!.upkeepWeekly).toBeGreaterThan(qs.find((q) => q.size === 'chica')!.upkeepWeekly);
  });

  it('al iniciar se cierran las butacas, se paga la cotización y solo se puede una a la vez', () => {
    const { g, u } = fresh();
    const q = getExpansionQuotes(g).find((x) => x.size === 'mediana')!;
    const cap0 = u.stadium.capacity;
    const bal0 = u.balance;
    const r = startExpansion(g, 'mediana');
    expect(r.ok).toBe(true);
    expect(u.stadium.capacity).toBe(cap0 - q.closedSeats);
    expect(u.balance).toBeCloseTo(bal0 - q.cost, 6);
    expect(u.ledger.works).toBeCloseTo(q.cost, 6);
    expect(u.stadium.works.find((w) => w.size === 'mediana')).toMatchObject({ kind: 'capacity', closed: q.closedSeats, amount: q.seats, weeksLeft: q.weeks });
    expect(startExpansion(g, 'chica').ok).toBe(false);
    expect(getExpansionQuotes(g).every((x) => !x.available)).toBe(true);
    // Al terminar, las butacas cerradas vuelven y se suman las nuevas.
    for (let i = 0; i < q.weeks; i++) botWeek(g, BOTS.zero);
    expect(u.stadium.works.some((w) => w.kind === 'capacity')).toBe(false);
    expect(u.stadium.capacity).toBe(cap0 + q.seats);
  });

  it('las obras avanzan en el receso: una chica iniciada tarde termina durante las 8 semanas', () => {
    const { g, u } = fresh(12, 4);
    while (g.week < 40) botWeek(g, BOTS.zero);
    const q = getExpansionQuotes(g).find((x) => x.size === 'chica')!;
    const cap0 = u.stadium.capacity;
    expect(startExpansion(g, 'chica').ok).toBe(true);
    const season = g.season;
    while (g.season === season && !g.gameOver) botWeek(g, BOTS.zero);
    expect(u.stadium.works.some((w) => w.kind === 'capacity')).toBe(false);
    expect(u.stadium.capacity).toBe(cap0 + q.seats);
  });

  it('la tribuna temporal se alquila por lo que queda de la temporada y se desarma al cerrar, sin reintegro', () => {
    const { g, u } = fresh(13, 4);
    const early = getExpansionQuotes(g).find((x) => x.size === 'temporal')!;
    while (g.week < 30) botWeek(g, BOTS.zero);
    const late = getExpansionQuotes(g).find((x) => x.size === 'temporal')!;
    expect(late.cost).toBeLessThan(early.cost);
    const cap0 = u.stadium.capacity;
    const bal0 = u.balance;
    expect(startExpansion(g, 'temporal').ok).toBe(true);
    expect(u.balance).toBeCloseTo(bal0 - late.cost, 6);
    expect(u.stadium.capacity).toBe(cap0);
    botWeek(g, BOTS.zero);
    botWeek(g, BOTS.zero);
    expect(u.stadium.tempSeats).toBe(late.seats);
    expect(u.stadium.capacity).toBe(cap0 + late.seats);
    expect(startExpansion(g, 'temporal').ok).toBe(false);
    const season = g.season;
    while (g.season === season && !g.gameOver) botWeek(g, BOTS.zero);
    expect(u.stadium.tempSeats).toBeUndefined();
    expect(u.stadium.capacity).toBe(cap0);
  });

  it('sin exploit: ampliar un estadio que no se llena solo cuesta plata (no hay forma de venderlo ni recuperarlo)', () => {
    const run = (expand: boolean): number => {
      const g = createCareer({ seed: 14, tier: 6 });
      const u = userClub(g);
      u.fanbase = Math.round(u.stadium.capacity * 0.5);
      u.balance = TIERS[6].annualRevenue * 3;
      if (expand) expect(startExpansion(g, 'grande').ok).toBe(true);
      const s = g.season;
      while (g.season === s && !g.gameOver) botWeek(g, BOTS.zero);
      return u.balance;
    };
    const plain = run(false);
    const built = run(true);
    expect(built).toBeLessThan(plain);
    const g0 = createCareer({ seed: 14, tier: 6 });
    userClub(g0).balance = TIERS[6].annualRevenue * 3;
    const cost = getExpansionQuotes(g0).find((q) => q.size === 'grande')!.cost;
    expect(plain - built).toBeGreaterThan(cost * 0.9);
    // Ningún rubro de ingreso del libro mayor viene de la obra.
    userClub(g0).balance = TIERS[6].annualRevenue * 3;
    startExpansion(g0, 'grande');
    expect(ledgerIncome(userClub(g0).ledger)).toBe(0);
  });

  it('la cotización informa los hinchas que quedaron afuera y el recupero', () => {
    const g = createCareer({ seed: 15, tier: 4 });
    const u = userClub(g);
    u.fanbase = Math.round(u.stadium.capacity * 1.4);
    while (g.week < CALENDAR.leagueStart + 10) botWeek(g, BOTS.zero);
    const q = getExpansionQuotes(g).find((x) => x.size === 'mediana')!;
    expect(q.turnedAwaySeason).toBe(getGateLines(g).reduce((s, l) => s + l.turnedAway, 0));
    expect(q.turnedAwaySeason).toBeGreaterThan(0);
    expect(q.paybackSeasons === null || q.paybackSeasons > 0).toBe(true);
  });

  it('la IA amplía con la misma lógica cuando le sobra demanda y tiene caja', () => {
    const g = createCareer({ seed: 16, tier: 4 });
    const ai = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 4)!;
    ai.fanbase = Math.round(ai.stadium.capacity * 1.2);
    ai.balance = TIERS[4].annualRevenue * 5;
    const bal0 = ai.balance;
    aiPreseason(g, ai);
    const w = ai.stadium.works.find((x) => x.kind === 'capacity');
    expect(w?.size).toBe('mediana');
    expect(w?.closed).toBeGreaterThan(0);
    expect(ai.balance).toBeLessThan(bal0);
    // Sin demanda, no amplía.
    const calm = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 4 && c.id !== ai.id)!;
    calm.fanbase = Math.round(calm.stadium.capacity * 0.6);
    calm.balance = TIERS[4].annualRevenue * 5;
    aiPreseason(g, calm);
    expect(calm.stadium.works.some((x) => x.kind === 'capacity')).toBe(false);
  });

  it('las obras viejas de capacidad (sin tamaño) siguen funcionando y la partida vieja migra', () => {
    const g = createCareer({ seed: 17, tier: 5 });
    const u = userClub(g);
    const cap0 = u.stadium.capacity;
    u.stadium.works.push({ kind: 'capacity', weeksLeft: 2, cost: 1000, amount: 300 });
    botWeek(g, BOTS.zero);
    botWeek(g, BOTS.zero);
    expect(u.stadium.capacity).toBe(cap0 + 300);
    const copy = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
    expect(userClub(copy).stadium.capacity).toBe(u.stadium.capacity);
    const bad = JSON.parse(JSON.stringify(g)) as Game;
    userClub(bad).stadium.tempSeats = -5;
    userClub(bad).stadium.works.push({ kind: 'capacity', weeksLeft: 3, cost: 1, amount: 10, size: 'enorme' as never, closed: -1 });
    const fixed = migrateGame(bad);
    expect(userClub(fixed).stadium.tempSeats).toBeUndefined();
    expect(userClub(fixed).stadium.works.at(-1)).not.toHaveProperty('size');
  });
});

describe('Fase 2 — hinchada al ascender según el éxito', () => {
  // Puntos esperados de una temporada para el puesto 10 (media de la liga).
  const exp = CALENDAR.homeGames * (expectedPoints(10, true) + expectedPoints(10, false));

  it('la convergencia va del mínimo al máximo de PROMOTION_FANS: campeón > 2.º > play-off y más puntos, más hinchas', () => {
    const champ = promotionConvergence(1, exp, 10);
    const second = promotionConvergence(2, exp, 10);
    const playoff = promotionConvergence(4, exp, 10);
    expect(champ).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(playoff);
    for (const r of [champ, second, playoff, promotionConvergence(1, 1000, 10), promotionConvergence(6, -1000, 10)]) {
      expect(r).toBeGreaterThanOrEqual(PROMOTION_FANS.min - 1e-9);
      expect(r).toBeLessThanOrEqual(PROMOTION_FANS.max + 1e-9);
    }
    expect(promotionConvergence(4, exp + 20, 10)).toBeGreaterThan(promotionConvergence(4, exp - 20, 10));
    expect(promotionConvergence(1, 1000, 10)).toBeCloseTo(PROMOTION_FANS.max, 6);
    expect(promotionConvergence(6, -1000, 10)).toBeCloseTo(PROMOTION_FANS.min, 6);
  });

  it('sin tasa explícita convergeFanbase conserva el 45 % histórico', () => {
    expect(convergeFanbase(1_000, 2_000, 3, 4)).toBe(1_450);
    expect(convergeFanbase(1_000, 2_000, 3, 4, 1, 0.25)).toBe(1_250);
  });

  it('el campeón crece más que el que sube por play-off en la primera temporada (techo igual)', () => {
    const up = (rate: number): number => convergeFanbase(2_000, 5_000, 3, 4, 1, rate) / 2_000;
    expect(up(promotionConvergence(1, 100, 10))).toBeGreaterThan(up(promotionConvergence(5, 60, 10)));
  });
});

describe('Fase 2 — extremos', () => {
  const sane = (g: Game): void => {
    for (const c of Object.values(g.clubs)) {
      expect(Number.isFinite(c.balance), c.id).toBe(true);
      expect(Number.isFinite(c.fanbase) && c.fanbase > 0, c.id).toBe(true);
      expect(Number.isFinite(c.stadium.capacity) && c.stadium.capacity > 0, c.id).toBe(true);
      expect(c.stadium.tempSeats ?? 0).toBeGreaterThanOrEqual(0);
    }
  };

  it('un club hundido y último en N6 juega la temporada completa sin romper nada', { timeout: 60_000 }, () => {
    const g = createCareer({ seed: 21, tier: 6 });
    const u = userClub(g);
    u.approval = 8;
    u.fanbase = Math.round(u.fanbase * 0.4);
    u.balance = -TIERS[6].annualRevenue * 0.2;
    const s = g.season;
    let guard = 0;
    while (g.season === s && !g.gameOver && guard++ < 80) botWeek(g, BOTS.zero);
    sane(g);
    const m = g.lastReport?.matches ?? [];
    for (const r of m) if (r.attendance !== null && r.capacity) expect(r.attendance).toBeLessThanOrEqual(r.capacity);
  });

  it('un puntero rico en N1 que construye y alquila no rompe la partida', { timeout: 60_000 }, () => {
    const g = createCareer({ seed: 22, tier: 1, balance: TIERS[1].annualRevenue * 2 });
    const u = userClub(g);
    expect(startExpansion(g, 'grande').ok).toBe(true);
    expect(u.stadium.capacity).toBeLessThan(stdCapacity(1) * 3);
    const s = g.season;
    let guard = 0;
    while (g.season === s && !g.gameOver && guard++ < 80) botWeek(g, BOTS.competent);
    sane(g);
    expect(positionOf(g, u.id)).toBeGreaterThanOrEqual(1);
    expect(u.stadium.capacity).toBeGreaterThan(0);
  });
});
