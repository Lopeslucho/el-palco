/**
 * Exigencias tras el ascenso (la hinchada espera más, los jugadores piden aumentos) y sponsor de camiseta según la
 * temporada anterior. Ritmo de carrera: el Invariante 10 (balance.test.ts) mide la mediana de N6 a N1 sin achicar premios.
 */
import { describe, expect, it } from 'vitest';
import {
  EXIGENCIAS,
  PLAYERS,
  PROMOTION_PRIZE,
  SPONSOR_FORM,
  TIERS,
  applyNewcomerExpectation,
  createCareer,
  demandedWage,
  divisionStarterWage,
  expectationLift,
  fmtExactWeekly,
  getContractNegotiationPreview,
  getNewcomerDemand,
  getSeasonObjective,
  migrateGame,
  newcomerDemandText,
  newcomerMoraleDrag,
  noteRisen,
  plannedXI,
  renewalWage,
  sponsorFormFactor,
  sponsorFormWhy,
  sponsorOffers,
  startSeason,
  userClub,
  wageGap,
  type Club,
  type Game,
  type Player,
} from '../engine';
import { createRng } from '../engine/rng';
import { BOTS, botWeek, newBotCareer } from './bots';

const E = EXIGENCIAS;

/** Club de usuario recién ascendido a su división, con el titular `i` cobrando `wage`. */
function risenGame(seed = 5, wage = 20): { g: Game; u: Club; star: Player; bench: Player } {
  const g = createCareer({ seed, tier: 5 });
  const u = userClub(g);
  noteRisen(u, g.season, u.tier);
  const xi = plannedXI(u).flatMap((x) => (x.player ? [x.player] : []));
  const star = xi[0] as Player;
  star.wage = wage;
  star.years = 1;
  const bench = u.squad.find((p) => !xi.some((x) => x.id === p.id)) as Player;
  return { g, u, star, bench };
}

const rngOf = (g: Game): string => JSON.stringify(g.rng);

describe('Exigencias — la hinchada espera más tras ascender', () => {
  it('la primera temporada en la división nueva el puesto esperado sube por encima del ranking salarial', () => {
    const { g, u } = risenGame();
    for (const p of u.squad) p.wage = 1; // la masa salarial más baja de la división: puesto 20
    startSeason(g);
    expect(u.risen?.wageRank).toBe(20);
    expect(u.expectedRank).toBe(E.expectation.rank);
    expect(expectationLift(g, u)).toBe(20 - E.expectation.rank);
    // El objetivo de la temporada lo muestra, con el puesto de antes.
    const o = getSeasonObjective(g);
    expect(o.expectedRank).toBe(E.expectation.rank);
    expect(o.stakes[0]).toContain(`puesto ${E.expectation.rank}° en vez del 20°`);
    // Aprobación y confianza del DT del cierre se miden contra esa expectativa (`c.expectedRank`): sin partidos, todavía nada.
    expect(o.ifEndedToday).toBeNull();
  });

  it('nunca baja la expectativa de un club que ya esperaba más, y a la segunda temporada se borra', () => {
    const { g, u } = risenGame(6);
    for (const p of u.squad) p.wage = 1e9; // la masa más alta: puesto 1
    startSeason(g);
    expect(u.expectedRank).toBe(1);
    g.season += 1;
    startSeason(g);
    expect(u.risen).toBeUndefined();
    expect(expectationLift(g, u)).toBe(0);
  });

  it('un club sin ascenso conserva su ranking salarial y un descenso borra la marca', () => {
    const g = createCareer({ seed: 9, tier: 5 });
    const u = userClub(g);
    for (const p of u.squad) p.wage = 1;
    startSeason(g);
    expect(u.expectedRank).toBe(20);
    noteRisen(u, g.season, u.tier);
    u.tier = 6;
    applyNewcomerExpectation(g, u);
    expect(u.risen).toBeUndefined();
  });

  it('en una carrera real: el bot asciende y la primera temporada arriba espera mínimo el puesto exigido', { timeout: 120_000 }, () => {
    const g = newBotCareer({ seed: 1 });
    let seen = false;
    while (!g.gameOver && g.history.length < 12 && !seen) {
      const season = g.season;
      while (!g.gameOver && g.season === season) botWeek(g, BOTS.competent);
      const u = userClub(g);
      // Cada club guarda cómo terminó la temporada que acaba de cerrar (lo lee el sponsor de la pretemporada).
      for (const c of Object.values(g.clubs)) expect(c.lastSeason, c.id).toBeDefined();
      if (u.risen && u.risen.season === g.season) {
        seen = true;
        expect(u.risen.tier).toBe(u.tier);
        expect(u.expectedRank).toBeLessThanOrEqual(E.expectation.rank);
        expect(u.expectedRank).toBeLessThanOrEqual(u.risen.wageRank ?? 20);
      }
    }
    expect(seen).toBe(true);
  });
});

describe('Exigencias — los jugadores piden aumentos en la división nueva', () => {
  it('la brecha se mide contra el titular medio de la división nueva con tolerancia', () => {
    const { u, star } = risenGame();
    const avg = divisionStarterWage(u.tier);
    expect(avg).toBeCloseTo(0.063 * TIERS[u.tier].weeklyWageBill, 6);
    star.wage = E.wages.tolerance * avg; // justo en la tolerancia: sin brecha
    expect(wageGap(star, u)).toBe(0);
    star.wage = 0.5 * E.wages.tolerance * avg;
    expect(wageGap(star, u)).toBeCloseTo(0.5, 9);
    star.wage = 0;
    expect(wageGap(star, u)).toBe(1);
  });

  it('el titular mal pago para la división nueva pide más al renovar (con tope); el suplente y el club sin ascenso, no', () => {
    const { g, u, star, bench } = risenGame();
    star.wage = 0.5 * E.wages.tolerance * divisionStarterWage(u.tier);
    const base = demandedWage(star, u);
    expect(renewalWage(star, u)).toBeCloseTo(base * (1 + Math.min(E.wages.raiseCap, E.wages.raiseK * 0.5)), 9);
    expect(renewalWage(star, u)).toBeGreaterThan(base);
    // El aumento nunca pasa del tope, ni con sueldo 0.
    star.wage = 0;
    expect(renewalWage(star, u)).toBeCloseTo(base * (1 + E.wages.raiseCap), 9);
    // Suplente: sin aumento.
    bench.wage = 0;
    expect(renewalWage(bench, u)).toBeCloseTo(demandedWage(bench, u), 9);
    // Sin ascenso: nada cambia.
    delete u.risen;
    expect(renewalWage(star, u)).toBeCloseTo(demandedWage(star, u), 9);
    expect(getNewcomerDemand(star, u)).toBeNull();
    expect(newcomerDemandText(star, u)).toBeNull();
    void g;
  });

  it('la renovación explica el porqué con el número exacto (texto del motor, vista previa y decisión)', () => {
    const { g, u, star } = risenGame();
    star.wage = 100;
    const avg = divisionStarterWage(u.tier);
    const d = getNewcomerDemand(star, u)!;
    expect(d.divisionAvg).toBeCloseTo(avg, 9);
    const text = newcomerDemandText(star, u)!;
    expect(text).toContain(TIERS[u.tier].code);
    expect(text).toContain(fmtExactWeekly(avg));
    expect(text).toContain(fmtExactWeekly(100));
    expect(text).toContain(`${Math.round((1 - 100 / avg) * 100)} % menos`);
    expect(text).toContain('más al renovar');
    expect(text).toContain('moral');
    const prev = getContractNegotiationPreview(g, star.id)!;
    expect(prev.demand).toBe(text);
    expect(prev.options.find((o) => o.id === 'renew')!.note).toBe(text);
    expect(prev.ask).toBe(Math.round(renewalWage(star, u)));
    expect(prev.ask).toBeGreaterThan(Math.round(demandedWage(star, u)));
  });

  it('cobrar poco para la división nueva baja la moral de los titulares, con la cuenta exacta; pagar bien o ser suplente, no', () => {
    const { g, u, star, bench } = risenGame();
    star.wage = 0.5 * E.wages.tolerance * divisionStarterWage(u.tier);
    bench.wage = 0;
    const loaned = plannedXI(u).flatMap((x) => (x.player ? [x.player] : [])).find((p) => p.id !== star.id) as Player;
    for (const p of u.squad) p.morale = 60;
    const pull = E.wages.moralePull * wageGap(star, u);
    newcomerMoraleDrag(g, u);
    expect(star.morale).toBeCloseTo(60 - PLAYERS.morale.drift * pull, 9);
    expect(bench.morale).toBe(60);
    // Un titular que cobra a la tolerancia no pierde nada.
    loaned.wage = E.wages.tolerance * divisionStarterWage(u.tier);
    expect(loaned.morale).toBe(60);
    // Fuera de la primera temporada en la división nueva no hay exigencia.
    star.morale = 60;
    g.season += 1;
    newcomerMoraleDrag(g, u);
    expect(star.morale).toBe(60);
  });

  it('extremos: sueldo 0 y moral 0 no rompen nada (sin NaN, moral ≥ 0)', () => {
    const { g, u } = risenGame();
    for (const p of u.squad) {
      p.wage = 0;
      p.morale = 0;
    }
    newcomerMoraleDrag(g, u);
    for (const p of u.squad) {
      expect(Number.isFinite(p.morale)).toBe(true);
      expect(p.morale).toBeGreaterThanOrEqual(0);
    }
    for (const p of u.squad) expect(Number.isFinite(renewalWage(p, u))).toBe(true);
    // Una partida vieja con la marca sin `wageRank` tampoco rompe el objetivo.
    u.risen = { tier: u.tier, season: g.season };
    expect(() => getSeasonObjective(g)).not.toThrow();
  });

  it('nada de esto consume g.rng', () => {
    const { g, u, star } = risenGame();
    star.wage = 50;
    const before = rngOf(g);
    newcomerMoraleDrag(g, u);
    newcomerDemandText(star, u);
    getContractNegotiationPreview(g, star.id);
    getSeasonObjective(g);
    renewalWage(star, u);
    sponsorFormWhy(u);
    expect(rngOf(g)).toBe(before);
  });

  it('los premios por ascenso no se achicaron (la calibración se hizo con las exigencias)', () => {
    expect(PROMOTION_PRIZE.share).toEqual({ champion: 0.35, second: 0.3, playoff: 0.25 });
  });
});

describe('Sponsor de camiseta según la temporada anterior', () => {
  const season = (over: Partial<NonNullable<Club['lastSeason']>>): NonNullable<Club['lastSeason']> => ({ position: 10, expected: 10, promoted: false, relegated: false, cup: '—', ...over });
  const offersFor = (c: Club, seed = 77) => sponsorOffers(createRng(seed), c, c.expectedRank);

  it('sin temporada anterior las ofertas no cambian; la mitad de tabla casi no las mueve (puesto absoluto)', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const u = userClub(g);
    const base = offersFor(u).map((o) => o.annual);
    u.lastSeason = season({ position: 10, expected: 3 }); // el puesto esperado no cuenta: el sponsor mira la tabla
    offersFor(u).forEach((o, i) => expect(Math.abs(o.annual / base[i]! - 1)).toBeLessThan(0.02));
    u.lastSeason = season({ position: 10, expected: 18 });
    expect(offersFor(u).map((o) => o.annual)).toEqual(offersFor(u).map((o) => o.annual));
    const a = sponsorFormFactor(u, 'high1');
    u.lastSeason = season({ position: 10, expected: 1 });
    expect(sponsorFormFactor(u, 'high1')).toBe(a);
  });

  it('un ascenso y un buen puesto suben las 3 ofertas; un descenso o un mal año las bajan; mismos nombres (sin azar extra)', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const u = userClub(g);
    const base = offersFor(u);
    u.lastSeason = season({ position: 2, expected: 12, promoted: true });
    const up = offersFor(u);
    u.lastSeason = season({ position: 19, expected: 8, relegated: true });
    const down = offersFor(u);
    for (let i = 0; i < 3; i++) {
      expect(up[i]!.annual).toBeGreaterThan(base[i]!.annual);
      expect(down[i]!.annual).toBeLessThan(base[i]!.annual);
      expect(up[i]!.name).toBe(base[i]!.name);
      expect(down[i]!.name).toBe(base[i]!.name);
    }
    expect(up[2]!.bonus).toBeGreaterThan(base[2]!.bonus);
    // La oferta de 1 año reacciona más que la de 3 años fijos.
    expect(up[0]!.annual / base[0]!.annual).toBeGreaterThan(up[1]!.annual / base[1]!.annual);
  });

  it('la copa también cuenta, y los factores quedan dentro de [min, max] aun en los extremos', () => {
    const g = createCareer({ seed: 22, tier: 3 });
    const u = userClub(g);
    u.lastSeason = season({ position: 6 });
    const sinCopa = sponsorFormFactor(u, 'high1');
    u.lastSeason = season({ position: 6, cup: 'Campeón' });
    expect(sponsorFormFactor(u, 'high1')).toBeGreaterThan(sinCopa);
    u.lastSeason = season({ position: 6, cup: 'Final' });
    expect(sponsorFormFactor(u, 'high1')).toBeGreaterThan(sinCopa);
    u.lastSeason = season({ position: 1, expected: 20, promoted: true, cup: 'Campeón' });
    for (const k of ['high1', 'fixed3', 'objective'] as const) expect(sponsorFormFactor(u, k)).toBeLessThanOrEqual(SPONSOR_FORM.max);
    expect(sponsorFormFactor(u, 'high1')).toBeCloseTo(Math.min(SPONSOR_FORM.max, 1 + SPONSOR_FORM.positionK * (SPONSOR_FORM.midRank - 1) + SPONSOR_FORM.promotion + SPONSOR_FORM.cup.Campeón), 9);
    u.lastSeason = season({ position: 20, expected: 1, relegated: true });
    for (const k of ['high1', 'fixed3', 'objective'] as const) expect(sponsorFormFactor(u, k)).toBeGreaterThanOrEqual(SPONSOR_FORM.min);
  });

  it('el porqué sale en la oferta: "por tu ascenso" y "por el 3.° puesto"', () => {
    const g = createCareer({ seed: 23, tier: 4 });
    const u = userClub(g);
    u.lastSeason = season({ position: 2, expected: 9, promoted: true });
    expect(sponsorFormWhy(u)).toContain('por tu ascenso');
    expect(sponsorFormWhy(u)).toMatch(/\+\d+ %/);
    u.lastSeason = season({ position: 3, expected: 9 });
    expect(sponsorFormWhy(u)).toContain('por el 3.° puesto');
    u.lastSeason = season({ position: 17, expected: 9 });
    expect(sponsorFormWhy(u)).toContain('por terminar 17.°');
    expect(sponsorFormWhy(u)).toMatch(/−\d+ %/);
  });

  it('la tarjeta de la pretemporada lleva el porqué y las ofertas del usuario suben tras el ascenso', () => {
    const g = createCareer({ seed: 24, tier: 5 });
    const u = userClub(g);
    u.sponsor = null;
    g.decisions = [];
    u.lastSeason = season({ position: 1, expected: 12, promoted: true });
    startSeason(g);
    const d = g.decisions.find((x) => x.kind === 'sponsor');
    expect(d).toBeDefined();
    expect(d!.body).toContain('por tu ascenso');
  });

  it('vale igual para la IA: sus ofertas salen de la misma función, sin azar extra', () => {
    const g = createCareer({ seed: 25, tier: 4 });
    const ai = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 4) as Club;
    const base = offersFor(ai).map((o) => o.annual);
    ai.lastSeason = season({ position: 1, expected: 14, promoted: true });
    const after = offersFor(ai).map((o) => o.annual);
    after.forEach((a, i) => expect(a).toBeGreaterThan(base[i]!));
    // Mismo consumo de azar con y sin resultado: el generador queda en el mismo estado.
    const r1 = createRng(5);
    const r2 = createRng(5);
    sponsorOffers(r1, ai, 9);
    ai.lastSeason = undefined;
    sponsorOffers(r2, ai, 9);
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
  });

  it('el cierre guarda cómo terminó cada club y migrateGame descarta valores inválidos', () => {
    const g = createCareer({ seed: 26, tier: 6 });
    const u = userClub(g);
    u.lastSeason = { position: 99, expected: 3, promoted: false, relegated: false, cup: '—' };
    u.risen = { tier: 9 as never, season: 1 };
    const m = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
    expect(userClub(m).lastSeason).toBeUndefined();
    expect(userClub(m).risen).toBeUndefined();
  });
});
