/** Fase B: taquilla sin doble cobro, precio congelado, 3 escenarios de ocupación y presupuesto de ventana en 4 escalones. */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  TIERS,
  WINDOW_BUDGET,
  roundMoney,
  advanceSeason,
  advanceWeek,
  confirmPricing,
  convergeFanbase,
  createCareer,
  fanCeiling,
  getOccupancyScenarios,
  getUrgentDecisions,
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
import { botWeek as botSeasonWeek, fairWithPricing } from './bots';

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
      // Orden de la Sem 1: primero los precios y la venta de abonos, después el presupuesto.
      expect(confirmPricing(g).ok).toBe(true);
      const opts = getWindowBudgetOptions(g);
      expect(opts.map((o) => o.tier)).toEqual(['Austeridad', 'Bajo', 'Medio', 'Alto']);
      for (const o of opts) {
        // Escala por división (2026-12-20): bajaron los precios de los jugadores y el techo baja igual.
        const want = TIERS[tier].paidTransfers ? roundMoney(TIERS[tier].annualRevenue * WINDOW_BUDGET.share[o.tier] * WINDOW_BUDGET.divisionScale[tier]!) : 0;
        expect(o.amount).toBe(want);
        if (o.amount > Math.max(0, userClub(g).balance)) expect(o.reason).toBe('No alcanza la caja');
      }
      expect(opts.filter((o) => o.standard)).toHaveLength(1);
      log(`(escalones) N${tier}: ${opts.map((o) => `${o.tier} £${o.amount}${o.available ? '' : ' ✗'}`).join(' · ')}`);
    }
    // Sin caja solo queda Austeridad, y elegir un escalón bloqueado no hace nada.
    const g = createCareer({ seed: 2, tier: 3 });
    confirmPricing(g);
    // Caja chica a escala de la división (el techo de la ventana también se escala desde 2026-12-20).
    userClub(g).balance = TIERS[3].annualRevenue * 0.02 * WINDOW_BUDGET.divisionScale[3]!;
    const opts = getWindowBudgetOptions(g);
    expect(opts.find((o) => o.tier === 'Medio')?.available).toBe(false);
    expect(opts.find((o) => o.tier === 'Alto')?.available).toBe(false);
    expect(standardBudgetTier(g)).toBe('Austeridad');
    expect(setWindowBudget(g, 'Alto').ok).toBe(false);
    expect(userClub(g).windowBudget).toBeUndefined();
  });

  it('primera tanda del DT: crece con el escalón (sin tope de 4: depende del DT) y el gasto queda dentro del techo', () => {
    // Bloque 5 · Fase 3: la primera tanda lleva ~la mitad del techo; el resto llega en las semanas siguientes de la ventana.
    const tiers: BudgetTier[] = ['Austeridad', 'Bajo', 'Medio', 'Alto'];
    for (const div of [6, 4, 2] as Tier[]) {
      const avgs: number[] = [];
      for (const b of tiers) {
        const counts: number[] = [];
        for (let seed = 1; seed <= 12; seed++) {
          const g = createCareer({ seed, tier: div });
          const u = userClub(g);
          confirmPricing(g);
          // Caja de sobra para que ningún escalón quede bloqueado por plata.
          u.balance = TIERS[div].annualRevenue;
          const r = setWindowBudget(g, b);
          expect(r.ok, r.message).toBe(true);
          const props = proposals(g);
          const spend = props.reduce((s, d) => s + d.proposal.fee + d.proposal.signingBonus, 0);
          // La primera tanda gasta como mucho el techo de la ventana (con el reparto, ~la mitad).
          expect(spend).toBeLessThanOrEqual((u.windowBudget?.total ?? 0) + 1);
          if (div !== 6) expect(spend).toBeLessThanOrEqual((u.windowBudget?.total ?? 0) * 0.55 + 1);
          if (b === 'Austeridad') expect(spend).toBe(0);
          counts.push(props.length);
        }
        const avg = counts.reduce((s, n) => s + n, 0) / counts.length;
        log(`(pedidos) N${div} ${b}: ${counts.join(',')}`);
        avgs.push(avg);
      }
      // Más escalón, más pedidos (Austeridad ≤ Bajo ≤ Medio ≤ Alto) y Alto pide claramente más que Austeridad.
      for (let k = 1; k < avgs.length; k++) expect(avgs[k] as number).toBeGreaterThanOrEqual((avgs[k - 1] as number) - 0.25);
      expect(avgs[3] as number).toBeGreaterThanOrEqual((avgs[0] as number) + 1);
    }
  });

  it('Austeridad pide 1 solo si hay necesidad, y sin costo de traspaso ni prima', () => {
    const g = createCareer({ seed: 4, tier: 4 });
    const u = userClub(g);
    confirmPricing(g);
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
    confirmPricing(g);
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
    // Sin precios fijados la Sem 1 vende los abonos sola y recién después aplica el estándar con esa caja.
    const twin = createCareer({ seed: 9, tier: 3 });
    confirmPricing(twin);
    const std = standardBudgetTier(twin);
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

describe('Fase B2 — orden de la Sem 1, techo Alto y efecto del precio en la hinchada', () => {
  it('la Sem 1 pide sponsor y precios antes que el presupuesto, y el presupuesto no se fija sin abonos vendidos', () => {
    for (const tier of [6, 4, 2] as Tier[]) {
      const g = createCareer({ seed: 21, tier });
      const items = getUrgentDecisions(g);
      const kindOf = (i: number): string => {
        const it = items[i];
        if (!it) return '';
        return it.kind === 'decision' ? (g.decisions.find((d) => d.id === it.decisionId)?.kind ?? 'decision') : it.kind;
      };
      const order = items.map((_, i) => kindOf(i));
      const b = order.indexOf('budget');
      expect(b).toBeGreaterThan(order.indexOf('preseason'));
      if (order.includes('sponsor')) expect(b).toBeGreaterThan(order.lastIndexOf('sponsor'));
      // Antes de vender los abonos el presupuesto está bloqueado.
      expect(setWindowBudget(g, 'Austeridad').ok).toBe(false);
      expect(getWindowBudgetOptions(g).every((o) => !o.available)).toBe(true);
      const before = userClub(g).balance;
      expect(confirmPricing(g).ok).toBe(true);
      expect(userClub(g).balance).toBeGreaterThan(before);
      expect(setWindowBudget(g, 'Austeridad').ok).toBe(true);
      log(`(B2 orden) N${tier}: ${order.join(' → ')}`);
    }
  });

  it('Alto vale 22 % del ingreso anual (N4–N1) por la escala de precios de la división y siempre limitado por la caja', () => {
    expect(WINDOW_BUDGET.share.Alto).toBeGreaterThanOrEqual(0.2);
    expect(WINDOW_BUDGET.share.Alto).toBeLessThanOrEqual(0.25);
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 22, tier });
      confirmPricing(g);
      const u = userClub(g);
      const alto = getWindowBudgetOptions(g).find((o) => o.tier === 'Alto');
      expect(alto?.amount).toBe(Math.round(TIERS[tier].annualRevenue * WINDOW_BUDGET.share.Alto * WINDOW_BUDGET.divisionScale[tier]!));
      expect(alto?.available).toBe((alto?.amount ?? 0) <= u.balance && u.manager.confidence >= 40);
      // El techo de sueldos de cada escalón se ancla en la masa de referencia de la división (no se compone).
      expect(alto?.wageCap).toBe(Math.max(u.wageBudget, Math.round(Math.min(TIERS[tier].weeklyWageBill, u.wageBudget) + TIERS[tier].weeklyWageBill * WINDOW_BUDGET.wageRoom.Alto)));
      log(`(B2 Alto) N${tier}: £${alto?.amount} · caja £${Math.round(u.balance)} · ${alto?.available ? 'disponible' : alto?.reason}`);
    }
  });

  it('el precio de la entrada frena o empuja la hinchada: cara frena el crecimiento y acelera la caída', () => {
    const fb = 10000;
    const up = 12000;
    const down = 8000;
    const grow = (p: number) => convergeFanbase(fb, up, 4, 4, p) - fb;
    const fall = (p: number) => fb - convergeFanbase(fb, down, 4, 4, p);
    // Precio justo: exactamente la convergencia de siempre.
    expect(convergeFanbase(fb, up, 4, 4, 1)).toBe(convergeFanbase(fb, up, 4, 4));
    expect(grow(0.7)).toBeGreaterThan(grow(1));
    expect(grow(1.2)).toBeLessThan(grow(1));
    expect(grow(1.5)).toBeLessThan(grow(1.2));
    expect(grow(1.5)).toBeGreaterThan(0);
    expect(fall(1.2)).toBeGreaterThan(fall(1));
    expect(fall(1.5)).toBeGreaterThan(fall(1.2));
    expect(fall(0.7)).toBeLessThan(fall(1));
    // Moderado: nunca más de 1,6 veces la convergencia base en una temporada.
    expect(fall(1.5)).toBeLessThanOrEqual(Math.ceil(fall(1) * 1.6));
    log(`(B2 hinchada) crece +${grow(0.7)}/+${grow(1)}/+${grow(1.2)}/+${grow(1.5)} · cae −${fall(0.7)}/−${fall(1)}/−${fall(1.2)}/−${fall(1.5)}`);
  });

  it('cierre de temporada a igualdad de puesto y resultados: Muy barata > Justa > Cara > Abusiva al crecer y al caer', () => {
    // Una temporada real hasta la última semana; después, el mismo estado clonado con 4 precios y 2 hinchadas de partida.
    // (Semilla elegida donde el club termina en una posición que respeta la premisa de cada escenario: el resultado depende de la trayectoria.)
    const g = createCareer({ seed: 3, tier: 4 });
    const bot = fairWithPricing(1, 0.1);
    while (g.week < CALENDAR.playoffFinal) botSeasonWeek(g, bot);
    const prices = [0.7, 1, 1.2, 1.5] as const;
    for (const scenario of ['crece', 'cae'] as const) {
      const out = prices.map((p) => {
        const c = structuredClone(g);
        const u = userClub(c);
        u.pricing.p = p;
        u.fanbase = scenario === 'crece' ? 1_500 : 9_000;
        const s0 = c.season;
        while (c.season === s0) advanceWeek(c, { auto: true });
        const h = c.history.at(-1)!;
        return { p, label: pricePerception(p), fanbase: userClub(c).fanbase, position: h.position, points: h.points, rep: userClub(c).reputation };
      });
      log(`(B2 hinchada, ${scenario}) ${out.map((o) => `${o.label} ${o.fanbase}`).join(' · ')} · puesto ${out[0]!.position}`);
      expect(out.map((o) => o.label)).toEqual(['Muy barata', 'Justa', 'Cara', 'Abusiva']);
      for (const o of out) {
        expect(o.position).toBe(out[0]!.position);
        expect(o.points).toBe(out[0]!.points);
        expect(o.rep).toBe(out[0]!.rep);
      }
      if (scenario === 'crece') expect(out[0]!.fanbase).toBeGreaterThan(1_500);
      else expect(out[0]!.fanbase).toBeLessThan(9_000);
      for (let k = 1; k < out.length; k++) expect(out[k]!.fanbase).toBeLessThan(out[k - 1]!.fanbase);
    }
  });
});
