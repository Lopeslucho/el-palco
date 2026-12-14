/**
 * Auditoría 1.1 — préstamos bancarios: el capital devuelto no cuenta en el FFP ni en el resultado.
 * La caja sigue igual que antes (recibe el capital y paga la cuota completa, también en el receso); el libro separa
 * cada cuota en intereses (`loans`, egreso operativo) y devolución de capital (`loanCapital`, financiación).
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  ECONOMY,
  TIERS,
  advanceWeek,
  createCareer,
  ffpSeasonNet,
  getFfpStatus,
  ledgerCash,
  ledgerExpense,
  ledgerIncome,
  loanCapitalShare,
  loanInterestAhead,
  loanWeeklyCapital,
  loanWeeklyInterest,
  loanWeeklyPayment,
  loansWeekly,
  migrateGame,
  takeLoan,
  userClub,
  weeklyRecurring,
  type Club,
  type Game,
  type Ledger,
  type Loan,
  type Tier,
} from '../engine';

const log = (s: string): void => console.log(s);
const snap = (g: Game): string => JSON.stringify(g);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** El mismo libro sin ningún rubro del préstamo (intereses, capital recibido y capital devuelto). */
const withoutLoan = (l: Ledger): Ledger => ({ ...l, loans: 0, loanIn: 0, loanCapital: 0 });
const ffpNetOf = (c: Club, l: Ledger): number => ffpSeasonNet({ ...c, ledger: l });

/** Juega la temporada (bots headless) hasta el Paso 1 del cierre: veredicto y FFP aplicados, libro todavía intacto. */
function playToVerdict(g: Game): void {
  const s = g.season;
  while (!g.gameOver && g.season === s && !g.closing) {
    const r = advanceWeek(g, { auto: g.week < CALENDAR.playoffFinal });
    expect(r.blocked).toBeUndefined();
  }
  expect(g.gameOver).toBeNull();
  expect(g.closing?.verdict).toBeTruthy();
}

describe('Auditoría 1.1 — préstamos: el capital devuelto no cuenta en el FFP ni en el resultado', () => {
  for (const tier of [1, 2] as Tier[]) {
    it(`${TIERS[tier].code}: préstamo máximo y una temporada → en el FFP solo pesan los intereses; la caja paga la cuota completa`, () => {
      const g = createCareer({ seed: 11 + tier, tier });
      const u = userClub(g);
      const bal0 = u.balance;
      const cash0 = ledgerCash(u.ledger);
      const r = takeLoan(g, Number.POSITIVE_INFINITY);
      expect(r.ok).toBe(true);
      const loan = u.loans[0] as Loan;
      const P = loan.principal;
      expect(P).toBeCloseTo(TIERS[tier].annualRevenue * ECONOMY.loanMaxRatio, 6);
      expect(u.balance - bal0).toBe(P);
      expect(u.ledger.loanIn).toBe(P);

      playToVerdict(g);
      const L = u.ledger;
      // 44 semanas jugadas + 8 de receso = 52 cuotas completas.
      const paidWeeks = CALENDAR.weeks;
      expect(u.loans[0]?.weeksLeft).toBe(ECONOMY.loanWeeks - paidWeeks);
      const interestPaid = paidWeeks * (loan.weekly - P / ECONOMY.loanWeeks);
      const capitalPaid = paidWeeks * (P / ECONOMY.loanWeeks);
      expect(interestPaid).toBeCloseTo(P * ECONOMY.loanAnnualRate, 2);
      expect(Math.abs((L.loans ?? 0) - interestPaid)).toBeLessThan(1);
      expect(Math.abs((L.loanCapital ?? 0) - capitalPaid)).toBeLessThan(1);

      // (a) FFP: lo único del préstamo dentro del resultado FFP es el interés pagado (nunca el capital).
      const ffpLoanImpact = ffpSeasonNet(u) - ffpNetOf(u, withoutLoan(L));
      expect(Math.abs(ffpLoanImpact + interestPaid)).toBeLessThan(1);
      const fine = g.closing?.verdict?.ffp?.level === 'leve' || g.closing?.verdict?.ffp?.level === 'grave' ? g.closing.verdict.ffp.fine : 0;
      const entry = u.ffpHistory[u.ffpHistory.length - 1];
      expect(entry?.season).toBe(g.season);
      // El registro FFP se toma antes de la multa (si la hubo).
      expect(Math.abs((entry?.net ?? 0) - (ffpSeasonNet(u) + fine))).toBeLessThan(1);
      // Resultado de la temporada (resumen, neto e ingresos/egresos): sin capital recibido ni devuelto.
      const resultLoanImpact = ledgerIncome(L) - ledgerExpense(L) - (ledgerIncome(withoutLoan(L)) - ledgerExpense(withoutLoan(L)));
      expect(Math.abs(resultLoanImpact + interestPaid)).toBeLessThan(1);
      expect(Math.abs((g.history[g.history.length - 1]?.net ?? 0) - (ledgerIncome(L) - ledgerExpense(L)))).toBeLessThan(1);
      // La vista del FFP (selector) usa el mismo resultado.
      const status = getFfpStatus(g);
      expect(Math.abs((status.seasons.find((s) => s.season === g.season)?.net ?? 0) - ffpSeasonNet(u))).toBeLessThan(1);

      // (b) Caja: sin dinero creado ni perdido. La variación de la caja es exactamente el libro completo, y la parte del
      // préstamo es capital recibido menos las cuotas completas pagadas (lo mismo que antes de separar los rubros).
      expect(Math.abs(u.balance - bal0 - (ledgerCash(L) - cash0))).toBeLessThan(1);
      const loanCash = (L.loanIn ?? 0) - (L.loanCapital ?? 0) - (L.loans ?? 0);
      expect(Math.abs(loanCash - (P - paidWeeks * loan.weekly))).toBeLessThan(1);
      log(
        `1.1 ${TIERS[tier].code}: préstamo ${Math.round(P)} · cuota ${Math.round(loan.weekly)}/sem · intereses ${Math.round(L.loans ?? 0)} · capital devuelto ${Math.round(L.loanCapital ?? 0)} · FFP temporada ${Math.round(ffpSeasonNet(u))} (antes contaba ${Math.round(ffpSeasonNet(u) - capitalPaid)}) · veredicto ${g.closing?.verdict?.ffp?.level ?? '—'}`,
      );
    });
  }

  it('la caja de cada semana (y del receso en bloque) paga la cuota completa; el libro la separa sin crear dinero', () => {
    const g = createCareer({ seed: 5, tier: 2, balance: 50_000_000 });
    const base = userClub(g);
    base.ledger = {};
    const withLoan = clone(base);
    takeLoan({ ...g, clubs: { ...g.clubs, [g.userId]: withLoan } }, 6_000_000);
    const loan = withLoan.loans[0] as Loan;
    const noLoan = clone(base);
    for (const [week, weeks] of [
      [10, 1],
      [CALENDAR.playoffFinal + 1, CALENDAR.recessWeeks],
    ] as const) {
      const a = withLoan.balance;
      const b = noLoan.balance;
      const la = clone(withLoan.ledger);
      weeklyRecurring(withLoan, week, weeks);
      weeklyRecurring(noLoan, week, weeks);
      // Mismos ingresos y costos operativos; el préstamo solo agrega su cuota completa a la salida de caja.
      expect(withLoan.balance - a - (noLoan.balance - b)).toBeCloseTo(-loan.weekly * weeks, 6);
      expect((withLoan.ledger.loans ?? 0) - (la.loans ?? 0)).toBeCloseTo(loanWeeklyInterest(loan) * weeks, 6);
      expect((withLoan.ledger.loanCapital ?? 0) - (la.loanCapital ?? 0)).toBeCloseTo((loan.principal / ECONOMY.loanWeeks) * weeks, 6);
      expect(ledgerCash(withLoan.ledger) - ledgerCash(la)).toBeCloseTo(withLoan.balance - a, 6);
    }
  });

  it('el informe de la semana separa la devolución de capital de los egresos y cuadra con la caja', () => {
    const g = createCareer({ seed: 8, tier: 1 });
    takeLoan(g, Number.POSITIVE_INFINITY);
    const u = userClub(g);
    const loan = u.loans[0] as Loan;
    for (let i = 0; i < 6; i++) {
      const before = u.balance;
      const r = advanceWeek(g, { auto: true });
      expect(r.loanCapital).toBeCloseTo(loanWeeklyCapital(loan), 6);
      expect(r.income - r.expense - (r.loanCapital ?? 0)).toBeCloseTo(u.balance - before, 4);
    }
    // Proyecciones: la cuota de caja es la completa; para el resultado solo cuentan los intereses.
    const w = loansWeekly(u);
    expect(w.total).toBeCloseTo(loan.weekly, 9);
    expect(w.interest + w.capital).toBeCloseTo(w.total, 9);
    expect(w.interest).toBeCloseTo(loanWeeklyInterest(loan), 9);
    expect(loanInterestAhead(u)).toBeCloseTo(loanWeeklyInterest(loan) * CALENDAR.weeks, 6);
  });

  it('(c) un préstamo de una partida vieja (sin campos nuevos) se separa bien, también con menos cuotas que el receso', () => {
    const g = createCareer({ seed: 3, tier: 3, balance: 9_000_000 });
    const u = userClub(g);
    const P = 1_000_000;
    // Forma exacta en la que lo guardaba el motor anterior.
    const old = JSON.parse(JSON.stringify({ principal: P, weekly: loanWeeklyPayment(P), weeksLeft: 3 })) as Loan;
    expect(Object.keys(old).sort()).toEqual(['principal', 'weekly', 'weeksLeft']);
    u.loans = [old, JSON.parse(JSON.stringify({ principal: P, weekly: loanWeeklyPayment(P), weeksLeft: 60 })) as Loan];
    u.ledger = {};
    const bal = u.balance;
    const ledgerBefore = clone(u.ledger);
    weeklyRecurring(u, CALENDAR.playoffFinal + 1, CALENDAR.recessWeeks);
    // 3 cuotas del primero (se termina) + 8 del segundo.
    const paid = 3 + CALENDAR.recessWeeks;
    const capital = (P / ECONOMY.loanWeeks) * paid;
    const total = loanWeeklyPayment(P) * paid;
    expect(u.ledger.loanCapital).toBeCloseTo(capital, 6);
    expect(u.ledger.loans).toBeCloseTo(total - capital, 6);
    expect(u.ledger.loans).toBeCloseTo(P * ECONOMY.loanAnnualRate * (ECONOMY.loanWeeks / CALENDAR.weeks) * (paid / ECONOMY.loanWeeks), 6);
    expect(u.loans.length).toBe(1);
    expect(u.loans[0]?.weeksLeft).toBe(60 - CALENDAR.recessWeeks);
    expect(ledgerCash(u.ledger) - ledgerCash(ledgerBefore)).toBeCloseTo(u.balance - bal, 6);

    // Libro de una partida vieja a mitad de temporada: las cuotas completas estaban en `loans`. La migración las separa
    // con la proporción fija de la cuota y es idempotente.
    const h = createCareer({ seed: 4, tier: 2 });
    takeLoan(h, 10_000_000);
    for (let i = 0; i < 7; i++) advanceWeek(h, { auto: true });
    const hu = userClub(h);
    const interest = hu.ledger.loans ?? 0;
    const cap = hu.ledger.loanCapital ?? 0;
    expect(cap).toBeGreaterThan(0);
    const raw = JSON.parse(snap(h)) as Game;
    const ru = raw.clubs[raw.userId] as Club;
    ru.ledger.loans = interest + cap;
    delete ru.ledger.loanCapital;
    delete ru.ledger.loanIn;
    const m = migrateGame(raw);
    const mu = userClub(m);
    expect(mu.ledger.loans).toBeCloseTo(interest, 4);
    expect(mu.ledger.loanCapital).toBeCloseTo(cap, 4);
    expect((mu.ledger.loanCapital ?? 0) / ((mu.ledger.loans ?? 0) + (mu.ledger.loanCapital ?? 0))).toBeCloseTo(loanCapitalShare(), 9);
    const once = snap(m);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
    advanceWeek(m, { auto: true });
    expect(m.gameOver).toBeNull();
  });

  it('(d) el ida y vuelta por JSON queda idéntico y la partida sigue igual', () => {
    const g = createCareer({ seed: 21, tier: 2 });
    takeLoan(g, Number.POSITIVE_INFINITY);
    for (let i = 0; i < 5; i++) advanceWeek(g, { auto: true });
    const s = snap(g);
    const copy = migrateGame(JSON.parse(s) as Game);
    expect(snap(copy)).toBe(s);
    for (let i = 0; i < 4; i++) {
      advanceWeek(g, { auto: true });
      advanceWeek(copy, { auto: true });
    }
    expect(snap(copy)).toBe(snap(g));
    const u = userClub(g);
    expect(u.ledger.loanIn).toBeGreaterThan(0);
    expect(u.ledger.loanCapital).toBeGreaterThan(0);
  });
});
