/**
 * Auditoría del motor, ítem 1.2 — Copa Continental con un solo campeón.
 * Con más ingleses vivos que cruces en el cuadro de 16 (8, 4, 2, 1), se enfrentan entre sí (derbis):
 * nunca hay dos campeones, `cup.winner` no se pisa y el usuario conserva el trofeo y el logro.
 * Sin choque (n <= cruces) el comportamiento y el consumo de `g.rng` son los de siempre.
 */
import { describe, expect, it } from 'vitest';
import {
  APPROVAL_BANDS,
  CONTINENTAL,
  MATCH,
  achievementsMet,
  aftermath,
  bestXI,
  createCareer,
  createRng,
  credit,
  fmtDecimal,
  fmtMoney,
  addNews,
  int,
  lambdas,
  loadRetention,
  penaltyShootout,
  pick,
  pitchWear,
  playContinentalRound,
  poisson,
  range,
  recoverLoad,
  rivalSide,
  seasonTrophies,
  sideFactors,
  startContinental,
  timelineSide,
  toBars,
  userClub,
  xiMorale,
  finishUserMatch,
  injurySnapshot,
  continentalRoundAt,
  type Club,
  type ContinentalTie,
  type Game,
  type WeekReport,
} from '../engine';

const emptyReport = (g: Game): WeekReport => ({ season: g.season, week: g.week, matches: [], news: [], income: 0, expense: 0 });
const LAST = CONTINENTAL.rounds.length - 1;

/* ------------------------------------------------------------------ */
/* Copia fiel de la función ANTERIOR a la corrección (solo para comparar)  */
/* ------------------------------------------------------------------ */
const RIVAL_CITIES = ['Valmora', 'Lisbreck', 'Port Antal', 'Kristavik', 'San Orvieto', 'Bréhal', 'Ostrava Nova', 'Mirandel', 'Hallensee', 'Aldervik', 'Castellón Real', 'Noordhaven'];
const RIVAL_SUFFIX = ['FC', 'Athletic', 'Sporting', 'Union', 'Racing', 'Olympique', 'Real'];
const HOME_ADVANTAGE = (APPROVAL_BANDS.find((b) => b.name === 'Estable')?.home ?? 1.8) as number;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

function legacyFinishRun(g: Game, c: Club, round: number, champion: boolean): void {
  const cup = g.continentalCup;
  if (!cup) return;
  cup.reached[c.id] = champion ? 'Campeón' : (CONTINENTAL.rounds[round] as string);
  if (champion) {
    c.approval = clamp(c.approval + CONTINENTAL.approvalChampion, 0, 100);
    c.reputation = clamp(c.reputation + CONTINENTAL.reputationChampion, 0, 1);
  } else if (round >= 2) {
    c.approval = clamp(c.approval + CONTINENTAL.approvalSemis, 0, 100);
    c.reputation = clamp(c.reputation + CONTINENTAL.reputationSemis, 0, 1);
  }
}

function legacyPlayContinentalRound(g: Game, report: WeekReport): void {
  const cup = g.continentalCup;
  const r = continentalRoundAt(g.week);
  if (!cup || r < 0 || cup.round !== r || cup.alive.length === 0) return;
  const [lo, hi] = CONTINENTAL.rivalOvr[r] as readonly [number, number];
  const neutral = r === CONTINENTAL.rounds.length - 1;
  const survivors: string[] = [];
  for (const id of cup.alive) {
    const c = g.clubs[id] as Club;
    const rivalOvr = Math.round(range(g.rng, lo, hi) * 10) / 10;
    const rival = `${pick(g.rng, RIVAL_SUFFIX)} ${pick(g.rng, RIVAL_CITIES)}`;
    const home = !neutral && int(g.rng, 0, 1) === 1;
    const xi = bestXI(c);
    const mine = toBars(sideFactors(c, xi, { home, neutral, opponent: null }));
    const theirs = rivalOvr + (!home && !neutral ? HOME_ADVANTAGE : 0);
    const dR = home || neutral ? mine.total - theirs : theirs - mine.total;
    const [lh, la] = lambdas(dR);
    const g1 = poisson(g.rng, lh);
    const g2 = poisson(g.rng, la);
    const gf = home || neutral ? g1 : g2;
    const ga = home || neutral ? g2 : g1;
    let pens: ContinentalTie['pens'] = null;
    let won = gf > ga;
    if (gf === ga) {
      const so = penaltyShootout(
        g.rng,
        { base: mine.base, morale: xiMorale(xi), keeper: xi.find((x) => x.pos === 'POR')?.eff ?? MATCH.missingPlayer, total: mine.total },
        { base: rivalOvr, morale: MATCH.moral.center, keeper: rivalOvr, total: theirs },
      );
      pens = { for: so.home, against: so.away };
      won = so.homeWins;
    }
    const tie: ContinentalTie = { clubId: id, rival, rivalOvr, home, neutral, gf, ga, pens, won };
    cup.ties.push(tie);
    c.fatigue = Math.min(-MATCH.physical.min, c.fatigue + CONTINENTAL.fatigue);
    const before = c.isUser ? injurySnapshot(xi) : null;
    const venue = home && !neutral ? c : null;
    const scorers = aftermath(g, c, xi, gf, ga, 'Continental', venue);
    if (venue) pitchWear(venue);
    if (before) {
      const me = timelineSide(c, xi, scorers, before);
      const them = rivalSide(rival);
      tie.events = home || neutral ? finishUserMatch(g, { hg: gf, ag: ga, attendance: null }, me, them) : finishUserMatch(g, { hg: ga, ag: gf, attendance: null }, them, me);
    }
    if (won) credit(c, 'continental', CONTINENTAL.prizes[r] as number);
    if (won && r === CONTINENTAL.rounds.length - 1) {
      cup.winner = id;
      legacyFinishRun(g, c, r, true);
    } else if (!won) legacyFinishRun(g, c, r, false);
    if (won) survivors.push(id);
    if (c.isUser) {
      report.continental = tie;
      const score = pens ? `${gf}–${ga} (${pens.for}–${pens.against} pen.)` : `${gf}–${ga}`;
      const where = neutral ? 'en cancha neutral' : home ? 'de local' : 'de visitante';
      addNews(
        g,
        `Copa Continental · ${CONTINENTAL.rounds[r]}: ${c.name} ${score} ${rival} (OVR ${fmtDecimal(rivalOvr)}, ${where}). ${
          won ? (r === 3 ? `¡Campeones continentales! Premio ${fmtMoney(CONTINENTAL.prizes[3])}.` : `Pasamos de ronda: ${fmtMoney(CONTINENTAL.prizes[r] as number)}.`) : 'Quedamos eliminados.'
        }`,
      );
    }
  }
  cup.alive = survivors;
  cup.round = r + 1;
}

/* ------------------------------------------------------------------ */
/* Armado de escenarios                                                */
/* ------------------------------------------------------------------ */
const bases = new Map<number, Game>();
function baseCareer(seed: number): Game {
  let b = bases.get(seed);
  if (!b) {
    b = createCareer({ seed, tier: 1 });
    bases.set(seed, b);
  }
  return b;
}

/** Copa lista con `n` ingleses (el usuario y los primeros n−1 clubes de N1) y azar propio `k`. */
function edition(seed: number, n: number, k: number, userFirst = true): Game {
  const g = structuredClone(baseCareer(seed)) as Game;
  const u = userClub(g);
  const others = Object.values(g.clubs)
    .filter((c) => c.tier === 1 && !c.isUser)
    .map((c) => c.id)
    .sort();
  g.continental = userFirst ? [u.id, ...others.slice(0, n - 1)] : [...others.slice(0, n)];
  for (const c of Object.values(g.clubs)) c.ledger = {};
  g.rng = createRng(1_000 + k);
  startContinental(g);
  return g;
}

interface Played {
  g: Game;
  aliveBefore: string[][];
  derbiesByRound: number[];
  reports: WeekReport[];
}

function playAll(g: Game): Played {
  const cup = g.continentalCup;
  if (!cup) throw new Error('sin copa');
  const aliveBefore: string[][] = [];
  const derbiesByRound: number[] = [];
  const reports: WeekReport[] = [];
  let last = 0;
  CONTINENTAL.weeks.forEach((wk) => {
    // Entre ronda y ronda pasan semanas: el cansancio se descarga como en la temporada (si no, se apila).
    for (let w = last; last > 0 && w < wk; w++) for (const c of Object.values(g.clubs)) for (const p of c.squad) recoverLoad(p, loadRetention(c));
    last = wk;
    g.week = wk;
    aliveBefore.push([...cup.alive]);
    const n0 = cup.ties.length;
    const report = emptyReport(g);
    playContinentalRound(g, report);
    reports.push(report);
    derbiesByRound.push(cup.ties.slice(n0).filter((t) => t.rivalClubId).length / 2);
  });
  return { g, aliveBefore, derbiesByRound, reports };
}

const SEEDS = [3, 8, 13, 21, 34, 55, 89, 144];
const RUNS = 12;

describe('Auditoría 1.2 — Copa Continental con un solo campeón', () => {
  for (const n of [2, 3, 4, 5]) {
    it(`${n} ingleses (con el usuario): exactamente un campeón, nadie gana tras caer, premios una vez por ronda`, () => {
      let userTitles = 0;
      let derbies = 0;
      let editions = 0;
      for (const seed of SEEDS) {
        for (let k = 0; k < RUNS; k++) {
          const g = edition(seed, n, k);
          const cup = g.continentalCup;
          if (!cup) throw new Error('sin copa');
          const u = userClub(g);
          const trophiesBefore = g.trophies.length;
          const { aliveBefore, derbiesByRound } = playAll(g);
          editions++;
          derbies += derbiesByRound.reduce((s, x) => s + x, 0);

          // Cuadro coherente: tras cada ronda quedan a lo sumo tantos ingleses como cruces tiene la ronda siguiente.
          CONTINENTAL.weeks.forEach((_, r) => {
            const nAlive = (aliveBefore[r] as string[]).length;
            const T = CONTINENTAL.bracketTies[r] as number;
            expect(derbiesByRound[r]).toBe(Math.max(0, nAlive - T));
            // Pasan a la ronda siguiente a lo sumo tantos ingleses como cruces tiene esta ronda.
            if (r < LAST) expect((aliveBefore[r + 1] as string[]).length).toBeLessThanOrEqual(T);
          });

          // Un único campeón: el último vivo, y es el único club con reached = 'Campeón'.
          const champions = Object.entries(cup.reached).filter(([, v]) => v === 'Campeón').map(([id]) => id);
          const finalists = aliveBefore[LAST] as string[];
          if (finalists.length >= 2) expect(cup.winner).not.toBeNull();
          if (cup.winner) {
            expect(champions).toEqual([cup.winner]);
            expect(cup.alive).toEqual([cup.winner]);
          } else {
            expect(champions).toEqual([]);
            expect(cup.alive).toEqual([]);
          }
          // Todos los demás tienen una ronda alcanzada y ninguno sigue vivo.
          for (const id of cup.entrants) if (id !== cup.winner) expect(cup.reached[id]).toBeTruthy();

          // Nadie juega después de quedar eliminado, y cada club vivo juega exactamente una vez por ronda.
          const out = new Set<string>();
          let idx = 0;
          CONTINENTAL.weeks.forEach((_, r) => {
            const alive = aliveBefore[r] as string[];
            const ties = cup.ties.slice(idx, idx + alive.length);
            idx += alive.length;
            expect(ties.map((t) => t.clubId).sort()).toEqual([...alive].sort());
            for (const t of ties) {
              expect(out.has(t.clubId)).toBe(false);
              if (r === LAST) expect(t.neutral).toBe(true);
              if (t.rivalClubId) {
                // Derbi espejado: el otro club tiene el cruce inverso.
                const mirror = ties.find((x) => x.clubId === t.rivalClubId);
                expect(mirror?.rivalClubId).toBe(t.clubId);
                expect(mirror?.won).toBe(!t.won);
                expect([mirror?.gf, mirror?.ga]).toEqual([t.ga, t.gf]);
                expect(mirror?.pens ? [mirror.pens.for, mirror.pens.against] : null).toEqual(t.pens ? [t.pens.against, t.pens.for] : null);
                expect(t.rival).toBe((g.clubs[t.rivalClubId] as Club).displayName ?? (g.clubs[t.rivalClubId] as Club).name);
                expect(t.home && mirror?.home).toBe(false);
                if (!t.neutral) expect(t.home !== (mirror as ContinentalTie).home).toBe(true);
                if (t.gf === t.ga) expect(t.pens).not.toBeNull();
              }
              if (!t.won) out.add(t.clubId);
            }
          });
          expect(idx).toBe(cup.ties.length);

          // Premios: clasificación + un escalón por ronda ganada, una sola vez.
          for (const id of cup.entrants) {
            const won = cup.ties.filter((t) => t.clubId === id && t.won).length;
            const expected = CONTINENTAL.prizeEntry + CONTINENTAL.prizes.slice(0, won).reduce((s, x) => s + x, 0);
            expect(g.clubs[id]?.ledger.continental).toBeCloseTo(expected, 6);
          }
          if (cup.winner) expect(g.clubs[cup.winner]?.ledger.continental).toBe(26_500_000);

          // El usuario conserva trofeo y logro si ganó la final.
          const trophies = seasonTrophies(g, 1, undefined).filter((t) => t.kind === 'Copa Continental');
          const achieved = achievementsMet(g, 1, undefined).includes('continental');
          expect(g.trophies.length).toBe(trophiesBefore);
          if (cup.winner === u.id) {
            userTitles++;
            expect(trophies.length).toBe(1);
            expect(achieved).toBe(true);
          } else {
            expect(trophies.length).toBe(0);
            expect(achieved).toBe(false);
          }
        }
      }
      console.log(`(1.2) ${n} ingleses: ${editions} copas, ${derbies} derbis, usuario campeón ${userTitles}`);
      if (n >= 2) expect(derbies).toBeGreaterThan(0);
      expect(userTitles).toBeGreaterThan(0);
    });
  }

  it('el derbi del usuario es un partido real: informe, línea de tiempo, noticia y desgaste de ambos clubes', () => {
    let seen = 0;
    for (const seed of SEEDS) {
      for (let k = 0; k < 6; k++) {
        const g = edition(seed, 4, k);
        const cup = g.continentalCup as NonNullable<Game['continentalCup']>;
        const u = userClub(g);
        const { reports } = playAll(g);
        reports.forEach((rep, r) => {
          const t = rep.continental;
          if (!t || !t.rivalClubId) return;
          seen++;
          expect(t.clubId).toBe(u.id);
          expect(cup.ties).toContain(t);
          const rival = g.clubs[t.rivalClubId] as Club;
          expect(t.rival).toBe(rival.displayName ?? rival.name);
          expect(g.news.some((n) => n.week === CONTINENTAL.weeks[r] && n.text.includes('Copa Continental') && n.text.includes(CONTINENTAL.rounds[r] as string) && n.text.includes('derbi inglés') && n.text.includes(rival.displayName ?? rival.name))).toBe(true);
          const ev = t.events ?? [];
          const mineSide = t.home || t.neutral ? 'home' : 'away';
          const goals = (side: string): number => ev.filter((e) => (e.type === 'goal' || e.type === 'own_goal') && e.side === side).length;
          expect([goals(mineSide), goals(mineSide === 'home' ? 'away' : 'home')]).toEqual([t.gf, t.ga]);
        });
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('cup.winner no se pisa: reabrir la final con un campeón ya coronado no lo cambia', () => {
    // Primera edición (de varias semillas de azar) que termina con un campeón inglés.
    let g = edition(21, 5, 0);
    for (let k = 1; k < 60 && !g.continentalCup?.winner; k++) {
      g = edition(21, 5, k);
      playAll(g);
    }
    const cup = g.continentalCup as NonNullable<Game['continentalCup']>;
    const winner = cup.winner;
    expect(winner).not.toBeNull();
    // Final repetida a mano con todos los clubes de nuevo en carrera.
    for (let k = 0; k < 20; k++) {
      cup.alive = cup.entrants.slice(0, 2);
      cup.round = LAST;
      g.week = CONTINENTAL.weeks[LAST] as number;
      playContinentalRound(g, emptyReport(g));
      expect(cup.winner).toBe(winner);
    }
  });

  it('sin choque (n <= cruces) el resultado y el azar son idénticos a la función anterior', () => {
    let compared = 0;
    for (const seed of SEEDS) {
      for (const n of [1, 2, 3, 4, 5]) {
        for (let k = 0; k < 6; k++) {
          const a = edition(seed, n, k);
          const b = structuredClone(a) as Game;
          const ca = a.continentalCup as NonNullable<Game['continentalCup']>;
          const cb = b.continentalCup as NonNullable<Game['continentalCup']>;
          for (let r = 0; r < CONTINENTAL.weeks.length; r++) {
            if (ca.alive.length === 0 || ca.alive.length > (CONTINENTAL.bracketTies[r] as number)) break;
            a.week = b.week = CONTINENTAL.weeks[r] as number;
            const ra = emptyReport(a);
            const rb = emptyReport(b);
            playContinentalRound(a, ra);
            legacyPlayContinentalRound(b, rb);
            expect(a.rng.s).toBe(b.rng.s);
            expect(JSON.stringify(ca)).toBe(JSON.stringify(cb));
            expect(JSON.stringify(ra)).toBe(JSON.stringify(rb));
            expect(JSON.stringify(a)).toBe(JSON.stringify(b));
            compared++;
          }
        }
      }
    }
    // Con un solo inglés se comparan siempre las 4 rondas mientras siga vivo.
    expect(compared).toBeGreaterThan(100);
  });

  it('con un solo inglés nunca hay derbis ni más de un campeón', () => {
    for (const seed of SEEDS) {
      for (let k = 0; k < 10; k++) {
        const g = edition(seed, 1, k);
        const cup = g.continentalCup as NonNullable<Game['continentalCup']>;
        playAll(g);
        expect(cup.ties.every((t) => !t.rivalClubId)).toBe(true);
        expect(Object.values(cup.reached).filter((v) => v === 'Campeón').length).toBeLessThanOrEqual(1);
      }
    }
  });
});
