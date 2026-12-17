/**
 * Unión Bloque 5 + auditoría 1.1: el préstamo de rescate (52 semanas) se registra igual que el bancario. El capital
 * recibido entra como financiación (`loanIn`) y cada cuota se separa en capital sobre SU plazo (no el de 104 semanas)
 * e intereses: al terminar, el capital devuelto es exactamente lo prestado y los intereses son el resto.
 */
import { describe, expect, it } from 'vitest';
import { applyRescue, ledgerIncome, loanWeeklyCapital, RESCUE, userClub } from '../engine';
import { rescueGame } from './rescueHelpers';

describe('préstamo de rescate en el libro', () => {
  it('entra como financiación y se amortiza sobre su propio plazo', () => {
    const g = rescueGame(2, 4, 12, 'normal', 'amarillo');
    const u = userClub(g);
    const incBefore = ledgerIncome(u.ledger);
    const loanInBefore = u.ledger.loanIn ?? 0;
    const r = applyRescue(g, 'prestamo');
    expect(r.ok).toBe(true);
    const loan = u.loans[u.loans.length - 1]!;
    expect(loan.weeks).toBe(RESCUE.prestamo.weeks);
    expect((u.ledger.loanIn ?? 0) - loanInBefore).toBeCloseTo(loan.principal, 6);
    expect(ledgerIncome(u.ledger)).toBeCloseTo(incBefore, 6);
    const capital = loanWeeklyCapital(loan) * RESCUE.prestamo.weeks;
    expect(capital).toBeCloseTo(loan.principal, 6);
    const interest = loan.weekly * RESCUE.prestamo.weeks - capital;
    expect(interest).toBeGreaterThan(0);
  });
});
