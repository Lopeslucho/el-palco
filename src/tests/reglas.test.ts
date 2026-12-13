/**
 * Reglas definitivas del cierre de Fase 1:
 * (a) rescisión más barata que esperar el vencimiento, (b) cesiones entrantes (2) y salientes (6, fuera del cupo),
 * (c) convergencia asimétrica de la hinchada y (d) paracaídas de deuda acotado a −50 % de la nueva división.
 */
import { describe, expect, it } from 'vitest';
import {
  AI,
  CALENDAR,
  ECONOMY,
  LOANS,
  PLAYERS,
  TIERS,
  advanceSeason,
  aiProfileOf,
  clubDebtCap,
  contractWeeksLeft,
  convergeFanbase,
  createCareer,
  executeSigning,
  advanceWeek,
  liquidationRange,
  resolveDecision,
  setTransferListed,
  loanOutCount,
  loanOutPlayer,
  loansOut,
  makePlayer,
  releasePlayer,
  severanceCost,
  userClub,
  weeklyWages,
  type Club,
  type Game,
  type Player,
  type Tier,
} from '../engine';

const log = (s: string): void => console.log(s);

describe('(a) Rescisión', () => {
  it('con 6 meses de contrato cuesta menos que el sueldo restante, pero no es gratis', () => {
    const p = { wage: 1_000, years: 1 };
    const week = 27; // quedan 26 semanas: medio año
    const left = contractWeeksLeft(p, week);
    expect(left).toBe(26);
    const cost = severanceCost(p, week);
    log(`(a) 6 meses: rescindir ${cost} vs esperar ${p.wage * left}`);
    expect(cost).toBeLessThan(p.wage * left);
    expect(cost).toBeGreaterThanOrEqual(p.wage * ECONOMY.severanceShare * left);
  });

  it('para todo contrato y semana: nunca más que lo restante, y más barata con 3 semanas o más', () => {
    for (let years = 1; years <= 4; years++) {
      for (let week = 1; week <= CALENDAR.playoffFinal; week++) {
        const p = { wage: 500, years };
        const left = contractWeeksLeft(p, week);
        const cost = severanceCost(p, week);
        expect(cost).toBeLessThanOrEqual(p.wage * left);
        expect(cost).toBeGreaterThan(0);
        if (left >= 3) expect(cost).toBeLessThan(p.wage * left);
      }
    }
    // Sin piso de 1 año: el contrato que vence esta temporada no se cobra como uno de 52 semanas.
    expect(severanceCost({ wage: 1_000, years: 1 }, 40)).toBeLessThan(1_000 * CALENDAR.weeks * ECONOMY.severanceShare * 0.5);
  });

  it('releasePlayer debita exactamente la indemnización calculada', () => {
    const g = createCareer({ seed: 11 });
    const u = userClub(g);
    const p = u.squad[u.squad.length - 1] as Player;
    const before = u.balance;
    const expected = severanceCost(p, g.week);
    expect(releasePlayer(g, p.id).ok).toBe(true);
    expect(before - u.balance).toBeCloseTo(expected, 6);
  });
});

function youth(g: Game, c: Club, n: number): Player[] {
  const out: Player[] = [];
  for (let i = 0; i < n; i++) {
    const p = makePlayer(g, { pos: 'MED', ovr: 36, age: 19, tier: c.tier });
    p.years = 3;
    c.squad.push(p);
    out.push(p);
  }
  return out;
}

describe('(b) Cesiones entrantes y salientes', () => {
  it('máximo 2 cedidos entrantes en simultáneo', () => {
    const g = createCareer({ seed: 12 });
    const u = userClub(g);
    const donors = g.divisions[5].map((id) => g.clubs[id] as Club);
    let ok = 0;
    for (let i = 0; i < 3; i++) {
      const from = donors[i] as Club;
      const player = from.squad.find((p) => !p.loanFrom) as Player;
      const signed = executeSigning(g, u, { kind: 'loan', player, fromClub: from.id, fee: 0, wage: Math.round(player.wage * 0.5), years: 1, signingBonus: 0, round: 0 });
      if (signed) ok++;
    }
    log(`(b) cedidos entrantes aceptados: ${ok} de 3 intentos`);
    expect(ok).toBe(PLAYERS.maxLoansIn);
    expect(u.squad.filter((p) => p.loanFrom).length).toBe(PLAYERS.maxLoansIn);
  });

  it('hasta 6 juveniles cedidos afuera, sin ocupar cupo, con el sueldo repartido, y vuelven al cierre', () => {
    // En N5: un descenso no termina la partida, así la temporada siempre cierra.
    const g = createCareer({ seed: 13, tier: 5 });
    const u = userClub(g);
    const kids = youth(g, u, PLAYERS.maxLoansOut + 1);
    // Plantel exactamente en el tope de 25: se van los suplentes mayores que sobran.
    while (u.squad.length > PLAYERS.maxSquad) {
      const extra = u.squad.find((p) => !kids.includes(p) && p.age > PLAYERS.loanOutMaxAge) as Player;
      u.squad.splice(u.squad.indexOf(extra), 1);
    }
    while (u.squad.length < PLAYERS.maxSquad) youth(g, u, 1);
    expect(u.squad.length).toBe(PLAYERS.maxSquad);
    const wagesBefore = weeklyWages(u);
    const results = kids.map((p) => loanOutPlayer(g, p.id).ok);
    log(`(b) cesiones salientes: ${results.filter(Boolean).length} de ${kids.length}`);
    expect(results.slice(0, PLAYERS.maxLoansOut).every(Boolean)).toBe(true);
    expect(results[PLAYERS.maxLoansOut]).toBe(false);
    expect(loanOutCount(u)).toBe(PLAYERS.maxLoansOut);
    // Fuera del cupo del plantel: liberan 6 lugares.
    expect(u.squad.length).toBe(PLAYERS.maxSquad - PLAYERS.maxLoansOut);
    // El destino cubre entre el 30 % y el 60 % del sueldo de cada juvenil; el resto se sigue pagando.
    const [lo, hi] = LOANS.cover.juvenil;
    for (const p of loansOut(u)) {
      expect(p.loanCover as number).toBeGreaterThanOrEqual(lo);
      expect(p.loanCover as number).toBeLessThanOrEqual(hi);
    }
    const saved = loansOut(u).reduce((s, p) => s + p.wage * (p.loanCover as number), 0);
    expect(wagesBefore - weeklyWages(u)).toBeCloseTo(saved, 6);
    // Al cierre de la temporada vuelven al plantel, un año más grandes.
    const ages = new Map(loansOut(u).map((p) => [p.id, p.age]));
    advanceSeason(g);
    expect(g.gameOver).toBeNull();
    const back = u.squad.filter((p) => ages.has(p.id));
    expect(loanOutCount(u)).toBe(0);
    expect(back.length).toBe(PLAYERS.maxLoansOut);
    for (const p of back) expect(p.age).toBe((ages.get(p.id) as number) + 1);
  });

  it('fuera de las ventanas no se cede', () => {
    const g = createCareer({ seed: 14 });
    const u = userClub(g);
    const [kid] = youth(g, u, 1);
    g.week = 10;
    expect(loanOutPlayer(g, (kid as Player).id).ok).toBe(false);
  });
});

describe('(c) Convergencia asimétrica de la hinchada', () => {
  it('25 % si se queda, 45 % al ascender y 50 % al descender', () => {
    const t = 4 as Tier;
    expect(convergeFanbase(1_000, 2_000, t, t)).toBe(1_250);
    expect(convergeFanbase(2_000, 1_000, t, t)).toBe(1_750);
    expect(convergeFanbase(1_000, 2_000, 3, t)).toBe(1_450);
    expect(convergeFanbase(2_000, 1_000, 5, t)).toBe(1_500);
    expect(ECONOMY.fanConvergence).toBe(0.25);
    expect(ECONOMY.fanConvergencePromoted).toBe(0.45);
    expect(ECONOMY.fanConvergenceRelegated).toBe(0.5);
  });
});

describe('(d) Paracaídas de deuda acotado', () => {
  it('una sola temporada a −50 % del ingreso de la nueva división; después, −35 %', () => {
    // El usuario arranca en N4 para que ningún descenso suyo corte la partida antes del segundo cierre.
    const g = createCareer({ seed: 15, tier: 4 });
    advanceSeason(g);
    expect(g.gameOver).toBeFalsy();
    const dropped = Object.values(g.clubs).filter((c) => c.parachute !== null);
    expect(dropped.length).toBeGreaterThan(0);
    for (const c of dropped) {
      expect(c.tier).toBeGreaterThan(c.parachute as Tier);
      expect(clubDebtCap(c)).toBeCloseTo(TIERS[c.tier].annualRevenue * ECONOMY.parachuteDebtRatio, 6);
    }
    log(`(d) ${dropped.length} descendidos con paracaídas; ej. ${dropped[0]?.name}: tope −${Math.round(clubDebtCap(dropped[0] as Club))}`);
    const ids = new Set(dropped.map((c) => c.id));
    advanceSeason(g);
    expect(g.gameOver).toBeFalsy();
    for (const c of Object.values(g.clubs)) {
      if (!ids.has(c.id) || c.parachute !== null) continue;
      expect(clubDebtCap(c)).toBeCloseTo(TIERS[c.tier].annualRevenue * ECONOMY.debtCapRatio, 6);
    }
    // Ninguno arrastra el paracaídas dos temporadas seguidas sin un nuevo descenso.
    const again = Object.values(g.clubs).filter((c) => ids.has(c.id) && c.parachute !== null);
    for (const c of again) expect(c.stats.relegations).toBeGreaterThanOrEqual(2);
  });

  it('perfiles de riesgo IA: 20 % Agresivos, 60 % Equilibrados y 20 % Austeros por división', () => {
    const g = createCareer({ seed: 16 });
    const ai = Object.values(g.clubs).filter((c) => !c.isUser);
    const count = (k: string): number => ai.filter((c) => aiProfileOf(c) === k).length;
    log(`(perfiles) Agresivos ${count('Agresivo')} · Equilibrados ${count('Equilibrado')} · Austeros ${count('Austero')}`);
    expect(count('Agresivo')).toBe(24);
    expect(count('Austero')).toBe(24);
    expect(count('Equilibrado')).toBe(ai.length - 48);
    expect(AI.profiles.Agresivo.wageShare).toBeGreaterThan(AI.profiles.Equilibrado.wageShare);
    expect(AI.profiles.Austero.wageShare).toBeLessThan(AI.profiles.Equilibrado.wageShare);
  });
});

describe('(e) Liquidación justa tras descender', () => {
  it('un sobredimensionado en venta recibe en la ventana de verano una oferta del 75–85 % de su valor arriba', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const u = userClub(g);
    const star = makePlayer(g, { tier: 4, ovr: TIERS[4].ovrMax + 6, age: 27, pos: 'MED' });
    u.squad.push(star);
    // Sin poner en venta no hay liquidación.
    advanceWeek(g);
    expect(g.decisions.some((d) => d.kind === 'bid' && d.bid.playerId === star.id && d.title.startsWith('Liquidación'))).toBe(false);
    expect(setTransferListed(g, star.id, true).ok).toBe(true);
    advanceWeek(g);
    const bid = g.decisions.find((d) => d.kind === 'bid' && d.bid.playerId === star.id && d.title.startsWith('Liquidación'));
    expect(bid).toBeDefined();
    if (bid?.kind !== 'bid') return;
    const { buyerTier, min, max } = liquidationRange(u, star);
    expect(buyerTier).toBe(3);
    expect(g.clubs[bid.bid.clubId]?.tier).toBe(3);
    log(`(e) liquidación: ${bid.bid.amount} en [${min}, ${max}]`);
    expect(bid.bid.amount).toBeGreaterThanOrEqual(min - 1);
    expect(bid.bid.amount).toBeLessThanOrEqual(max + 1);
    // Sigue vigente la semana siguiente; aceptar vende, cobra y lo saca de la lista.
    const before = u.balance;
    resolveDecision(g, bid.id, 'accept');
    expect(u.squad.includes(star)).toBe(false);
    expect(u.balance - before).toBeCloseTo(bid.bid.amount, 6);
  });

  it('en Crisis la oferta se descuenta igual que el resto de las ofertas', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const u = userClub(g);
    const star = makePlayer(g, { tier: 4, ovr: TIERS[4].ovrMax + 6, age: 27, pos: 'MED' });
    u.squad.push(star);
    const normal = liquidationRange(u, star).max;
    u.approval = 30;
    expect(liquidationRange(u, star).max).toBeLessThan(normal);
  });
});
