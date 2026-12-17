/**
 * Fase 4 de la auditoría del motor: precisión contable, premios, césped, receso y `emergencyKeeper`.
 * Un test de regresión por punto (4.1 a 4.5).
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  DILEMMA_BY_ID,
  ECONOMY,
  PITCH,
  SOUL,
  aftermath,
  bestXI,
  computeAwards,
  confirmPricing,
  createCareer,
  createDilemma,
  dilemmaCandidates,
  emergencyKeeper,
  fireManager,
  ffpSeasonNet,
  forcedReseedCost,
  idolSeasonEnd,
  infraWeekly,
  managerFireCost,
  managerWage,
  managerWageAt,
  marketCandidates,
  recordUserMatch,
  renewManager,
  repriceManagerWage,
  reseedPitch,
  reseedQuote,
  resolveDilemma,
  roundMoney,
  shieldCost,
  signFromMarket,
  stdManagerWage,
  userClub,
  weeklyRecurring,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { pitchUpkeep } from '../engine/seasonActions';

function setup(seed: number, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = [];
  u.balance = 50_000_000;
  return { g, u };
}

describe('4.1 Rubros contables y FFP', () => {
  it('despedir al DT se registra en managerOut, no en multas', () => {
    const { g, u } = setup(41);
    const cost = managerFireCost(u);
    expect(fireManager(g).ok).toBe(true);
    expect(u.ledger.managerOut).toBe(cost);
    expect(u.ledger.fines ?? 0).toBe(0);
  });

  it('resembrar el césped va a infra (cuenta en FFP), no a obras (que el FFP excluye)', () => {
    const { g, u } = setup(42, 2);
    u.stadium.pitch = 0.5;
    const q = reseedQuote(u);
    const netBefore = ffpSeasonNet(u);
    expect(reseedPitch(g).ok).toBe(true);
    expect(u.ledger.infra).toBe(q.cost);
    expect(u.ledger.works ?? 0).toBe(0);
    expect(ffpSeasonNet(u)).toBeCloseTo(netBefore - q.cost, 2);
  });

  it('la resiembra obligatoria de la liga va a multas y también cuenta en FFP', () => {
    const { g, u } = setup(43, 2);
    u.stadium.pitch = PITCH.min;
    const netBefore = ffpSeasonNet(u);
    pitchUpkeep(g, u);
    const cost = forcedReseedCost(u);
    expect(u.ledger.fines).toBe(cost);
    expect(u.ledger.works ?? 0).toBe(0);
    expect(ffpSeasonNet(u)).toBeCloseTo(netBefore - cost, 2);
  });

  it('el blindaje del DT se calcula sobre su sueldo real (managerWage x semanas)', () => {
    const { u } = setup(44, 2);
    u.manager.seasonsAtClub = 0;
    u.manager.exIdol = false;
    u.manager.wageFactor = 1;
    delete u.manager.contractWage;
    const P = SOUL.poaching;
    expect(shieldCost(u)).toBe(roundMoney(managerWage(u) * CALENDAR.weeks * P.shieldRaise));
    const base = shieldCost(u);
    u.manager.wageFactor = 2;
    expect(shieldCost(u) / base).toBeCloseTo(2, 2);
  });
});

describe('4.2 Premios e ídolos: solo cuenta la liga', () => {
  const squadOf = (u: Club): Player[] => u.squad.filter((p) => !p.loanFrom);

  it('aftermath en copa no suma leagueApps ni leagueGoals; en liga sí', () => {
    const { g, u } = setup(51);
    const xi = bestXI(u);
    const players = xi.map((x) => x.player as Player);
    const apps0 = players.map((p) => p.leagueApps ?? 0);
    aftermath(g, u, xi, 3, 0, 'Copa');
    players.forEach((p, i) => expect(p.leagueApps ?? 0).toBe(apps0[i]));
    expect(players.reduce((s, p) => s + (p.leagueGoals ?? 0), 0)).toBe(0);
    expect(players.reduce((s, p) => s + p.goals, 0)).toBeGreaterThanOrEqual(3);
    aftermath(g, u, xi, 2, 0, 'Liga');
    players.forEach((p, i) => expect(p.leagueApps).toBe(apps0[i] + 1));
    expect(players.reduce((s, p) => s + (p.leagueGoals ?? 0), 0)).toBe(2);
  });

  it('el Goleador de la División ignora los goles de copa', () => {
    const { g, u } = setup(52);
    const [a, b] = squadOf(u).filter((p) => p.pos !== 'POR') as [Player, Player];
    for (const c of Object.values(g.clubs)) for (const p of c.squad) { p.goals = 0; p.leagueGoals = 0; }
    a.goals = 30; // casi todos en copa
    a.leagueGoals = 1;
    b.goals = 6;
    b.leagueGoals = 6;
    const aw = computeAwards(g, u.tier);
    expect(aw.topScorer?.playerId).toBe(b.id);
    expect(aw.topScorer?.goals).toBe(6);
  });

  it('una partida vieja (sin leagueGoals) cae a los goles totales', () => {
    const { g, u } = setup(53);
    const [a, b] = squadOf(u).filter((p) => p.pos !== 'POR') as [Player, Player];
    for (const c of Object.values(g.clubs)) for (const p of c.squad) { p.goals = 0; delete p.leagueGoals; delete p.leagueApps; }
    a.goals = 9;
    b.goals = 4;
    expect(computeAwards(g, u.tier).topScorer?.playerId).toBe(a.id);
  });

  it('la titularidad del ídolo cuenta partidos de liga, no los de copa', () => {
    const { g, u } = setup(54);
    const [a, b] = squadOf(u) as [Player, Player];
    a.starterSeasons = 0;
    b.starterSeasons = 0;
    a.apps = CALENDAR.matchdays + 10;
    a.leagueApps = 2; // jugó casi todo en copa
    b.apps = CALENDAR.matchdays;
    b.leagueApps = CALENDAR.matchdays;
    idolSeasonEnd(g, u, undefined);
    expect(a.starterSeasons).toBe(0);
    expect(b.starterSeasons).toBe(1);
  });
});

describe('4.3 emergencyKeeper (id -1) y tope del consumo', () => {
  it('el juvenil de emergencia nunca es protagonista de un dilema', () => {
    for (const seed of [61, 62, 63, 64]) {
      const { g, u } = setup(seed);
      for (const p of u.squad) if (p.pos === 'POR') p.injury = 10;
      expect(bestXI(u).some((x) => x.player?.id === -1)).toBe(true);
      const cands = dilemmaCandidates(g, true);
      expect(cands.length).toBeGreaterThan(0);
      for (const c of cands) if (c.player) expect(c.player.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('recordUserMatch no deja al juvenil de emergencia en los récords ni le suma carrera', () => {
    const { g, u } = setup(65);
    const keeper = emergencyKeeper(u);
    recordUserMatch(g, {
      club: u,
      xi: [keeper],
      side: 'home',
      opponent: 'X',
      gf: 1,
      ga: 0,
      attendance: null,
      events: [{ minute: 10, type: 'goal', side: 'home', playerId: -1, playerName: keeper.name }],
    });
    expect(keeper.careerApps).toBe(0);
    expect(keeper.careerGoals).toBe(0);
    expect(u.records.allTimeTopApps).toBeNull();
    expect(u.records.allTimeTopScorer).toBeNull();
  });

  it('consumptionBoost tiene tope (palcos repetidos no lo hacen crecer sin límite)', () => {
    const { g, u } = setup(66);
    const def = DILEMMA_BY_ID['palcos-corporativos'];
    if (!def) throw new Error('falta el dilema de palcos');
    for (let i = 0; i < 12; i++) {
      u.balance = 50_000_000;
      const d = createDilemma(g, def, null) as Extract<Decision, { kind: 'dilemma' }>;
      resolveDilemma(g, d, 'A');
    }
    expect(u.consumptionBoost).toBeCloseTo(ECONOMY.consumptionBoostMax, 9);
  });
});

describe('4.4 Interés del receso semana a semana', () => {
  const recessClub = (): Club => {
    const { u } = setup(71, 2);
    u.sponsor = null;
    u.naming = null;
    u.loans = [];
    u.balance = -2_000_000;
    u.ledger = {};
    return u;
  };

  it('weeklyRecurring con 8 semanas cobra menos que 8 semanas de interés sobre el saldo final, e iguala a 8 pasos de 1', () => {
    const wk = CALENDAR.playoffFinal + 1;
    const a = recessClub();
    const b = structuredClone(a);
    weeklyRecurring(a, wk, CALENDAR.recessWeeks);
    for (let i = 0; i < CALENDAR.recessWeeks; i++) weeklyRecurring(b, wk, 1);
    expect(a.balance).toBeCloseTo(b.balance, 4);
    expect(a.ledger.interest ?? 0).toBeCloseTo(b.ledger.interest ?? 0, 4);
    // Fórmula vieja: todo el interés sobre el saldo final (que ya incluye los gastos de las 8 semanas).
    const finalBeforeInterest = a.balance + (a.ledger.interest ?? 0);
    const old = -finalBeforeInterest * (Math.pow(1 + ECONOMY.weeklyInterest, CALENDAR.recessWeeks) - 1);
    expect(a.ledger.interest ?? 0).toBeGreaterThan(0);
    expect(a.ledger.interest ?? 0).toBeLessThan(old);
  });

  it('una sola semana no cambia', () => {
    const a = recessClub();
    const b = structuredClone(a);
    weeklyRecurring(a, 30, 1);
    weeklyRecurring(b, 30);
    expect(a.balance).toBe(b.balance);
  });
});

describe('4.5 Sueldo del DT fijo al firmar y compensación al club de origen', () => {
  it('el sueldo no cambia al subir o bajar de división; infra refleja la diferencia', () => {
    const { u } = setup(81, 3);
    u.manager.wageFactor = 1.4;
    repriceManagerWage(u);
    const w = managerWage(u);
    expect(w).toBeCloseTo(stdManagerWage(3) * 1.4, 6);
    const infraBefore = infraWeekly(u);
    u.tier = 2;
    expect(managerWage(u)).toBe(w);
    // El estándar de N2 es más caro: el DT con contrato viejo cuesta menos que el estándar nuevo.
    expect(managerWage(u)).toBeLessThan(stdManagerWage(2));
    expect(infraWeekly(u)).not.toBe(infraBefore);
  });

  it('al renovar (cierre) se reprecia con la división de la temporada que viene', () => {
    const { g, u } = setup(82, 3);
    u.manager.wageFactor = 1.2;
    repriceManagerWage(u);
    const old = managerWage(u);
    g.closing = {
      step: 'STEP_2_SQUAD', season: g.season,
      movements: { [u.id]: { next: 2, promoted: true, relegated: false, position: 1 } },
      verdict: null, expired: [], managerExpired: true, youth: [], awards: null, retiredIdols: [],
    } as unknown as Game['closing'];
    expect(renewManager(g).ok).toBe(true);
    expect(managerWage(u)).toBeCloseTo(stdManagerWage(2) * 1.2, 6);
    expect(managerWage(u)).toBeGreaterThan(old);
  });

  it('fichar un DT del mercado acredita la compensación al club de origen y fija su sueldo', () => {
    let done = false;
    for (const seed of [83, 84, 85, 86, 87, 88]) {
      const { g, u } = setup(seed, 3);
      const cand = marketCandidates(g).find((c) => c.fee > 0 && c.clubId);
      if (!cand || !cand.clubId) continue;
      const holder = g.clubs[cand.clubId] as Club;
      const holderBal = holder.balance;
      const userBal = u.balance;
      const res = signFromMarket(g, cand.id);
      expect(res.ok).toBe(true);
      expect(userBal - u.balance).toBeCloseTo(cand.fee, 4);
      expect(holder.balance - holderBal).toBeCloseTo(cand.fee, 4);
      expect(holder.ledger.managerIn).toBeCloseTo(cand.fee, 4);
      expect(managerWage(u)).toBeCloseTo(managerWageAt(3, cand.manager), 6);
      u.tier = 1;
      expect(managerWage(u)).toBeCloseTo(managerWageAt(3, cand.manager), 6);
      done = true;
      break;
    }
    expect(done).toBe(true);
  });
});
