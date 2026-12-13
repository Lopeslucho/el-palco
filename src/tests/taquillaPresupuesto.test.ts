/** Fase B: taquilla sin doble cobro, precio congelado, 3 escenarios de ocupación y presupuesto de ventana en 4 escalones. */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  TIERS,
  WINDOW_BUDGET,
  advanceSeason,
  advanceWeek,
  confirmPricing,
  createCareer,
  fanCeiling,
  getOccupancyScenarios,
  getWindowBudgetOptions,
  leagueAttendance,
  matchIncome,
  migrateGame,
  pricePerception,
  resolveDecision,
  setPricing,
  setWindowBudget,
  standardBudgetTier,
  ticketPrice,
  userClub,
  windowBudgetPending,
  type BudgetTier,
  type Game,
  type Tier,
} from '../engine';

const log = (s: string): void => console.log(s);
const proposals = (g: Game) => g.decisions.flatMap((d) => (d.kind === 'proposal' ? [d] : []));

describe('Taquilla: abonados sin doble cobro', () => {
  it('la entrada suelta solo la pagan los no abonados; el abono se cobra una vez', () => {
    for (const tier of [6, 4, 1] as Tier[]) {
      const g = createCareer({ seed: 2, tier });
      const u = userClub(g);
      expect(setPricing(g, 1, 0.1).ok).toBe(true);
      const before = u.balance;
      expect(confirmPricing(g).ok).toBe(true);
      const stCash = u.balance - before;
      expect(stCash).toBeCloseTo(u.seasonTickets * ticketPrice(u) * (1 - u.pricing.d) * CALENDAR.homeGames, 0);
      const att = leagueAttendance(u);
      const inc = matchIncome(u, att);
      // La entrada suelta se cobra solo a los que no tienen abono.
      expect(att.walkups).toBe(att.attendance - att.holdersPresent);
      expect(inc.gate).toBeCloseTo(att.walkups * ticketPrice(u), 6);
      log(`(taquilla) N${tier}: ${att.attendance} asisten, ${att.holdersPresent} abonados, entradas ${Math.round(inc.gate)}, consumo ${Math.round(inc.hospitality)}`);
    }
  });
});

describe('Precio congelado toda la temporada', () => {
  it('tras vender los abonos no cambian entrada ni descuento hasta la próxima pretemporada', () => {
    const g = createCareer({ seed: 5, tier: 5 });
    const u = userClub(g);
    expect(setPricing(g, 1.2, 0.15).ok).toBe(true);
    expect(confirmPricing(g).ok).toBe(true);
    const locked = { ...u.pricing };
    expect(setPricing(g, 0.8).ok).toBe(false);
    expect(setPricing(g, 0.8, 0.05).ok).toBe(false);
    for (let i = 0; i < 20; i++) advanceWeek(g, { auto: true });
    expect(setPricing(g, 1.4).ok).toBe(false);
    expect(u.pricing).toEqual(locked);
    advanceSeason(g);
    expect(g.week).toBe(1);
    expect(setPricing(g, 0.9, 0.05).ok).toBe(true);
  });
});

describe('Tres escenarios de ocupación', () => {
  it('Mala ≤ Mitad ≤ Arriba, nunca más del 100 % y «Llena» cuando la demanda supera la capacidad', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      for (const seed of [1, 2, 3]) {
        const g = createCareer({ seed, tier });
        for (const p of [0.7, 0.85, 1, 1.2, 1.5]) {
          for (const d of [0, 0.25]) {
            const [mala, media, arriba] = getOccupancyScenarios(g, p, d);
            if (!mala || !media || !arriba) throw new Error('faltan escenarios');
            expect(mala.occupancy).toBeLessThanOrEqual(media.occupancy + 1e-9);
            expect(media.occupancy).toBeLessThanOrEqual(arriba.occupancy + 1e-9);
            for (const s of [mala, media, arriba]) {
              expect(s.occupancy).toBeGreaterThanOrEqual(0);
              expect(s.occupancy).toBeLessThanOrEqual(1);
              if (s.full) expect(s.occupancy).toBe(1);
            }
          }
        }
      }
    }
  });

  it('barata con buena campaña llena el estadio y no lo pasa; cara con mala campaña vacía tribunas', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    const u = userClub(g);
    // Estadio chico para la hinchada: con precio barato y peleando arriba se llena.
    u.stadium.capacity = Math.round(u.fanbase * 0.8);
    const cheap = getOccupancyScenarios(g, 0.7, 0.1);
    expect(cheap[2]?.full).toBe(true);
    expect(cheap[2]?.occupancy).toBe(1);
    expect(cheap[2]?.attendance).toBeLessThanOrEqual(u.stadium.capacity);
    // Cara y en mala campaña: menos gente que a precio justo en mitad de tabla.
    u.stadium.capacity = Math.round(u.fanbase * 2);
    const pricey = getOccupancyScenarios(g, 1.5, 0);
    const fair = getOccupancyScenarios(g, 1, 0.1);
    expect(pricey[0]?.attendance ?? 0).toBeLessThan(fair[1]?.attendance ?? 0);
    expect(pricePerception(0.7)).toBe('Muy barata');
    expect(pricePerception(1)).toBe('Justa');
    expect(pricePerception(1.2)).toBe('Cara');
    expect(pricePerception(1.5)).toBe('Abusiva');
    // Una mala campaña baja la reputación, y con ella el techo al que converge la hinchada.
    expect(fanCeiling(4, 0.2, u.stadium.comfort)).toBeLessThan(fanCeiling(4, 0.7, u.stadium.comfort));
  });
});

describe('Presupuesto de ventana del DT en 4 escalones', () => {
  it('montos proporcionales a la división (N6–N5 £0) y escalón deshabilitado si la caja no alcanza', () => {
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 1, tier });
      const opts = getWindowBudgetOptions(g);
      expect(opts.map((o) => o.tier)).toEqual(['Austeridad', 'Bajo', 'Medio', 'Alto']);
      for (const o of opts) {
        const want = TIERS[tier].paidTransfers ? Math.round(TIERS[tier].annualRevenue * WINDOW_BUDGET.share[o.tier]) : 0;
        expect(Math.abs(o.amount - want)).toBeLessThanOrEqual(1000);
        if (o.amount > Math.max(0, userClub(g).balance)) expect(o.reason).toBe('No alcanza la caja');
      }
      expect(opts.filter((o) => o.standard)).toHaveLength(1);
      log(`(escalones) N${tier}: ${opts.map((o) => `${o.tier} £${o.amount}${o.available ? '' : ' ✗'}`).join(' · ')}`);
    }
    // Sin caja solo queda Austeridad, y elegir un escalón bloqueado no hace nada.
    const g = createCareer({ seed: 2, tier: 3 });
    userClub(g).balance = TIERS[3].annualRevenue * 0.02;
    const opts = getWindowBudgetOptions(g);
    expect(opts.find((o) => o.tier === 'Medio')?.available).toBe(false);
    expect(opts.find((o) => o.tier === 'Alto')?.available).toBe(false);
    expect(standardBudgetTier(g)).toBe('Austeridad');
    expect(setWindowBudget(g, 'Alto').ok).toBe(false);
    expect(userClub(g).windowBudget).toBeUndefined();
  });

  it('cantidad de pedidos 0–1 / 1–2 / 2–3 / 3–4 (tope 4) y gasto dentro del techo', () => {
    const tiers: BudgetTier[] = ['Austeridad', 'Bajo', 'Medio', 'Alto'];
    for (const div of [6, 4, 2] as Tier[]) {
      for (const b of tiers) {
        const counts: number[] = [];
        for (let seed = 1; seed <= 12; seed++) {
          const g = createCareer({ seed, tier: div });
          const u = userClub(g);
          // Caja de sobra para que ningún escalón quede bloqueado por plata.
          u.balance = TIERS[div].annualRevenue;
          const r = setWindowBudget(g, b);
          expect(r.ok, r.message).toBe(true);
          const props = proposals(g);
          expect(props.length).toBeLessThanOrEqual(WINDOW_BUDGET.proposals[b][1]);
          expect(props.length).toBeLessThanOrEqual(4);
          const spend = props.reduce((s, d) => s + d.proposal.fee + d.proposal.signingBonus, 0);
          expect(spend).toBeLessThanOrEqual((u.windowBudget?.total ?? 0) + 1);
          if (b === 'Austeridad') expect(spend).toBe(0);
          counts.push(props.length);
        }
        const avg = counts.reduce((s, n) => s + n, 0) / counts.length;
        const [lo, hi] = WINDOW_BUDGET.proposals[b];
        log(`(pedidos) N${div} ${b}: ${counts.join(',')}`);
        // En promedio la cantidad cae en el rango del escalón (Austeridad: solo si hay necesidad).
        if (b !== 'Austeridad') expect(avg).toBeGreaterThanOrEqual(lo - 0.25);
        expect(avg).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('Austeridad pide 1 solo si hay necesidad, y sin costo de traspaso ni prima', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    const u = userClub(g);
    u.squad = u.squad.slice(0, 14);
    expect(setWindowBudget(g, 'Austeridad').ok).toBe(true);
    const props = proposals(g);
    expect(props.length).toBe(1);
    for (const d of props) {
      expect(d.proposal.fee + d.proposal.signingBonus).toBe(0);
      expect(['loan', 'free']).toContain(d.proposal.kind);
    }
  });

  it('el techo es real: no se aprueba un fichaje que supera lo que queda del presupuesto', () => {
    const g = createCareer({ seed: 7, tier: 2 });
    const u = userClub(g);
    u.balance = TIERS[2].annualRevenue;
    expect(setWindowBudget(g, 'Alto').ok).toBe(true);
    const paid = proposals(g).find((d) => d.proposal.fee + d.proposal.signingBonus > 0);
    expect(paid).toBeDefined();
    if (!paid) return;
    u.transferBudget = paid.proposal.fee + paid.proposal.signingBonus - 1;
    const size = u.squad.length;
    const msg = resolveDecision(g, paid.id, 'approve');
    expect(msg).toContain('Supera el presupuesto');
    expect(u.squad.length).toBe(size);
  });

  it('sin decisión manual rige el escalón estándar y queda como pendiente al abrir cada ventana', () => {
    const g = createCareer({ seed: 9, tier: 3 });
    expect(windowBudgetPending(g)).toBe(true);
    const std = standardBudgetTier(g);
    advanceWeek(g);
    const u = userClub(g);
    expect(u.windowBudget?.tier).toBe(std);
    expect(u.windowBudget?.chosen).toBe(false);
    expect(windowBudgetPending(g)).toBe(false);
    while (g.week < CALENDAR.windows[1][0]) advanceWeek(g, { auto: true });
    expect(windowBudgetPending(g)).toBe(true);
    advanceWeek(g, { auto: true });
    expect(u.windowBudget?.window).toBe(1);
  });

  it('partidas viejas (sin presupuesto de ventana) cargan y siguen con el estándar', () => {
    const g = createCareer({ seed: 10, tier: 4 });
    for (let i = 0; i < 6; i++) advanceWeek(g, { auto: true });
    const raw = JSON.parse(JSON.stringify(g)) as Game & { clubs: Record<string, { windowBudget?: unknown }> };
    for (const c of Object.values(raw.clubs)) delete c.windowBudget;
    const old = migrateGame(raw);
    expect(windowBudgetPending(old)).toBe(false);
    expect(setPricing(old, 1.3).ok).toBe(false);
    while (old.week < CALENDAR.windows[1][0]) advanceWeek(old, { auto: true });
    expect(windowBudgetPending(old)).toBe(true);
    advanceWeek(old, { auto: true });
    expect(userClub(old).windowBudget?.chosen).toBe(false);
  });
});
