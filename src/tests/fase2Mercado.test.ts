/**
 * Fase 2.1–2.2 de la auditoría: un pedido del DT que falla por una restricción recuperable no se pierde
 * (queda en `g.decisions` con un mensaje claro), la contraoferta de una cesión cobra exactamente lo acordado y
 * el tope de sueldos (`wageBudget`) rige al aprobar.
 */
import { describe, expect, it } from 'vitest';
import {
  PLAYERS,
  TIERS,
  TRANSFERS,
  addDecision,
  advanceWeek,
  clubDebtCap,
  confirmPricing,
  createCareer,
  makePlayer,
  proposalOptions,
  resolveDecision,
  resolveDecisionOutcome,
  setWindowBudget,
  userClub,
  weeklyWages,
  windowEnd,
  type Club,
  type Decision,
  type Game,
  type Tier,
  type TransferProposal,
} from '../engine';
import { BOTS, botWeek } from './bots';

const proposalsOf = (g: Game) => g.decisions.flatMap((d) => (d.kind === 'proposal' ? [d] : []));
const has = (g: Game, id: number): boolean => g.decisions.some((d) => d.id === id);

/** Partida con caja holgada y sin pedidos generados, para armar el pedido a mano. */
function setup(seed: number, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = g.decisions.filter((d) => d.kind !== 'proposal');
  u.balance = TIERS[tier].annualRevenue * 2;
  u.wageBudget = Math.round(weeklyWages(u) * 3);
  u.transferBudget = TIERS[tier].annualRevenue;
  return { g, u };
}

/** Pedido de un agente libre a mano (sin prima), listo como decisión pendiente. */
function freeAgent(g: Game, u: Club, wage = 4000): TransferProposal {
  const p = makePlayer(g, { pos: 'MED', ovr: TIERS[u.tier].ovrMax, age: 28, tier: u.tier, squad: u.squad });
  p.personality = 'Leal';
  return { kind: 'free', player: p, fromClub: null, fee: 0, wage, years: 2, signingBonus: 0, round: 0 };
}

function pend(g: Game, u: Club, prop: TransferProposal): Extract<Decision, { kind: 'proposal' }> {
  return addDecision(g, {
    kind: 'proposal',
    proposal: prop,
    title: `Pedido del DT: ${prop.player.name}`,
    body: 'x',
    options: proposalOptions(g, u, prop),
    defaultOption: 'expire',
    expires: windowEnd(g.week),
  }) as Extract<Decision, { kind: 'proposal' }>;
}

/** Cesión desde un club de la división de abajo (un suplente cualquiera). */
function loanProposal(g: Game, u: Club): TransferProposal {
  const donor = g.clubs[g.divisions[(u.tier + 1) as Tier][0] as string] as Club;
  const player = donor.squad.find((p) => !p.loanFrom) as NonNullable<Club['squad'][number]>;
  player.personality = 'Leal';
  player.wantsOut = false;
  player.noRenew = false;
  return { kind: 'loan', player, fromClub: donor.id, fee: 0, wage: Math.round(player.wage * PLAYERS.loanWageShare), years: 1, signingBonus: 0, round: 0 };
}

describe('2.1 Los pedidos fallidos no se pierden', () => {
  it('(a) aprobar con el plantel en el máximo técnico deja el pedido en g.decisions, idéntico, con un mensaje claro', () => {
    const { g, u } = setup(21);
    while (u.squad.length < PLAYERS.maxSquad) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 50, age: 26, tier: u.tier, squad: u.squad }));
    const d = pend(g, u, freeAgent(g, u));
    const before = JSON.stringify(g.decisions.find((x) => x.id === d.id));
    const out = resolveDecisionOutcome(g, d.id, 'approve');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('máximo técnico');
    expect(has(g, d.id)).toBe(true);
    expect(JSON.stringify(g.decisions.find((x) => x.id === d.id))).toBe(before);
    expect(u.squad.length).toBe(PLAYERS.maxSquad);
    // Liberando un lugar, el mismo pedido se puede cerrar.
    u.squad.pop();
    const ok = resolveDecisionOutcome(g, d.id, 'approve');
    expect(ok.status).toBe('closed');
    expect(has(g, d.id)).toBe(false);
    expect(u.squad.some((p) => p.id === d.proposal.player.id)).toBe(true);
  });

  it('(a) la contraoferta aceptada pero imposible de cerrar conserva el pedido original (misma ronda)', () => {
    const { g, u } = setup(22);
    while (u.squad.length < PLAYERS.maxSquad) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 50, age: 26, tier: u.tier, squad: u.squad }));
    const d = pend(g, u, freeAgent(g, u));
    const out = resolveDecisionOutcome(g, d.id, 'counter');
    expect(out.status).toBe('blocked');
    expect(has(g, d.id)).toBe(true);
    expect(proposalsOf(g).find((x) => x.id === d.id)?.proposal.round).toBe(0);
  });

  it('(b) aprobar por encima de lo que queda del presupuesto de la ventana deja el pedido', () => {
    const { g, u } = setup(23, 2);
    expect(setWindowBudget(g, 'Medio').ok).toBe(true);
    g.decisions = g.decisions.filter((d) => d.kind !== 'proposal');
    u.balance = TIERS[2].annualRevenue * 2;
    u.wageBudget = Math.round(weeklyWages(u) * 3);
    const p = freeAgent(g, u);
    p.signingBonus = 400_000;
    const d = pend(g, u, p);
    u.transferBudget = 399_000;
    const out = resolveDecisionOutcome(g, d.id, 'approve');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('Supera el presupuesto');
    expect(has(g, d.id)).toBe(true);
  });

  it('(c) si no alcanza la caja el pedido queda y el mensaje lo dice', () => {
    const { g, u } = setup(24, 4);
    const prop = freeAgent(g, u);
    prop.signingBonus = 200_000;
    const d = pend(g, u, prop);
    u.transferBudget = 10_000_000;
    u.balance = -clubDebtCap(u) * 5;
    const out = resolveDecisionOutcome(g, d.id, 'approve');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('No alcanza la caja');
    expect(has(g, d.id)).toBe(true);
    expect(u.squad.some((p) => p.id === prop.player.id)).toBe(false);
  });

  it('el cupo de 2 cesiones entrantes tampoco borra el pedido', () => {
    const { g, u } = setup(25, 5);
    for (let i = 0; i < PLAYERS.maxLoansIn; i++) {
      const lp = loanProposal(g, u);
      const donor = g.clubs[lp.fromClub as string] as Club;
      donor.squad = donor.squad.filter((p) => p.id !== lp.player.id);
      lp.player.loanFrom = lp.fromClub;
      lp.player.loanShare = 0.5;
      u.squad.push(lp.player);
    }
    const lp = loanProposal(g, u);
    const d = pend(g, u, lp);
    const out = resolveDecisionOutcome(g, d.id, 'approve');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('cedidos');
    expect(has(g, d.id)).toBe(true);
  });

  it('(d) vetar, vencer y romperse la negociación sí quitan el pedido', () => {
    const { g, u } = setup(26);
    const veto = pend(g, u, freeAgent(g, u));
    expect(resolveDecisionOutcome(g, veto.id, 'veto').status).toBe('closed');
    expect(has(g, veto.id)).toBe(false);

    const exp = pend(g, u, freeAgent(g, u));
    expect(resolveDecisionOutcome(g, exp.id, 'expire').status).toBe('closed');
    expect(has(g, exp.id)).toBe(false);

    // Contraoferta rechazada en la última ronda: se rompe la negociación.
    const last = freeAgent(g, u);
    last.round = TRANSFERS.maxCounterRounds - 1;
    last.player.wantsOut = true;
    const broken = pend(g, u, last);
    const out = resolveDecisionOutcome(g, broken.id, 'counter');
    expect(out.status).toBe('closed');
    expect(out.message).toContain('Se rompió la negociación');
    expect(has(g, broken.id)).toBe(false);

    // Contraoferta rechazada con rondas por delante: sigue, con la ronda siguiente.
    const first = freeAgent(g, u);
    first.player.wantsOut = true;
    const again = pend(g, u, first);
    const r1 = resolveDecisionOutcome(g, again.id, 'counter');
    expect(r1.status).toBe('renegotiating');
    expect(proposalsOf(g).filter((x) => x.id === again.id)).toHaveLength(1);
    expect(proposalsOf(g).find((x) => x.id === again.id)?.proposal.round).toBe(1);
  });

  it('(d) al vencer la ventana el pedido pendiente se quita solo, también el que había fallado', () => {
    const { g, u } = setup(27);
    while (u.squad.length < PLAYERS.maxSquad) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 50, age: 26, tier: u.tier, squad: u.squad }));
    const d = pend(g, u, freeAgent(g, u));
    expect(resolveDecisionOutcome(g, d.id, 'approve').status).toBe('blocked');
    for (let i = 0; i < 6 && has(g, d.id) && !g.gameOver; i++) {
      advanceWeek(g, { auto: true });
      if (g.closing) break;
    }
    expect(has(g, d.id)).toBe(false);
  });

  it('un bot no reintenta el mismo pedido fallido en bucle dentro de la semana', () => {
    const { g, u } = setup(28);
    while (u.squad.length < PLAYERS.maxSquad) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 50, age: 26, tier: u.tier, squad: u.squad }));
    const stuck = pend(g, u, freeAgent(g, u));
    const other = addDecision(g, { kind: 'naming', offer: { name: 'X', annual: 1, years: 1, kind: 'naming' } as never, title: 'n', body: 'n', options: [], defaultOption: 'reject', expires: g.week + 1 });
    botWeek(g, BOTS.competent);
    expect(has(g, other.id)).toBe(false);
    void stuck;
  });
});

describe('2.2 Cesión contraofertada y tope de sueldos', () => {
  it('(e) una cesión aprobada tal cual cobra el 50 % de siempre', () => {
    const { g, u } = setup(31, 5);
    const lp = loanProposal(g, u);
    const wage = lp.player.wage;
    const d = pend(g, u, lp);
    const w0 = weeklyWages(u);
    expect(resolveDecisionOutcome(g, d.id, 'approve').status).toBe('closed');
    expect(u.squad.find((p) => p.id === lp.player.id)?.loanShare).toBe(PLAYERS.loanWageShare);
    expect(weeklyWages(u) - w0).toBeCloseTo(wage * PLAYERS.loanWageShare, 6);
  });

  it('(e) una cesión contraofertada cobra exactamente el sueldo acordado', () => {
    for (const seed of [32, 33, 34, 35]) {
      const { g, u } = setup(seed, 5);
      const lp = loanProposal(g, u);
      const agreed = Math.round(lp.wage * TRANSFERS.counterWage);
      const d = pend(g, u, lp);
      const w0 = weeklyWages(u);
      const out = resolveDecisionOutcome(g, d.id, 'counter');
      expect(out.status).toBe('closed');
      expect(out.message).toContain('Contraoferta aceptada');
      const signed = u.squad.find((p) => p.id === lp.player.id);
      expect(signed?.loanFrom).toBe(lp.fromClub);
      expect(Math.abs(weeklyWages(u) - w0 - agreed)).toBeLessThanOrEqual(1);
      expect(signed?.loanShare).toBeGreaterThan(0);
      expect(signed?.loanShare).toBeLessThanOrEqual(1);
      expect(signed?.loanShare).toBeLessThan(PLAYERS.loanWageShare);
    }
  });

  it('(f) aprobar un pedido que rompe el tope de sueldos se rechaza y el pedido queda', () => {
    const { g, u } = setup(36);
    const prop = freeAgent(g, u, 6000);
    const d = pend(g, u, prop);
    u.wageBudget = Math.round(weeklyWages(u)) + 5000;
    const out = resolveDecisionOutcome(g, d.id, 'approve');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('Supera el tope de sueldos');
    expect(out.message).toContain('£');
    expect(has(g, d.id)).toBe(true);
    expect(u.squad.some((p) => p.id === prop.player.id)).toBe(false);
    // Si el presidente sube el tope, el mismo pedido se cierra.
    u.wageBudget = Math.round(weeklyWages(u)) + 6000;
    expect(resolveDecisionOutcome(g, d.id, 'approve').status).toBe('closed');
    expect(u.squad.some((p) => p.id === prop.player.id)).toBe(true);
  });

  it('(f) también rige al contraofertar y a un salario inflado después de crear el pedido', () => {
    const { g, u } = setup(37);
    const prop = freeAgent(g, u, 6000);
    const d = pend(g, u, prop);
    // Los sueldos suben después del pedido: ya no queda margen ni con la contraoferta (90 %).
    u.wageBudget = Math.round(weeklyWages(u)) + 4000;
    const out = resolveDecisionOutcome(g, d.id, 'counter');
    expect(out.status).toBe('blocked');
    expect(out.message).toContain('tope de sueldos');
    expect(proposalsOf(g).find((x) => x.id === d.id)?.proposal.round).toBe(0);
  });

  it('(g) un set de pedidos recién generado se aprueba en orden sin falsos rechazos por sueldos', () => {
    let approved = 0;
    for (const tier of [6, 5, 4, 3, 2, 1] as Tier[]) {
      for (const seed of [41, 42, 43, 44]) {
        for (const budget of ['Medio', 'Alto'] as const) {
          const g = createCareer({ seed, tier });
          const u = userClub(g);
          confirmPricing(g);
          u.balance = TIERS[tier].annualRevenue;
          g.decisions = g.decisions.filter((d) => d.kind !== 'proposal');
          setWindowBudget(g, budget);
          for (const d of proposalsOf(g)) {
            const msg = resolveDecision(g, d.id, 'approve');
            expect(msg, `N${tier} seed ${seed} ${budget}`).not.toContain('tope de sueldos');
            if (!has(g, d.id)) approved++;
          }
        }
      }
    }
    expect(approved).toBeGreaterThan(0);
  });
});
