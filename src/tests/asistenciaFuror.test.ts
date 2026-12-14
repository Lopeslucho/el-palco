/**
 * Bloque 4 — asistencia viva y furor: curva continua de aprobación, racha y recta final (iguales para la IA y el
 * usuario), tope de capacidad con entradas agotadas para la UI, tienda reactiva al momento deportivo y el dilema de
 * camisetas agotadas (azar aislado, opciones con costo real, solo en racha buena).
 */
import { describe, expect, it } from 'vitest';
import {
  APPROVAL_BANDS,
  ATTENDANCE_LIVE,
  CALENDAR,
  DILEMMA_BY_ID,
  ECONOMY,
  MERCH_SELLOUT,
  OCCUPANCY_SCENARIOS,
  SHOP_MOMENT,
  SOLD_OUT,
  VENUES,
  approvalAttendance,
  classicAttendance,
  createCareer,
  createDilemma,
  dilemmaCandidates,
  dilemmaMood,
  getOccupancyScenarios,
  harshOnStart,
  inFinalStretch,
  leagueAttendance,
  leagueDemand,
  liveDemandFactor,
  liveDemandOf,
  matchIncome,
  merchAnnual,
  migrateGame,
  resolveDilemma,
  seasonTicketHolders,
  shopFactor,
  shopMomentFrom,
  soldOutInfo,
  isSoldOut,
  standings,
  stretchDemand,
  stretchStatusFrom,
  stretchStatuses,
  streakDemand,
  userClub,
  type Club,
  type Decision,
  type Game,
  type MatchResult,
  type Result,
  type TableRow,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

type DilemmaDecision = Extract<Decision, { kind: 'dilemma' }>;
const log = (s: string): void => console.log(s);

/** Club del usuario de una carrera nueva, con forma y aprobación a elección (copia: no toca la partida). */
function clubWith(tier: Tier, form: Result[], approval = 55): Club {
  const u = userClub(createCareer({ seed: 5, tier }));
  return { ...u, form, approval };
}

/** Partida a mitad de liga (bot competente), sin decisiones ni dilemas pendientes. */
function midSeason(seed: number, tier: Tier, week = 20): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  g.soul.dilemmaLog = [];
  g.soul.dilemmaSeen = {};
  return g;
}

/** Tabla sintética de 20 filas ordenada por puntos (el índice es el puesto − 1). */
function table(pts: number[]): TableRow[] {
  return pts.map((p, i) => ({ id: `c${i + 1}`, p: 30, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: p }));
}

describe('Bloque 4 — curva continua de la aprobación', () => {
  it('monótona, pasa por las anclas y coincide con las bandas viejas en su centro (30 / 55 / 80)', () => {
    let prev = -Infinity;
    for (let a = 0; a <= 100; a += 0.25) {
      const v = approvalAttendance(a);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    for (const [a, v] of ATTENDANCE_LIVE.approvalCurve) expect(approvalAttendance(a)).toBe(v);
    const band = (a: number) => APPROVAL_BANDS.find((b) => a >= b.min)!.attendance;
    for (const a of [30, 55, 80]) expect(approvalAttendance(a)).toBe(band(a));
    // Meseta estable: la mayoría de los clubes (aprobación 45–65) quedan exactos en 1,0.
    for (let a = 45; a <= 65; a++) expect(approvalAttendance(a)).toBe(1);
  });

  it('sin saltos en 40 ni en 75 (la banda vieja saltaba 20 y 10 puntos de demanda)', () => {
    for (const edge of [40, 75]) {
      const jump = Math.abs(approvalAttendance(edge + 1e-6) - approvalAttendance(edge - 1e-6));
      expect(jump).toBeLessThan(1e-6);
      // Pendiente acotada en todo el rango: como mucho 1,4 puntos de demanda por punto de aprobación.
    }
    for (let a = 0; a < 100; a += 0.5) expect(Math.abs(approvalAttendance(a + 0.5) - approvalAttendance(a))).toBeLessThanOrEqual(0.007 + 1e-12);
  });

  it('el Boicot conserva su techo del 40 % de la hinchada', () => {
    const c = clubWith(4, [], 10);
    const att = leagueAttendance({ ...c, seasonTickets: 0 }, 1.3);
    expect(att.attendance).toBeLessThanOrEqual(Math.round(c.fanbase * 0.4) + 1);
  });
});

describe('Bloque 4 — racha de la tribuna', () => {
  it('victorias seguidas suben la demanda de forma progresiva hasta +15 %; sin ganar la bajan hasta −10 %', () => {
    const s = (form: Result[]) => streakDemand(clubWith(4, form));
    expect(s([])).toBe(0);
    expect(s(['G'])).toBe(0);
    expect(s(['P', 'G', 'G'])).toBe(0.08);
    expect(s(['G', 'G', 'G'])).toBe(0.12);
    expect(s(['G', 'G', 'G', 'G'])).toBe(0.15);
    expect(s(['G', 'G', 'G', 'G', 'G'])).toBe(0.15);
    expect(s(['G', 'E', 'P'])).toBe(0);
    expect(s(['G', 'E', 'P', 'E'])).toBe(-0.06);
    expect(s(['P', 'P', 'E', 'P'])).toBe(-0.08);
    expect(s(['P', 'P', 'E', 'P', 'P'])).toBe(-0.1);
    // Acotada: nunca más de +15 % ni menos de −10 %.
    for (const [, v] of [...ATTENDANCE_LIVE.winStreak, ...ATTENDANCE_LIVE.winless]) {
      expect(v).toBeLessThanOrEqual(0.15);
      expect(v).toBeGreaterThanOrEqual(-0.1);
    }
  });

  it('la racha mueve la entrada suelta de liga, no la venta de abonos de la Sem 1', () => {
    const hot = clubWith(4, ['G', 'G', 'G', 'G', 'G']);
    const cold = clubWith(4, ['P', 'P', 'P', 'P', 'P']);
    expect(seasonTicketHolders(hot)).toBe(seasonTicketHolders(cold));
    const holders = seasonTicketHolders(hot);
    const a = leagueAttendance({ ...hot, seasonTickets: holders }, liveDemandFactor(hot));
    const b = leagueAttendance({ ...cold, seasonTickets: holders }, liveDemandFactor(cold));
    expect(a.holdersPresent).toBe(b.holdersPresent);
    expect(a.walkups).toBeGreaterThan(b.walkups);
  });
});

describe('Bloque 4 — recta final', () => {
  it('solo en las últimas 12 fechas', () => {
    expect(inFinalStretch(CALENDAR.matchdays - ATTENDANCE_LIVE.stretch.matchdays)).toBe(false);
    expect(inFinalStretch(CALENDAR.matchdays - ATTENDANCE_LIVE.stretch.matchdays + 1)).toBe(true);
    expect(inFinalStretch(CALENDAR.matchdays)).toBe(true);
    const g = midSeason(2, 4, 12);
    expect(stretchStatuses(g, 4, 20)).toBeNull();
    const map = stretchStatuses(g, 4, 30)!;
    expect(Object.keys(map).length).toBe(20);
    // Fuera de la recta final el furor es solo la racha.
    const u = userClub(g);
    expect(liveDemandOf(g, u)).toBe(liveDemandFactor(u));
  });

  it('pelea (zona o a tiro), mitad de tabla y zona de descenso, con la zona de cada división', () => {
    // 1.º 70 … 6.º 55, 7.º 53, 8.º 51, 9.º 48 … 18.º–20.º abajo.
    const t = table([70, 66, 62, 60, 58, 55, 53, 51, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26]);
    // N4 (zona de ascenso y play-off: 6 puestos). Con 12 fechas por jugar se pelea a 3 puntos o menos.
    expect(stretchStatusFrom(t, 4, 'c1', 12)).toBe('pelea');
    expect(stretchStatusFrom(t, 4, 'c6', 12)).toBe('pelea');
    expect(stretchStatusFrom(t, 4, 'c7', 12)).toBe('pelea');
    expect(stretchStatusFrom(t, 4, 'c8', 12)).toBe('pelea');
    expect(stretchStatusFrom(t, 4, 'c9', 12)).toBe('mitad');
    expect(stretchStatusFrom(t, 4, 'c8', 4)).toBe('mitad');
    expect(stretchStatusFrom(t, 4, 'c18', 12)).toBe('abajo');
    expect(stretchStatusFrom(t, 4, 'c20', 1)).toBe('abajo');
    // N1: la pelea es por el Top 4 (Copa Continental).
    expect(stretchStatusFrom(t, 1, 'c4', 12)).toBe('pelea');
    expect(stretchStatusFrom(t, 1, 'c6', 12)).toBe('mitad');
    expect(stretchDemand('pelea')).toBeGreaterThanOrEqual(0.12);
    expect(stretchDemand('pelea')).toBeLessThanOrEqual(0.18);
    for (const st of ['mitad', 'abajo'] as const) {
      expect(stretchDemand(st)).toBeLessThanOrEqual(-0.05);
      expect(stretchDemand(st)).toBeGreaterThanOrEqual(-0.12);
    }
    expect(stretchDemand(null)).toBe(0);
  });

  it('el furor total queda acotado: racha × recta final entre 0,79 y 1,36', () => {
    const hot = clubWith(4, ['G', 'G', 'G', 'G', 'G']);
    const cold = clubWith(4, ['P', 'P', 'P', 'P', 'P']);
    expect(liveDemandFactor(hot, 'pelea')).toBeCloseTo(1.15 * 1.18, 9);
    expect(liveDemandFactor(cold, 'abajo')).toBeCloseTo(0.9 * 0.88, 9);
    expect(liveDemandFactor(hot, 'pelea')).toBeLessThanOrEqual(ATTENDANCE_LIVE.max);
    expect(liveDemandFactor(cold, 'abajo')).toBeGreaterThanOrEqual(ATTENDANCE_LIVE.min);
  });

  it('simetría: la IA cobra su taquilla de liga con el mismo furor que el usuario', () => {
    const g = midSeason(4, 4, CALENDAR.leagueStart + 27);
    expect(g.week).toBe(CALENDAR.leagueStart + 27);
    const md = g.week - CALENDAR.leagueStart;
    const statuses = stretchStatuses(g, 4, md + 1)!;
    const expected: Record<string, number> = {};
    for (const [h, a] of g.fixtures[4][md] ?? []) {
      const c = g.clubs[h] as Club;
      if (c.isUser) continue;
      const live = liveDemandFactor(c, statuses[h] ?? null);
      const classic = g.clubs[a]?.rivalClubId === h || c.rivalClubId === a || c.sportingRivalId === a;
      if (classic) continue;
      expected[h] = matchIncome(c, leagueAttendance(c, live)).gate;
    }
    const before = Object.fromEntries(Object.keys(expected).map((id) => [id, g.clubs[id]!.ledger.gate ?? 0]));
    botWeek(g, BOTS.competent);
    let checked = 0;
    let moved = 0;
    for (const [id, gate] of Object.entries(expected)) {
      expect((g.clubs[id]!.ledger.gate ?? 0) - (before[id] ?? 0), id).toBeCloseTo(gate, 6);
      if (statuses[id] !== 'mitad' || liveDemandFactor(g.clubs[id] as Club) !== 1) moved++;
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(5);
    expect(moved).toBeGreaterThan(0);
  });
});

describe('Bloque 4 — tope de capacidad y entradas agotadas (contrato de UI)', () => {
  it('la asistencia nunca pasa la capacidad; la demanda sin tope cuenta a los que quedaron afuera', () => {
    const c = clubWith(4, ['G', 'G', 'G', 'G'], 85);
    const small: Club = { ...c, stadium: { ...c.stadium, capacity: Math.round(c.fanbase * 0.7) } };
    const holders = seasonTicketHolders(small);
    const club = { ...small, seasonTickets: holders };
    const live = liveDemandFactor(club, 'pelea');
    const att = leagueAttendance(club, live);
    expect(att.attendance).toBeLessThanOrEqual(small.stadium.capacity);
    expect(att.demand).toBe(Math.round(leagueDemand(club, live)));
    expect(att.demand).toBeGreaterThan(small.stadium.capacity);
    const cl = classicAttendance(club, false, live);
    expect(cl.attendance).toBeLessThanOrEqual(small.stadium.capacity);
    expect(cl.demand).toBeGreaterThanOrEqual(cl.attendance);
    const r = { attendance: att.attendance, capacity: small.stadium.capacity, demand: att.demand };
    expect(soldOutInfo(r)).toEqual({ soldOut: true, turnedAway: att.demand - small.stadium.capacity });
    expect(isSoldOut(r)).toBe(true);
  });

  it('soldOutInfo: 98 % de la capacidad, demanda por encima, partidas viejas y partidos sin taquilla', () => {
    expect(SOLD_OUT.share).toBe(0.98);
    expect(soldOutInfo({ attendance: 980, capacity: 1000, demand: 985 })).toEqual({ soldOut: true, turnedAway: 0 });
    expect(soldOutInfo({ attendance: 979, capacity: 1000, demand: 979 })).toEqual({ soldOut: false, turnedAway: 0 });
    expect(soldOutInfo({ attendance: 1000, capacity: 1000, demand: 1234.4 })).toEqual({ soldOut: true, turnedAway: 234 });
    // Partida vieja: el resultado no trae capacidad ni demanda.
    expect(soldOutInfo({ attendance: 5000 })).toEqual({ soldOut: false, turnedAway: 0 });
    expect(soldOutInfo({ attendance: 5000, capacity: 5000 })).toEqual({ soldOut: false, turnedAway: 0 });
    // Visitante o cancha neutral: sin asistencia propia.
    expect(soldOutInfo({ attendance: null, capacity: 1000, demand: 2000 })).toEqual({ soldOut: false, turnedAway: 0 });
    expect(isSoldOut({ attendance: 10, capacity: 0, demand: 20 })).toBe(false);
  });

  it('en una temporada real cada partido de local trae capacidad y demanda, y el ida y vuelta por JSON queda idéntico', () => {
    const g = createCareer({ seed: 8, tier: 6 });
    const home: MatchResult[] = [];
    while (!g.gameOver && g.week <= CALENDAR.leagueEnd && g.week < 30) {
      botWeek(g, BOTS.competent);
      for (const m of g.lastReport?.matches ?? []) if (m.home === g.userId && m.attendance !== null && m.comp === 'Liga') home.push(m);
    }
    expect(home.length).toBeGreaterThan(5);
    for (const m of home) {
      expect(m.capacity).toBeGreaterThan(0);
      expect(m.attendance!).toBeLessThanOrEqual(m.capacity!);
      expect(m.demand!).toBeGreaterThanOrEqual(m.attendance!);
      const info = soldOutInfo(m);
      expect(info.turnedAway).toBe(Math.max(0, Math.round(m.demand! - m.capacity!)));
    }
    const once = JSON.stringify(g);
    expect(JSON.stringify(JSON.parse(once))).toBe(once);
    expect(JSON.stringify(migrateGame(JSON.parse(once) as Game))).toBe(once);
  });
});

describe('Bloque 4 — escenarios de Taquilla', () => {
  it('cada escenario suma su contexto de tribuna y la API queda igual (orden, topes y llena = 100 %)', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    const u = userClub(g);
    const [mala, media, arriba] = getOccupancyScenarios(g, 1, 0.1);
    expect([mala?.key, media?.key, arriba?.key]).toEqual(['mala', 'media', 'arriba']);
    expect(mala!.occupancy).toBeLessThan(media!.occupancy);
    expect(media!.occupancy).toBeLessThan(arriba!.occupancy);
    const holders = seasonTicketHolders({ ...u, pricing: { p: 1, d: 0.1 } });
    const plain = (approval: number) => leagueAttendance({ ...u, pricing: { p: 1, d: 0.1 }, approval, seasonTickets: holders }).attendance / u.stadium.capacity;
    // Pelea arriba llena más que la aprobación sola (racha + recta final); mitad de tabla se enfría al final.
    expect(arriba!.occupancy).toBeGreaterThan(plain(OCCUPANCY_SCENARIOS.arriba.approval));
    expect(media!.occupancy).toBeLessThan(plain(OCCUPANCY_SCENARIOS.media.approval));
    expect(mala!.occupancy).toBeLessThan(plain(OCCUPANCY_SCENARIOS.mala.approval));
    log(`(B4) escenarios N4: mala ${(100 * mala!.occupancy).toFixed(1)} % · media ${(100 * media!.occupancy).toFixed(1)} % · arriba ${(100 * arriba!.occupancy).toFixed(1)} %`);
  });
});

describe('Bloque 4 — tienda reactiva', () => {
  it('solo con tienda: el momento multiplica el extra de la tienda, acotado entre −10 % y +25 %', () => {
    const c = clubWith(4, []);
    const none: Club = { ...c, stadium: { ...c.stadium, shop: { level: 0, opex: 0 } } };
    for (const m of [-1, -0.1, 0, 0.15, 0.25, 1]) {
      expect(shopFactor(none, m)).toBe(1);
      expect(merchAnnual(none, m)).toBe(merchAnnual(none));
    }
    const shop: Club = { ...c, stadium: { ...c.stadium, shop: { level: 1, opex: 100 } } };
    const up = VENUES.shop.uplift;
    expect(shopFactor(shop, 0)).toBe(1 + up);
    expect(shopFactor(shop, 0.25)).toBeCloseTo(1 + up * 1.25, 12);
    expect(shopFactor(shop, 5)).toBeCloseTo(1 + up * (1 + SHOP_MOMENT.maxUp), 12);
    expect(shopFactor(shop, -5)).toBeCloseTo(1 + up * (1 - SHOP_MOMENT.down), 12);
    expect(merchAnnual(shop, 0.25) / merchAnnual(shop, 0)).toBeCloseTo((1 + up * 1.25) / (1 + up), 12);
  });

  it('momento deportivo: Top 4 o racha suman, ambos topean en +25 %; abajo o sin ganar restan 10 %', () => {
    const t = table([70, 66, 62, 60, 58, 55, 53, 51, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26]);
    const club = (id: string, form: Result[]) => ({ ...clubWith(4, form), id });
    expect(shopMomentFrom(club('c2', []), t)).toBe(0.15);
    expect(shopMomentFrom(club('c10', ['G', 'G', 'G']), t)).toBe(0.15);
    expect(shopMomentFrom(club('c2', ['G', 'G', 'G']), t)).toBe(0.25);
    expect(shopMomentFrom(club('c10', []), t)).toBe(0);
    expect(shopMomentFrom(club('c19', []), t)).toBe(-0.1);
    expect(shopMomentFrom(club('c10', ['P', 'E', 'P'])), t)).toBe(-0.1);
    expect(shopMomentFrom(club('c19', ['P', 'E', 'P']), t)).toBe(-0.1);
    // Con menos de 5 fechas la tabla no cuenta.
    const early = t.map((r) => ({ ...r, p: SHOP_MOMENT.minPlayed - 1 }));
    expect(shopMomentFrom(club('c1', []), early)).toBe(0);
  });
});

describe('Bloque 4 — dilema de camisetas agotadas', () => {
  const def = DILEMMA_BY_ID['camisetas-agotadas']!;

  it('ánimo de éxito, institucional, 3 opciones con costo real y opción equilibrada suave (apto para la T1)', () => {
    expect(def.mood).toBe('exito');
    expect(def.category).toBe('INSTITUCIONAL');
    expect(def.options.length).toBe(3);
    for (const o of def.options) {
      const e = o.effects;
      const realCost = o.cost > 0 || (e.approval ?? 0) < 0 || (e.confidence ?? 0) < 0 || (e.squadMorale ?? 0) < 0;
      expect(realCost, o.id).toBe(true);
    }
    expect(def.options.find((o) => o.id === def.balanced)!.cost).toBeGreaterThan(0);
    expect(harshOnStart(def)).toBe(false);
  });

  it('aparece solo en racha buena o arriba: nunca en crisis ni en un momento neutral', () => {
    let seen = 0;
    for (const seed of [1, 2, 3]) {
      const g = midSeason(seed, 4, 20);
      const u = userClub(g);
      u.form = ['G', 'G', 'G', 'G', 'G'];
      if (dilemmaMood(g) === 'exito') {
        expect(dilemmaCandidates(g).some((c) => c.def.id === def.id), `seed ${seed} éxito`).toBe(true);
        seen++;
      }
      u.form = ['P', 'P', 'E', 'P', 'P'];
      expect(dilemmaCandidates(g).some((c) => c.def.id === def.id), `seed ${seed} sin ganar`).toBe(false);
      u.form = ['G', 'E', 'P', 'G', 'E'];
      if (dilemmaMood(g) === 'neutral') expect(dilemmaCandidates(g).some((c) => c.def.id === def.id), `seed ${seed} neutral`).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('g.rng intacto byte a byte al nacer y al resolver cada opción; la tanda extra sube las camisetas hasta el cierre', () => {
    const g = midSeason(3, 4, 18);
    const u = userClub(g);
    u.form = ['G', 'G', 'G', 'G', 'G'];
    const rngBefore = JSON.stringify(g.rng);
    dilemmaCandidates(g);
    const star = [...u.squad].sort((a, b) => b.ovr - a.ovr)[0]!;
    const d = createDilemma(g, def, star) as DilemmaDecision;
    expect(d.body).toContain(star.name);
    expect(d.body).not.toMatch(/[{}]/);
    expect(JSON.stringify(g.rng)).toBe(rngBefore);
    for (const o of def.options) {
      const copy = JSON.parse(JSON.stringify(g)) as Game;
      const cu = userClub(copy);
      const merch0 = merchAnnual(cu);
      const bal0 = cu.balance;
      resolveDilemma(copy, d, o.id);
      expect(JSON.stringify(copy.rng), o.id).toBe(rngBefore);
      expect(cu.balance - bal0, o.id).toBeCloseTo(o.cost < 0 ? d.amounts[o.id]! : -d.amounts[o.id]!, 6);
      if (o.effects.merchBoost) {
        expect(cu.merchBoost).toBe(MERCH_SELLOUT.boost);
        expect(merchAnnual(cu) / merch0).toBeCloseTo(1 + MERCH_SELLOUT.boost, 9);
        // JSON ida y vuelta con el campo nuevo.
        const once = JSON.stringify(copy);
        expect(JSON.stringify(migrateGame(JSON.parse(once) as Game))).toBe(once);
        // Vale hasta el cierre: la temporada siguiente arranca sin la tanda extra.
        const s = copy.season;
        while (!copy.gameOver && copy.season === s) botWeek(copy, BOTS.competent);
        expect(userClub(copy).merchBoost).toBeUndefined();
      } else expect(cu.merchBoost).toBeUndefined();
    }
    expect(JSON.stringify(g.rng)).toBe(rngBefore);
  });

  it('la tanda extra (A) rinde si llega temprano y la equilibrada nunca es gratis', () => {
    const g = midSeason(3, 4, 14);
    const u = userClub(g);
    const a = def.options.find((o) => o.id === 'A')!;
    const cost = d0(a.cost, u.tier);
    // Lo que suma la tanda en lo que queda de la temporada (semanas de liga, play-offs y receso).
    const weeksLeft = CALENDAR.weeks - g.week + 1;
    const extra = (merchAnnual(u) * MERCH_SELLOUT.boost * weeksLeft) / CALENDAR.weeks;
    log(`(B4) camisetas N4 Sem ${g.week}: tanda ${cost} vs venta extra ${Math.round(extra)}`);
    expect(extra).toBeGreaterThan(cost * 0.9);
    expect(ECONOMY.merchShare).toBeGreaterThan(0);
  });
});

/** Monto exacto de una opción en la división (fracción del ingreso anual). */
function d0(cost: number, tier: Tier): number {
  const g = createCareer({ seed: 1, tier });
  const d = createDilemma(g, DILEMMA_BY_ID['camisetas-agotadas']!, userClub(g).squad[0] ?? null) as DilemmaDecision;
  const id = DILEMMA_BY_ID['camisetas-agotadas']!.options.find((o) => o.cost === cost)!.id;
  return d.amounts[id]!;
}

describe('Bloque 4 — standings y ánimo siguen puros', () => {
  it('stretchStatuses no muta la tabla ni consume g.rng', () => {
    const g = midSeason(6, 2, CALENDAR.leagueStart + 30);
    const before = JSON.stringify(g);
    stretchStatuses(g, 2, 31);
    liveDemandOf(g, userClub(g));
    standings(g, 2);
    expect(JSON.stringify(g)).toBe(before);
  });
});
