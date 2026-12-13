/**
 * Invariante 12 — línea de tiempo, tabla en vivo, estadísticas de carrera y récords (Fase 2A):
 * (a) los eventos del partido del usuario cuadran con el marcador, con minutos en rango y ordenados;
 * (b) la tabla en vivo en el minuto 94 es exactamente la tabla post-fecha (fechas 34–38);
 * (c) careerApps / careerGoals acumulan como apps / goals y los récords se llenan;
 * (d) determinismo: misma semilla, mismos eventos; y la línea de tiempo no cambia resultados ni el RNG.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CALENDAR,
  ECONOMY,
  TIMELINE,
  aftermath,
  bestXI,
  buildUserEvents,
  createCareer,
  executeSigning,
  finishUserMatch,
  getLiveStandingsAtMinute,
  injurySnapshot,
  rivalSide,
  sellPlayer,
  simulateMatch,
  sortTable,
  standings,
  timelineSide,
  userClub,
  type Club,
  type Game,
  type MatchEvent,
  type MatchResult,
  type Player,
  type TableRow,
  type WeekReport,
} from '../engine';
import { BOTS, botWeek, newBotCareer } from './bots';

const log = (s: string): void => console.log(s);

/** Juega con el bot competente y devuelve el reporte de cada semana. */
function playWeeks(g: Game, until: (g: Game) => boolean, onReport?: (r: WeekReport, before: Game) => void, keepBefore = false): WeekReport[] {
  const out: WeekReport[] = [];
  let guard = 0;
  while (!g.gameOver && !until(g) && guard++ < 2_000) {
    const snapshot = keepBefore ? (structuredClone(g) as Game) : g;
    botWeek(g, BOTS.competent);
    const r = g.lastReport as WeekReport;
    out.push(r);
    onReport?.(r, snapshot);
  }
  return out;
}

const goalsOf = (events: readonly MatchEvent[], side: 'home' | 'away'): number =>
  events.filter((e) => e.side === side && (e.type === 'goal' || e.type === 'own_goal')).length;

const inClub = (c: Club, id: number): boolean => c.squad.some((p) => p.id === id) || (c.loanedOut ?? []).some((p) => p.id === id);

const rowKey = (r: TableRow): string => `${r.id}:${r.p}:${r.w}:${r.d}:${r.l}:${r.gf}:${r.ga}:${r.pts}`;

describe('Invariante 12 (a) — eventos del partido del usuario', () => {
  it('en 100+ partidos: goles por lado === marcador, minutos en rango y ordenados', () => {
    // Se encadenan carreras con semillas consecutivas (máx. CHAIN) hasta auditar 100 partidos: un descenso temprano de
    // N6 (game over) no deja el test corto, y el tope evita bucles o falsos verdes si hubiera descensos masivos.
    const CHAIN = 5;
    let matches = 0;
    let ownGoals = 0;
    let injuries = 0;
    let late = 0;
    let careers = 0;
    for (let seed = 1201; seed < 1201 + CHAIN && matches < 100; seed++) {
      careers++;
      const g = newBotCareer({ seed });
      playWeeks(
        g,
        () => matches >= 100,
        (r, before) => {
          // La semana de la final del play-off corre también el cierre automático (retiros, vencimientos, mercado de
          // la IA): ahí el plantel del momento del partido es el de antes de la semana. En el resto, el de después.
          const roster = before.season !== g.season ? before : g;
          for (const m of r.matches) {
            matches++;
            const ev = m.events;
            expect(ev, `${m.comp} ${m.round} sin eventos`).toBeDefined();
            if (!ev) continue;
            expect(goalsOf(ev, 'home')).toBe(m.hg);
            expect(goalsOf(ev, 'away')).toBe(m.ag);
            for (let i = 0; i < ev.length; i++) {
              const e = ev[i] as MatchEvent;
              expect(Number.isInteger(e.minute)).toBe(true);
              expect(e.minute).toBeGreaterThanOrEqual(1);
              expect(e.minute).toBeLessThanOrEqual(e.type === 'injury' ? TIMELINE.regularMinutes : TIMELINE.maxMinute);
              if (i > 0) expect(e.minute).toBeGreaterThanOrEqual((ev[i - 1] as MatchEvent).minute);
              expect(e.playerName.length).toBeGreaterThan(0);
              const scoring = roster.clubs[e.side === 'home' ? m.home : m.away] as Club;
              const conceding = roster.clubs[e.side === 'home' ? m.away : m.home] as Club;
              // Gol: de un jugador del lado que suma. Gol en contra: de un jugador del rival. Lesión: del propio lado.
              if (e.type === 'goal' || e.type === 'injury') expect(inClub(scoring, e.playerId)).toBe(true);
              if (e.type === 'own_goal') {
                ownGoals++;
                expect(inClub(conceding, e.playerId)).toBe(true);
                expect(inClub(scoring, e.playerId)).toBe(false);
              }
              if (e.type === 'injury') injuries++;
              if (e.minute > TIMELINE.regularMinutes) late++;
            }
          }
        },
        true,
      );
    }
    log(`(a) ${matches} partidos del usuario en ${careers} carrera(s): ${ownGoals} goles en contra, ${injuries} lesiones, ${late} goles en el descuento`);
    expect(matches).toBeGreaterThanOrEqual(100);
    expect(ownGoals).toBeGreaterThan(0);
    expect(injuries).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(0);
  });

  it('lesiones y goles en contra: cuadran con lo que hizo aftermath (partidos sueltos)', () => {
    const g = createCareer({ seed: 1202, tier: 4 });
    const u = userClub(g);
    const rivals = g.divisions[u.tier].filter((id) => id !== u.id);
    let injured = 0;
    let ownGoals = 0;
    for (let i = 0; i < 400; i++) {
      g.season = 1 + Math.floor(i / 38);
      g.week = CALENDAR.leagueStart + (i % 38);
      const other = g.clubs[rivals[i % rivals.length] as string] as Club;
      const [home, away] = i % 2 === 0 ? [u, other] : [other, u];
      for (const c of [home, away]) for (const p of c.squad) p.injury = 0;
      const { result, homeXI, awayXI } = simulateMatch(g, home, away, { comp: 'Liga', round: 'Prueba', neutral: false, knockout: false });
      const goalsBefore = new Map([...homeXI, ...awayXI].flatMap((x) => (x.player ? [[x.player.id, x.player.goals] as const] : [])));
      const before = injurySnapshot(homeXI, awayXI);
      const homeScorers = aftermath(g, home, homeXI, result.hg, result.ag, 'Liga');
      const awayScorers = aftermath(g, away, awayXI, result.ag, result.hg, 'Liga');
      const hurt = new Set([...homeXI, ...awayXI].flatMap((x) => (x.player && x.player.injury > 0 ? [x.player.id] : [])));
      const rngBefore = g.rng.s;
      const events = finishUserMatch(g, result, timelineSide(home, homeXI, homeScorers, before), timelineSide(away, awayXI, awayScorers, before));
      // La línea de tiempo no consume números del RNG de la partida.
      expect(g.rng.s).toBe(rngBefore);
      expect(goalsOf(events, 'home')).toBe(result.hg);
      expect(goalsOf(events, 'away')).toBe(result.ag);
      expect(new Set(events.filter((e) => e.type === 'injury').map((e) => e.playerId))).toEqual(hurt);
      injured += hurt.size;
      // Después de corregir los goles en contra, cada jugador suma exactamente sus eventos 'goal'.
      for (const x of [...homeXI, ...awayXI]) {
        if (!x.player) continue;
        const own = events.filter((e) => e.type === 'goal' && e.playerId === x.player?.id).length;
        expect(x.player.goals - (goalsBefore.get(x.player.id) ?? 0)).toBe(own);
      }
      for (const e of events.filter((ev) => ev.type === 'own_goal')) {
        ownGoals++;
        const victims = (e.side === 'home' ? awayXI : homeXI).map((x) => x.player?.id);
        expect(victims).toContain(e.playerId);
      }
    }
    log(`(a) 400 partidos sueltos: ${injured} lesionados y ${ownGoals} goles en contra, todos en la línea de tiempo`);
    expect(injured).toBeGreaterThan(0);
    expect(ownGoals).toBeGreaterThan(0);
  });

  it('rival continental generado: sus goles figuran a nombre del equipo y cuadran con el marcador', () => {
    const g = createCareer({ seed: 1203, tier: 1 });
    const u = userClub(g);
    const xi = bestXI(u);
    const before = injurySnapshot(xi);
    const scorers = aftermath(g, u, xi, 3, 2, 'Continental');
    const events = finishUserMatch(g, { hg: 3, ag: 2, attendance: null }, timelineSide(u, xi, scorers, before), rivalSide('Sporting Valmora'));
    expect(goalsOf(events, 'home')).toBe(3);
    expect(goalsOf(events, 'away')).toBe(2);
    expect(events.filter((e) => e.side === 'away' && e.type === 'goal').every((e) => e.playerId === -1 && e.playerName === 'Sporting Valmora')).toBe(true);
    expect(u.records.biggestWin).toEqual({ gf: 3, ga: 2, opponent: 'Sporting Valmora', season: g.season });
  });
});

describe('Invariante 12 (b) — tabla en vivo de las fechas 34–38', () => {
  it('en el minuto 94 da exactamente la tabla post-fecha', () => {
    let checked = 0;
    for (const seed of [1211, 1212]) {
      const g = newBotCareer({ seed });
      playWeeks(
        g,
        (x) => x.season > 1,
        (r, prev) => {
          const md = r.week - CALENDAR.leagueStart + 1;
          if (md < TIMELINE.liveFromMatchday || md > CALENDAR.matchdays) {
            expect(r.live ?? null).toBeNull();
            return;
          }
          const live = r.live;
          expect(live).toBeTruthy();
          if (!live) return;
          expect(live.matchday).toBe(md);
          expect(live.tier).toBe(userClub(prev).tier);
          expect(live.fixtures).toHaveLength(10);
          // La tabla previa es una copia de la tabla antes de jugar la fecha.
          expect(live.preTable.map(rowKey)).toEqual(standings(prev, live.tier).map(rowKey));
          for (const f of live.fixtures) {
            expect(f.goalMinutes.home).toHaveLength(f.hg);
            expect(f.goalMinutes.away).toHaveLength(f.ag);
            for (const m of [...f.goalMinutes.home, ...f.goalMinutes.away]) {
              expect(m).toBeGreaterThanOrEqual(1);
              expect(m).toBeLessThanOrEqual(TIMELINE.maxMinute);
            }
          }
          // El partido del usuario: mismos minutos que sus eventos.
          const mine = r.matches.find((m) => m.comp === 'Liga') as MatchResult;
          const fx = live.fixtures.find((f) => f.home === mine.home && f.away === mine.away);
          const ev = mine.events ?? [];
          const mins = (side: 'home' | 'away'): number[] => ev.filter((e) => e.side === side && e.type !== 'injury').map((e) => e.minute);
          expect(fx?.goalMinutes).toEqual({ home: mins('home'), away: mins('away') });

          // Tabla post-fecha (si la IA entró en administración esta semana, se le devuelven los puntos quitados).
          const post = standings(g, live.tier).map((row) => ({ ...row }));
          for (const row of post) {
            const n = (g.clubs[row.id]?.stats.administrations ?? 0) - (prev.clubs[row.id]?.stats.administrations ?? 0);
            row.pts += n * ECONOMY.aiAdministrationPoints;
          }
          sortTable(post, g);
          const at94 = getLiveStandingsAtMinute(live.preTable, live.fixtures, TIMELINE.maxMinute, g);
          expect(at94.map((x) => [x.id, x.pts, x.gf, x.ga])).toEqual(post.map((x) => [x.id, x.pts, x.gf, x.ga]));
          expect(at94.map(rowKey)).toEqual(post.map(rowKey));
          // Antes del pitazo inicial es la tabla previa; la función no muta sus argumentos.
          expect(getLiveStandingsAtMinute(live.preTable, live.fixtures, 0, g).map(rowKey)).toEqual(live.preTable.map(rowKey));
          // En el entretiempo, cada partido suma los goles de hasta el minuto 45.
          const ht = getLiveStandingsAtMinute(live.preTable, live.fixtures, 45, g);
          const gfAt = (id: string): number => ht.find((x) => x.id === id)?.gf ?? 0;
          for (const f of live.fixtures) {
            const pre = live.preTable.find((x) => x.id === f.home) as TableRow;
            expect(gfAt(f.home) - pre.gf).toBe(f.goalMinutes.home.filter((m) => m <= 45).length);
          }
          checked++;
        },
        true,
      );
    }
    log(`(b) ${checked} fechas en vivo verificadas contra la tabla post-fecha`);
    expect(checked).toBe(10);
  });
});

describe('Invariante 12 (c) — estadísticas de carrera y récords', () => {
  it('careerApps / careerGoals acumulan lo mismo que apps / goals y los récords se llenan', () => {
    const g = newBotCareer({ seed: 1221 });
    const u = userClub(g);
    const initial = new Set(u.squad.map((p) => p.id));
    const matches: { season: number; m: MatchResult }[] = [];
    const collect = (r: WeekReport): void => {
      for (const m of r.matches) matches.push({ season: r.season, m });
    };
    const present = (): Player[] => userClub(g).squad.filter((p) => initial.has(p.id) && !p.loanFrom);

    // Temporada 1, antes de la final del play-off (que se juega junto con el cierre).
    playWeeks(g, (x) => x.week === CALENDAR.playoffFinal, collect);
    let n = 0;
    for (const p of present()) {
      expect(p.careerApps, p.name).toBe(p.apps);
      expect(p.careerGoals, p.name).toBe(p.goals);
      n++;
    }
    expect(n).toBeGreaterThan(10);
    expect(present().reduce((s, p) => s + p.careerApps, 0)).toBeGreaterThan(300);

    // Cierre de la temporada 1 y temporada 2 completa hasta la final del play-off.
    playWeeks(g, (x) => x.season === 2, collect);
    const afterS1 = new Map(present().map((p) => [p.id, { apps: p.careerApps, goals: p.careerGoals }]));
    playWeeks(g, (x) => x.season === 2 && x.week === CALENDAR.playoffFinal, collect);
    let m2 = 0;
    for (const p of present()) {
      const s1 = afterS1.get(p.id);
      if (!s1) continue;
      expect(p.careerApps, p.name).toBe(s1.apps + p.apps);
      expect(p.careerGoals, p.name).toBe(s1.goals + p.goals);
      m2++;
    }
    expect(m2).toBeGreaterThan(5);

    // Récords: mayor goleada y asistencia récord, recalculados desde los partidos jugados.
    const rec = userClub(g).records;
    const uid = g.userId;
    let best: { gf: number; ga: number; opponent: string; season: number } | null = null;
    let crowd: { attendance: number; opponent: string; season: number } | null = null;
    for (const { season, m } of matches) {
      const home = m.home === uid;
      const gf = home ? m.hg : m.ag;
      const ga = home ? m.ag : m.hg;
      const opponent = (g.clubs[home ? m.away : m.home] as Club).name;
      if (gf > ga && (!best || gf - ga > best.gf - best.ga || (gf - ga === best.gf - best.ga && gf > best.gf))) best = { gf, ga, opponent, season };
      if (home && m.attendance !== null && m.attendance > (crowd?.attendance ?? 0)) crowd = { attendance: m.attendance, opponent, season };
    }
    log(`(c) mayor goleada ${JSON.stringify(rec.biggestWin)} · asistencia ${JSON.stringify(rec.recordAttendance)}`);
    log(`(c) goleador ${JSON.stringify(rec.allTimeTopScorer)} · presencias ${JSON.stringify(rec.allTimeTopApps)}`);
    expect(best).not.toBeNull();
    expect(rec.biggestWin).toEqual(best);
    expect(rec.recordAttendance).toEqual(crowd);
    const squad = userClub(g).squad;
    const topGoals = Math.max(...squad.map((p) => p.careerGoals));
    const topApps = Math.max(...squad.map((p) => p.careerApps));
    expect(rec.allTimeTopScorer).not.toBeNull();
    expect(rec.allTimeTopApps).not.toBeNull();
    expect(rec.allTimeTopScorer?.goals ?? 0).toBeGreaterThanOrEqual(topGoals);
    expect(rec.allTimeTopApps?.apps ?? 0).toBeGreaterThanOrEqual(topApps);
    const scorer = squad.find((p) => p.id === rec.allTimeTopScorer?.playerId);
    if (scorer) expect(scorer.careerGoals).toBe(rec.allTimeTopScorer?.goals);
    const apps = squad.find((p) => p.id === rec.allTimeTopApps?.playerId);
    if (apps) expect(apps.careerApps).toBe(rec.allTimeTopApps?.apps);
  });

  it('fichajes y ventas: récords de compra y venta del usuario y reseteo del historial en el club', () => {
    const g = createCareer({ seed: 1222, tier: 3, balance: 50_000_000 });
    const u = userClub(g);
    const ai = g.clubs[g.divisions[2][0] as string] as Club;
    const target = ai.squad[0] as Player;
    target.careerApps = 40;
    target.careerGoals = 12;
    target.seasonsAtClub = 3;
    const ok = executeSigning(g, u, { kind: 'transfer', player: target, fromClub: ai.id, fee: 2_000_000, wage: target.wage, years: 3, signingBonus: 0, round: 0 });
    expect(ok).toBe(true);
    expect([target.careerApps, target.careerGoals, target.seasonsAtClub]).toEqual([0, 0, 0]);
    expect(u.records.recordSigning).toEqual({ player: target.name, amount: 2_000_000, season: g.season });
    // Un fichaje más barato no pisa el récord.
    const cheap = ai.squad[0] as Player;
    expect(executeSigning(g, u, { kind: 'transfer', player: cheap, fromClub: ai.id, fee: 500_000, wage: cheap.wage, years: 2, signingBonus: 0, round: 0 })).toBe(true);
    expect(u.records.recordSigning?.amount).toBe(2_000_000);

    const star = u.squad[0] as Player;
    star.careerApps = 120;
    star.careerGoals = 30;
    star.seasonsAtClub = 4;
    sellPlayer(u, star, ai, 3_500_000, g.season);
    expect(u.records.recordSale).toEqual({ player: star.name, amount: 3_500_000, season: g.season });
    expect([star.careerApps, star.careerGoals, star.seasonsAtClub]).toEqual([0, 0, 0]);
    // Las ventas entre la IA no generan récords del usuario ni de la IA.
    sellPlayer(ai, ai.squad[1] as Player, u, 9_000_000, g.season);
    expect(ai.records.recordSale).toBeNull();
    expect(u.records.recordSale?.amount).toBe(3_500_000);
  });
});

describe('Invariante 12 (d) — determinismo y cero impacto en el balance', () => {
  afterEach(() => {
    vi.doUnmock('../engine/timeline');
    vi.resetModules();
  });

  const eventsOf = (reports: WeekReport[]): string =>
    JSON.stringify(reports.map((r) => [r.week, r.matches.map((m) => m.events), r.live ?? null]));

  it('misma semilla, mismos eventos y misma tabla en vivo', () => {
    const a = newBotCareer({ seed: 1231 });
    const b = newBotCareer({ seed: 1231 });
    const ra = playWeeks(a, (x) => x.season > 1);
    const rb = playWeeks(b, (x) => x.season > 1);
    expect(eventsOf(ra)).toBe(eventsOf(rb));
    expect(ra.some((r) => (r.matches[0]?.events?.length ?? 0) > 0)).toBe(true);
    expect(a.rng.s).toBe(b.rng.s);
  });

  it('generar eventos no cambia resultados, tablas, economía ni el estado del RNG', async () => {
    type Engine = typeof import('../engine');
    type Bots = typeof import('./bots');
    const SEASONS = 2;
    const fingerprint = (eng: Engine, bots: Bots): string => {
      const g = bots.newBotCareer({ seed: 1232 });
      while (!g.gameOver && g.season <= SEASONS) bots.botWeek(g, bots.BOTS.competent);
      return JSON.stringify({
        rng: g.rng.s,
        week: g.week,
        history: g.history,
        tables: eng.TIER_LIST.map((t) => eng.standings(g, t)),
        clubs: Object.values(g.clubs).map((c) => [c.id, c.tier, c.balance, c.approval, c.fanbase, c.squad.map((p) => [p.id, p.ovr, p.wage, p.apps, p.injury])]),
      });
    };
    const withTimeline = fingerprint(await import('../engine'), await import('./bots'));

    // Misma corrida con la línea de tiempo apagada (sin eventos, sin tabla en vivo, sin estadísticas de carrera).
    vi.resetModules();
    vi.doMock('../engine/timeline', async (importOriginal) => {
      const orig = await importOriginal<typeof import('../engine/timeline')>();
      return {
        ...orig,
        finishUserMatch: (): MatchEvent[] => [],
        startLiveMatchday: (): null => null,
        noteTransferRecord: (): void => undefined,
        resetCareer: (): void => undefined,
      };
    });
    const eng = await import('../engine');
    const bots = await import('./bots');
    const probe = eng.createCareer({ seed: 1 });
    // Sanidad: el motor recargado usa la versión apagada.
    expect(eng.finishUserMatch(probe, { hg: 1, ag: 0, attendance: null }, eng.rivalSide('A'), eng.rivalSide('B'))).toEqual([]);
    const without = fingerprint(eng, bots);
    expect(without).toBe(withTimeline);
  });

  it('buildUserEvents no consume números de g.rng y depende solo de la sub-semilla del partido', () => {
    const g = createCareer({ seed: 1233 });
    const u = userClub(g);
    const other = g.clubs[g.divisions[u.tier].find((id) => id !== u.id) as string] as Club;
    const hx = bestXI(u);
    const ax = bestXI(other);
    const before = injurySnapshot(hx, ax);
    const players = (xi: typeof hx): Player[] => xi.flatMap((x) => (x.player ? [x.player] : []));
    const home = timelineSide(u, hx, players(hx).slice(-3), before);
    const away = timelineSide(other, ax, players(ax).slice(-2), before);
    const s = g.rng.s;
    const ev1 = buildUserEvents(g, home, away, 3, 2);
    const ev2 = buildUserEvents(g, home, away, 3, 2);
    expect(g.rng.s).toBe(s);
    expect(ev2).toEqual(ev1);
    expect(goalsOf(ev1, 'home')).toBe(3);
    expect(goalsOf(ev1, 'away')).toBe(2);
    // Otra semana, otra sub-semilla: cambian los minutos.
    g.week++;
    expect(JSON.stringify(buildUserEvents(g, home, away, 3, 2))).not.toBe(JSON.stringify(ev1));
  });
});
