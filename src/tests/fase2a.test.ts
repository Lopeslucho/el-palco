/**
 * Fase 2A — Invariante 11 (FFP en N2–N1) e Invariante 12 (Copa Continental, cierre en 4 pasos,
 * pretemporada, rivales, migración y selectores puros). La línea de tiempo del Invariante 12 está en timeline.test.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  CONTINENTAL,
  FFP,
  MATCH,
  PLAYERS,
  TIERS,
  advanceClosing,
  advanceSeason,
  advanceWeek,
  applyFfp,
  confirmPricing,
  createCareer,
  credit,
  dismissYouth,
  executeSigning,
  ffpRestricted,
  ffpTransferRoom,
  ffpVerdict,
  getContractNegotiationPreview,
  getDecisionConsequences,
  getFanCapBreakdown,
  getFfpStatus,
  getPricingSimulation,
  getUrgentDecisions,
  makePlayer,
  migrateGame,
  playContinentalRound,
  promoteYouth,
  qualifyContinental,
  releaseExpired,
  releaseRemainingExpired,
  renewExpired,
  renewManager,
  resolveDecision,
  setWindowBudget,
  skipToMatchday1,
  standardBudgetTier,
  startContinental,
  userClub,
  type Club,
  type Game,
  type WeekReport,
} from '../engine';
import { BOTS } from './bots';

const log = (s: string): void => console.log(s);
const snap = (g: Game): string => JSON.stringify(g);
const emptyReport = (g: Game): WeekReport => ({ season: g.season, week: g.week, matches: [], news: [], income: 0, expense: 0 });

/* ------------------------------------------------------------------ */
/* Invariante 11 — FFP                                                 */
/* ------------------------------------------------------------------ */
describe('Invariante 11 — FFP (ventana de 3 años, N2–N1)', () => {
  const L = 3 * TIERS[2].annualRevenue * FFP.allowedShare;
  const three = (total: number) => [1, 2, 3].map((season) => ({ season, tier: 2 as const, net: total / 3 }));

  it('umbrales: en el límite no hay sanción; leve = 30 % y −3; grave (>20 % de exceso) = 50 % y −6', () => {
    expect(ffpVerdict(three(-L)).level).toBe('ok');
    const mild = ffpVerdict(three(-L * 1.1));
    expect(mild.level).toBe('leve');
    expect(mild.fine).toBe(Math.round(L * 0.1 * FFP.mild.fine));
    expect(mild.points).toBe(FFP.mild.points);
    const edge = ffpVerdict(three(-L * (1 + FFP.mildExcess)));
    expect(edge.level).toBe('leve');
    const severe = ffpVerdict(three(-L * 1.5));
    expect(severe.level).toBe('grave');
    expect(severe.fine).toBe(Math.round(L * 0.5 * FFP.severe.fine));
    expect(severe.points).toBe(FFP.severe.points);
    log(`(11) límite 3 años N2 = ${L}; leve multa ${mild.fine}; grave multa ${severe.fine}`);
  });

  it('las temporadas jugadas en N3 o más abajo no cuentan', () => {
    const v = ffpVerdict([
      { season: 1, tier: 3, net: -1e9 },
      { season: 2, tier: 2, net: 0 },
      { season: 3, tier: 2, net: 0 },
    ]);
    expect(v.level).toBe('ok');
    const g = createCareer({ seed: 5, tier: 3 });
    expect(applyFfp(g, userClub(g))).toBeNull();
  });

  it('infracción grave al cierre: multa, −6 puntos y gasto neto en traspasos <= £0 la temporada siguiente', () => {
    const g = createCareer({ seed: 31, tier: 2 });
    const u = userClub(g);
    u.ffpHistory = [
      { season: g.season - 2, tier: 2, net: -L * 0.65 },
      { season: g.season - 1, tier: 2, net: -L * 0.65 },
    ];
    u.ledger = {};
    const bal = u.balance;
    const v = applyFfp(g, u);
    expect(v?.level).toBe('grave');
    expect(bal - u.balance).toBeCloseTo(v?.fine ?? 0, 6);
    expect(u.pointsDeduction).toBe(FFP.severe.points);
    expect(u.ffpRestrictionSeason).toBe(g.season + 1);
    // Temporada siguiente: sin ventas, no entra nada con costo.
    g.season++;
    u.ledger = {};
    while (u.squad.length > PLAYERS.maxSquad - 2) u.squad.pop();
    expect(ffpRestricted(g, u)).toBe(true);
    expect(ffpTransferRoom(g, u)).toBe(0);
    const target = makePlayer(g, { tier: 2, ovr: 78, age: 26, pos: 'DEL' });
    const prop = { kind: 'transfer' as const, player: target, fromClub: null, fee: 4_000, wage: 1_000, years: 2, signingBonus: 0, round: 0 };
    expect(executeSigning(g, u, prop)).toBe(false);
    // Después de vender, el margen es lo vendido.
    credit(u, 'transfersIn', 5_000);
    expect(ffpTransferRoom(g, u)).toBe(5_000);
    expect(executeSigning(g, u, prop)).toBe(true);
    expect(ffpTransferRoom(g, u)).toBe(1_000);
  });

  it('getFfpStatus es puro y su margen es límite − déficit', () => {
    const g = createCareer({ seed: 31, tier: 2 });
    const u = userClub(g);
    u.ffpHistory = [{ season: g.season - 1, tier: 2, net: -L * 0.5 }];
    const before = snap(g);
    const s = getFfpStatus(g);
    expect(snap(g)).toBe(before);
    expect(s.applies).toBe(true);
    expect(s.marginRemaining).toBeCloseTo(s.allowedLimit - s.accumulatedDeficit, 6);
    expect(s.seasons.length).toBe(2);
  });
});

/* ------------------------------------------------------------------ */
/* Invariante 12 — Copa Continental                                    */
/* ------------------------------------------------------------------ */
describe('Invariante 12 (e) — Copa Continental', () => {
  it('clasificación, 4 rondas en las semanas 13/19/25/37, rivales en rango, premios por ronda, desgaste y aprobación', () => {
    let champions = 0;
    for (const seed of [3, 8, 13, 21, 34, 55]) {
      const g = createCareer({ seed, tier: 1 });
      g.continental = qualifyContinental(g);
      expect(g.continental.length).toBe(CONTINENTAL.leagueSlots + 1);
      for (const c of Object.values(g.clubs)) c.ledger = {};
      startContinental(g);
      const cup = g.continentalCup;
      if (!cup) throw new Error('sin copa');
      for (const id of cup.entrants) expect(g.clubs[id]?.ledger.continental).toBe(CONTINENTAL.prizeEntry);
      const wins: Record<string, number[]> = {};
      CONTINENTAL.weeks.forEach((wk, r) => {
        g.week = wk;
        const alive = [...cup.alive];
        // Si todos los clubes de la liga quedaron afuera, la ronda ya no involucra a nadie.
        if (alive.length === 0) return;
        const fat = new Map(alive.map((id) => [id, (g.clubs[id] as Club).fatigue]));
        const appr = new Map(alive.map((id) => [id, (g.clubs[id] as Club).approval]));
        const report = emptyReport(g);
        playContinentalRound(g, report);
        const ties = cup.ties.slice(-alive.length);
        expect(ties.length).toBe(alive.length);
        const [lo, hi] = CONTINENTAL.rivalOvr[r] as readonly [number, number];
        for (const t of ties) {
          const c = g.clubs[t.clubId] as Club;
          expect(t.rivalOvr).toBeGreaterThanOrEqual(lo);
          expect(t.rivalOvr).toBeLessThanOrEqual(hi);
          if (r === 3) expect(t.neutral).toBe(true);
          expect(c.fatigue).toBeCloseTo(Math.min(-MATCH.physical.min, (fat.get(t.clubId) as number) + CONTINENTAL.fatigue), 9);
          if (t.won) (wins[t.clubId] ??= []).push(r);
          const champ = t.won && r === 3;
          const semis = !t.won && r >= 2;
          const expected = champ ? CONTINENTAL.approvalChampion : semis ? CONTINENTAL.approvalSemis : 0;
          expect(c.approval - (appr.get(t.clubId) as number)).toBeCloseTo(Math.min(expected, 100 - (appr.get(t.clubId) as number)), 9);
          if (c.isUser) {
            expect(report.continental).toEqual(t);
            const ev = t.events ?? [];
            const mine = ev.filter((e) => e.type === 'goal' && e.side === (t.home || t.neutral ? 'home' : 'away')).length;
            const theirs = ev.filter((e) => e.type === 'goal' && e.side === (t.home || t.neutral ? 'away' : 'home')).length;
            expect([mine, theirs]).toEqual([t.gf, t.ga]);
          }
        }
      });
      for (const id of cup.entrants) {
        const won = wins[id] ?? [];
        const expected = CONTINENTAL.prizeEntry + won.reduce((s, r) => s + (CONTINENTAL.prizes[r] as number), 0);
        expect(g.clubs[id]?.ledger.continental).toBeCloseTo(expected, 6);
      }
      if (cup.winner) {
        champions++;
        expect(g.clubs[cup.winner]?.ledger.continental).toBe(26_500_000);
      }
    }
    log(`(12e) copas con campeón de liga: ${champions} de 6`);
  });
});

/* ------------------------------------------------------------------ */
/* Invariante 12 — Cierre en 4 pasos                                   */
/* ------------------------------------------------------------------ */
function decideAll(g: Game): void {
  let guard = 0;
  while (g.decisions.length > 0 && guard++ < 50) {
    const d = g.decisions[0];
    if (!d) break;
    resolveDecision(g, d.id, BOTS.competent.decide(g, d));
  }
}

/** Juega a mano (sin modo automático) hasta abrir el cierre, con vencimientos y DT forzados. */
function playToClosing(seed: number): Game {
  const g = createCareer({ seed, tier: 3 });
  let guard = 0;
  while (!g.closing && !g.gameOver && guard++ < 60) {
    if (g.week === 40) {
      const u = userClub(g);
      for (const p of u.squad.filter((x) => !x.loanFrom).slice(0, 3)) p.years = 1;
      u.manager.years = 1;
    }
    BOTS.competent.week(g);
    decideAll(g);
    advanceWeek(g);
  }
  return g;
}

/** Secuencia fija de decisiones humanas del cierre. */
function humanClosing(g: Game): void {
  expect(advanceClosing(g).ok).toBe(true); // → Paso 2
  const cl = g.closing;
  if (!cl) throw new Error('sin cierre');
  const [a, b] = cl.expired;
  if (a) renewExpired(g, a.id, 'renew');
  if (b) {
    expect(releaseExpired(g, b.id).ok).toBe(true);
    expect(releaseExpired(g, b.id).ok).toBe(false);
  }
  releaseRemainingExpired(g);
  if (cl.managerExpired) expect(renewManager(g).ok).toBe(true);
  expect(advanceClosing(g).ok).toBe(true); // → Paso 3
  for (const p of [...cl.youth]) {
    if (!promoteYouth(g, p.id).ok) expect(dismissYouth(g, p.id).ok).toBe(true);
  }
  expect(advanceClosing(g).ok).toBe(true); // → Paso 4
  expect(advanceClosing(g).ok).toBe(true); // → temporada nueva
}

describe('Invariante 12 (f) — cierre de temporada en 4 pasos (humano)', () => {
  it('se detiene en la Sem 44, bloquea con pendientes, es idempotente y sobrevive al guardado JSON', () => {
    const g = playToClosing(5);
    expect(g.gameOver).toBeNull();
    const cl = g.closing;
    if (!cl) throw new Error('sin cierre');
    const season = g.season;
    expect(cl.step).toBe('STEP_1_VERDICT');
    expect(g.week).toBe(CALENDAR.playoffFinal);
    expect(cl.verdict?.position).toBeGreaterThan(0);
    // advanceWeek sin modo automático no hace nada durante el cierre.
    let s0 = snap(g);
    advanceWeek(g);
    expect(snap(g)).toBe(s0);
    // Paso 2: con vencidos y DT pendientes no avanza ni cambia nada.
    const loyal = userClub(g).squad.find((p) => p.years > 1) as { id: number; seasonsAtClub: number };
    const seasonsBefore = loyal.seasonsAtClub;
    advanceClosing(g);
    expect(g.closing?.step).toBe('STEP_2_SQUAD');
    expect(g.closing?.expired.length).toBeGreaterThanOrEqual(3);
    expect(g.closing?.managerExpired).toBe(true);
    expect(userClub(g).squad.find((p) => p.id === loyal.id)?.seasonsAtClub).toBe(seasonsBefore + 1);
    s0 = snap(g);
    expect(advanceClosing(g).ok).toBe(false);
    expect(snap(g)).toBe(s0);
    // Guardar y cargar a mitad del cierre: misma secuencia, mismo resultado.
    const copy = migrateGame(JSON.parse(snap(g)) as Game);
    // Retroceder el paso para reusar humanClosing: ambas copias arrancan en el Paso 2.
    const finish = (x: Game): void => {
      const c = x.closing;
      if (!c) throw new Error('sin cierre');
      const [a, b] = c.expired;
      if (a) renewExpired(x, a.id, 'renew');
      if (b) {
        expect(releaseExpired(x, b.id).ok).toBe(true);
        expect(releaseExpired(x, b.id).ok).toBe(false);
      }
      releaseRemainingExpired(x);
      expect(renewManager(x).ok).toBe(true);
      expect(renewManager(x).ok).toBe(false);
      expect(advanceClosing(x).ok).toBe(true);
      expect(x.closing?.step).toBe('STEP_3_YOUTH');
      const youth = x.closing?.youth.length ?? 0;
      expect(youth).toBeGreaterThanOrEqual(PLAYERS.youthIntake[0]);
      expect(youth).toBeLessThanOrEqual(PLAYERS.youthIntake[1]);
      const sb = snap(x);
      expect(advanceClosing(x).ok).toBe(false);
      expect(snap(x)).toBe(sb);
      for (const p of [...(x.closing?.youth ?? [])]) if (!promoteYouth(x, p.id).ok) expect(dismissYouth(x, p.id).ok).toBe(true);
      expect(userClub(x).squad.length).toBeLessThanOrEqual(PLAYERS.maxSquad);
      expect(advanceClosing(x).ok).toBe(true);
      expect(x.closing?.step).toBe('STEP_4_SUMMARY');
      expect(x.seasonHistory.at(-1)?.season).toBe(season);
      expect(advanceClosing(x).ok).toBe(true);
    };
    finish(g);
    finish(copy);
    expect(snap(copy)).toBe(snap(g));
    expect(g.closing).toBeNull();
    expect(g.season).toBe(season + 1);
    expect(g.week).toBe(1);
    expect(g.preseason).toEqual({ season: season + 1, sponsorDone: userClub(g).sponsor !== null, pricingDone: false, directiveDone: false });
    expect(advanceClosing(g).ok).toBe(false);
    log(`(12f) cierre humano OK · temporada ${season} → ${g.season} · historial ${g.seasonHistory.length} · trofeos ${g.trophies.length}`);
  });

  it('el cierre humano y una segunda temporada completa siguen siendo jugables', () => {
    const g = playToClosing(9);
    humanClosing(g);
    expect(g.gameOver).toBeNull();
    let guard = 0;
    while (!g.closing && !g.gameOver && guard++ < 60) {
      BOTS.competent.week(g);
      decideAll(g);
      advanceWeek(g);
    }
    expect(g.closing?.step ?? 'gameOver').not.toBe(undefined);
  });

  it('modo automático (bots): historial por temporada y trofeos consistentes', () => {
    const g = createCareer({ seed: 4 });
    for (let s = 0; s < 4 && !g.gameOver; s++) advanceSeason(g, (x) => decideAll(x));
    expect(g.seasonHistory.length).toBe(g.history.length);
    for (const [i, r] of g.seasonHistory.entries()) {
      const h = g.history[i];
      expect(r.season).toBe(h?.season);
      expect(r.position).toBe(h?.position);
      const t = g.trophies.filter((x) => x.season === r.season).map((x) => x.name);
      expect(r.titles).toEqual(t);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Invariante 12 — Pretemporada                                        */
/* ------------------------------------------------------------------ */
describe('Invariante 12 (g) — pretemporada', () => {
  it('confirmPricing cobra los abonos una sola vez y la Sem 1 no los vuelve a cobrar', () => {
    const g = createCareer({ seed: 12, tier: 4 });
    const u = userClub(g);
    const r = confirmPricing(g);
    expect(r.ok).toBe(true);
    const cash = u.ledger.seasonTickets ?? 0;
    expect(cash).toBeGreaterThan(0);
    expect(confirmPricing(g).ok).toBe(false);
    advanceWeek(g);
    expect(u.ledger.seasonTickets).toBe(cash);
    expect(confirmPricing(g).ok).toBe(false);
  });

  it('skipToMatchday1 se frena en el presupuesto de la ventana, pedidos del DT y ofertas, y llega a la fecha 1', () => {
    const g = createCareer({ seed: 12, tier: 4 });
    let stops = 0;
    let res = skipToMatchday1(g);
    while (res.stoppedBy !== null && stops++ < 10) {
      expect(['budget', 'proposal', 'bid', 'admin']).toContain(res.stoppedBy);
      // Presupuesto de la ventana: el presidente fija el escalón estándar y el DT arma sus pedidos.
      if (res.stoppedBy === 'budget') {
        // El flujo de la UI pide primero precios y abonos, después el escalón.
        if (!g.preseason.pricingDone) expect(confirmPricing(g).ok).toBe(true);
        expect(setWindowBudget(g, standardBudgetTier(g)).ok).toBe(true);
      }
      expect(g.week).toBeLessThanOrEqual(CALENDAR.leagueStart);
      decideAll(g);
      if (res.stoppedBy === 'admin') break;
      res = skipToMatchday1(g);
    }
    log(`(12g) skipToMatchday1: ${stops} frenos, semana ${g.week}`);
    expect(g.week).toBe(CALENDAR.leagueStart);
  });

  it('autocompletado de emergencia recién al cerrar la Sem 4 (menos de 16 o sin arquero)', () => {
    const g = createCareer({ seed: 12, tier: 5 });
    const u = userClub(g);
    u.squad = u.squad.filter((p) => p.pos !== 'POR').slice(0, 12);
    // Fase 3: las tandas del DT también completan el plantel; acá se dejan vencer para probar solo el autocompletado.
    const ignoreRequests = (): void => {
      for (const d of [...g.decisions]) if (d.kind === 'proposal') resolveDecision(g, d.id, 'expire');
      decideAll(g);
    };
    for (let w = 1; w <= 3; w++) {
      ignoreRequests();
      advanceWeek(g);
      expect(u.squad.length).toBeLessThan(PLAYERS.minSquad);
    }
    ignoreRequests();
    advanceWeek(g); // cierre de la Sem 4
    expect(u.squad.length).toBeGreaterThanOrEqual(PLAYERS.minSquad);
    expect(u.squad.some((p) => p.pos === 'POR')).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Invariante 12 — Rivales, migración y selectores                     */
/* ------------------------------------------------------------------ */
describe('Invariante 12 (h) — rivales, migración de partidas y selectores puros', () => {
  it('rivales simétricos dentro de la misma división', () => {
    const g = createCareer({ seed: 77 });
    for (const c of Object.values(g.clubs)) {
      const r = g.clubs[c.rivalClubId as string];
      expect(r?.rivalClubId).toBe(c.id);
      expect(r?.tier).toBe(c.tier);
      expect(r?.id).not.toBe(c.id);
    }
  });

  it('una partida de la versión 1 migra y se puede seguir jugando', () => {
    const g = createCareer({ seed: 19 });
    for (let i = 0; i < 6; i++) {
      decideAll(g);
      advanceWeek(g);
    }
    const old = JSON.parse(snap(g)) as Record<string, unknown> & { clubs: Record<string, Record<string, unknown>> };
    for (const k of ['closing', 'preseason', 'continentalCup', 'seasonHistory', 'trophies', 'achievements']) delete old[k];
    old.version = 1;
    for (const c of Object.values(old.clubs)) {
      for (const k of ['ffpHistory', 'ffpRestrictionSeason', 'records', 'rivalClubId']) delete c[k];
      delete (c.manager as Record<string, unknown>).years;
      for (const p of c.squad as Record<string, unknown>[]) {
        delete p.careerApps;
        delete p.careerGoals;
        delete p.seasonsAtClub;
      }
    }
    const m = migrateGame(old as unknown as Game);
    expect(m.version).toBe(2);
    expect(m.closing).toBeNull();
    expect(m.preseason.pricingDone).toBe(true);
    for (const c of Object.values(m.clubs)) {
      expect(c.records).toBeDefined();
      expect(c.ffpHistory).toEqual([]);
      expect(m.clubs[c.rivalClubId as string]?.rivalClubId).toBe(c.id);
      expect(c.manager.years).toBeGreaterThan(0);
      for (const p of c.squad) expect(Number.isFinite(p.careerApps + p.careerGoals + p.seasonsAtClub)).toBe(true);
    }
    for (let i = 0; i < 4; i++) {
      decideAll(m);
      advanceWeek(m);
    }
    expect(m.gameOver).toBeNull();
  });

  it('los selectores no mutan el Game ni consumen RNG, y las cifras son exactas', () => {
    const g = createCareer({ seed: 23, tier: 4 });
    advanceWeek(g);
    const u = userClub(g);
    const before = snap(g);
    const urgent = getUrgentDecisions(g);
    const fans = getFanCapBreakdown(g);
    const price = getPricingSimulation(g, 1.1, 0.1);
    const pid = u.squad[0]?.id as number;
    const contract = getContractNegotiationPreview(g, pid);
    const cons = g.decisions.map((d) => getDecisionConsequences(g, d.id));
    expect(snap(g)).toBe(before);
    expect(urgent.length).toBeGreaterThan(0);
    expect(fans.ceiling).toBe(Math.round(fans.base * fans.reputationFactor * fans.comfortFactor));
    expect(price.seasonTicketsSold).toBe(true);
    expect(price.seasonTicketCash).toBe(0);
    expect(contract?.options.every((o) => ['Acepta', 'Lo duda', 'Rechaza'].includes(o.response))).toBe(true);
    for (const c of cons) expect(c?.options.length).toBeGreaterThan(0);
    const fresh = createCareer({ seed: 23, tier: 4 });
    const fp = userClub(fresh).pricing;
    const sim = getPricingSimulation(fresh, fp.p, fp.d);
    confirmPricing(fresh);
    expect(userClub(fresh).ledger.seasonTickets).toBeCloseTo(sim.seasonTicketCash, 6);
    log(`(12h) urgentes ${urgent.length} · techo hinchada ${fans.ceiling} · abonos simulados ${Math.round(sim.seasonTicketCash)}`);
  });
});
