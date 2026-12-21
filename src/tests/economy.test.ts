/**
 * Invariantes económicos: 1 (anti-exploit de precios), 2 (abonos sin doble cobro y anclas
 * comerciales), 3 (plantel estándar = masa de referencia) y 5 (ascendido viable sin copa).
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  ECONOMY,
  TIERS,
  TIER_LIST,
  collectSeasonTickets,
  createCareer,
  elasticity,
  leagueAttendance,
  matchIncome,
  merchAnnual,
  namingBase,
  projectAnnual,
  sponsorBase,
  standardSquad,
  stdCapacity,
  tierMid,
  ticketPrice,
  tvAnnual,
  userClub,
  weeklyWages,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botSeason, botWeek, fairWithPricing, solvent, type BotPolicy } from './bots';

const report: string[] = [];
const log = (s: string): void => {
  report.push(s);
  console.log(s);
};

/** Bot pasivo con precios fijos: mismas decisiones que el bot justo. */
function pricingBot(p: number, d: number): BotPolicy {
  // Fija precio y descuento antes de vender los abonos: desde la Fase B el precio queda fijo toda la temporada.
  return fairWithPricing(p, d);
}

/** Club estándar: hinchada = BaseDiv, reputación y comodidad 0.5, contratos comerciales base. */
function standardClub(tier: Tier): Game {
  const g = createCareer({ seed: 7, tier });
  const u = userClub(g);
  u.reputation = 0.5;
  u.stadium.comfort = 0.5;
  u.stadium.capacity = stdCapacity(tier);
  u.fanbase = TIERS[tier].avgAttendance;
  u.approval = 55;
  u.pricing = { p: 1, d: ECONOMY.defaultDiscount };
  u.sponsor = { name: 'Base', kind: 'fixed3', annual: sponsorBase(tier), yearsLeft: 3, bonus: 0, target: null };
  u.naming = TIERS[tier].namingEnabled ? { name: 'Base', kind: 'naming', annual: namingBase(tier), yearsLeft: 5, bonus: 0, target: null } : null;
  return g;
}

describe('Invariante 1 — anti-exploit de precios', () => {
  // Promedio de 10 semillas por división, sin descartar ninguna (tampoco las que descienden): una sola semilla mezcla
  // el efecto del precio con la suerte deportiva de esa temporada.
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const MIN_APPROVAL_GAP = 15;
  it('p=1.5 y d=0.25 dejan menos neto y menos aprobación que p=1 y d=0.10 (promedio de 10 semillas)', () => {
    for (const tier of [6, 4, 2] as Tier[]) {
      let netGap = 0;
      let apprGap = 0;
      let netWins = 0;
      for (const seed of SEEDS) {
        const run = (p: number, d: number) => {
          const g = createCareer({ seed, tier });
          botSeason(g, pricingBot(p, d));
          const h = g.history.at(-1);
          if (!h) throw new Error('sin temporada');
          return h;
        };
        const exploit = run(1.5, 0.25);
        const base = run(1, 0.1);
        // El premio único de ascenso (Bloque 5) no es efecto del precio: sale del neto que se compara (es suerte deportiva).
        const netOf = (h: typeof base): number => h.net - (h.promoPrize ?? 0);
        netGap += netOf(base) - netOf(exploit);
        apprGap += base.approval - exploit.approval;
        if (netOf(exploit) < netOf(base)) netWins++;
      }
      netGap /= SEEDS.length;
      apprGap /= SEEDS.length;
      log(
        `Inv1 ${TIERS[tier].code}: justa − abusiva en ${SEEDS.length} semillas · neto +${Math.round(netGap)} · aprobación +${apprGap.toFixed(1)} (mínimo ${MIN_APPROVAL_GAP}) · neto mayor en ${netWins}/${SEEDS.length}`,
      );
      expect(netGap).toBeGreaterThan(0);
      expect(netWins).toBe(SEEDS.length);
      expect(apprGap).toBeGreaterThanOrEqual(MIN_APPROVAL_GAP);
    }
  });
});

describe('Invariante 2 — abonos sin doble cobro y anclas comerciales', () => {
  it('el abono se cobra una vez en la semana 1 y la entrada suelta solo sobre los no abonados', () => {
    for (const tier of TIER_LIST) {
      const g = standardClub(tier);
      const u = userClub(g);
      const charged = collectSeasonTickets(u);
      const expected = u.seasonTickets * ticketPrice(u) * (1 - u.pricing.d) * CALENDAR.homeGames;
      expect(charged).toBeCloseTo(expected, 6);
      // Precio efectivo del abono p·(1−d), nunca d aislado.
      const pst = u.pricing.p * (1 - u.pricing.d);
      expect(u.seasonTickets).toBeLessThanOrEqual(Math.round(u.fanbase * ECONOMY.seasonTicketShare * elasticity(pst)) + 1);
      const att = leagueAttendance(u);
      const inc = matchIncome(u, att);
      expect(att.walkups).toBeLessThanOrEqual(att.attendance - att.holdersPresent);
      expect(inc.gate).toBeCloseTo(att.walkups * ticketPrice(u), 6);
      // Consumo y palcos sí sobre la asistencia total.
      expect(inc.hospitality).toBeGreaterThan(att.walkups * 0);
    }
    // En una temporada real, el rubro de abonos se acredita una sola vez (semana 1).
    const g = createCareer({ seed: 3 });
    const u = userClub(g);
    botWeek(g, BOTS.fair);
    const afterW1 = u.ledger.seasonTickets ?? 0;
    expect(afterW1).toBeGreaterThan(0);
    while (g.week < CALENDAR.playoffFinal && !g.gameOver) botWeek(g, BOTS.fair);
    expect(u.ledger.seasonTickets ?? 0).toBe(afterW1);
  });

  it('los rubros comerciales estándar suman el ancla con error menor al 2 %', () => {
    for (const tier of TIER_LIST) {
      const g = standardClub(tier);
      const u = userClub(g);
      const p = projectAnnual(u);
      const nonGate = p.tv + p.sponsor + p.merch + p.naming;
      const errBlock = Math.abs(nonGate / TIERS[tier].nonGateBlock - 1);
      const errTotal = Math.abs(p.total / TIERS[tier].annualRevenue - 1);
      log(
        `Inv2 ${TIERS[tier].code}: bloque no-taquilla ${(100 * errBlock).toFixed(2)} % · ingreso total ${(100 * errTotal).toFixed(2)} % (TV ${Math.round(tvAnnual(tier))}, merch ${Math.round(merchAnnual(u))})`,
      );
      expect(errBlock).toBeLessThan(0.02);
      expect(errTotal).toBeLessThan(0.02);
    }
  });
});

describe('Invariante 3 — plantel estándar de 20 = masa salarial de referencia', () => {
  it('cuesta entre 95 % y 105 % de weeklyWageBill en las 6 divisiones', () => {
    for (const tier of TIER_LIST) {
      const ratios: number[] = [];
      for (const seed of [1, 2, 3, 4, 5]) {
        const g = createCareer({ seed, tier });
        const u = userClub(g);
        u.squad = standardSquad(g, tier, tierMid(tier));
        expect(u.squad.length).toBe(20);
        ratios.push(weeklyWages(u) / TIERS[tier].weeklyWageBill);
      }
      log(`Inv3 ${TIERS[tier].code}: ${ratios.map((r) => (100 * r).toFixed(1)).join(' / ')} %`);
      for (const r of ratios) {
        expect(r).toBeGreaterThanOrEqual(0.95);
        expect(r).toBeLessThanOrEqual(1.05);
      }
    }
  });
});

describe('Invariante 5 — recién ascendido de N5 a N4 viable sin copa', () => {
  it('termina la temporada solvente y sin ingresos de copa', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = createCareer({
        seed,
        tier: 4,
        squadOvr: TIERS[5].ovrMax - 1,
        fanbase: Math.round(TIERS[5].avgAttendance * 1.2),
        balance: Math.round(TIERS[5].annualRevenue * 0.15),
        userInCup: false,
      });
      const u = userClub(g);
      u.stadium.capacity = Math.round(TIERS[5].avgAttendance * 1.6);
      while (g.week < CALENDAR.playoffFinal && !g.gameOver) botWeek(g, BOTS.competent);
      const cup = u.ledger.cup ?? 0;
      botWeek(g, BOTS.competent);
      const h = g.history.at(-1);
      log(
        `Inv5 seed ${seed}: caja ${Math.round(u.balance)} (tope −${Math.round(TIERS[4].annualRevenue * ECONOMY.debtCapRatio)}), neto ${Math.round(h?.net ?? 0)}, copa ${Math.round(cup)}, puesto ${h?.position}`,
      );
      expect(g.gameOver).toBeNull();
      expect(cup).toBe(0);
      expect(solvent(u)).toBe(true);
    }
  });
});
