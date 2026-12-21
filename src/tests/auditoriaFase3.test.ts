/**
 * Fase 3 de la auditoría del motor: exploits, economía IA y candados. Un test de regresión por punto (3.1 a 3.6).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AI,
  ECONOMY,
  MANAGER,
  SOUL,
  TRANSFERS,
  addDecision,
  aiManageSquad,
  affordableOvr,
  aiWageTarget,
  wRef,
  applyManagerConfidence,
  clubDebtCap,
  confirmPricing,
  createCareer,
  generateBid,
  getDecisionConsequences,
  makePlayer,
  plannedXI,
  proposalOptions,
  releasePlayer,
  requestStyleChange,
  resolveDecision,
  resolveDecisionOutcome,
  sendManagerToCourse,
  setTransferListed,
  soulWeekEnd,
  tierMid,
  userClub,
  weeklyWages,
  windowEnd,
  PLAYERS,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
  type TransferProposal,
} from '../engine';
import { autoResolve } from '../engine/seasonWeek';

function setup(seed: number, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = [];
  u.balance = 50_000_000;
  return { g, u };
}

const freeAgentProposal = (g: Game, u: Club): TransferProposal => {
  const p = makePlayer(g, { pos: 'MED', ovr: 60, age: 28, tier: u.tier, squad: u.squad });
  return { kind: 'free', player: p, fromClub: null, fee: 0, wage: 4000, years: 2, signingBonus: 0, round: 0 };
};

function addProposal(g: Game, u: Club, expires = windowEnd(g.week)): Extract<Decision, { kind: 'proposal' }> {
  const prop = freeAgentProposal(g, u);
  return addDecision(g, {
    kind: 'proposal',
    proposal: prop,
    title: 'Pedido',
    body: 'x',
    options: proposalOptions(g, u, prop),
    defaultOption: 'expire',
    expires,
  }) as Extract<Decision, { kind: 'proposal' }>;
}

describe('3.1 shieldPromise: dejar vencer todos los pedidos no evita la promesa rota', () => {
  it('un pedido vencido cuenta como recibido y la promesa incumplida cuesta la confianza', () => {
    const { g, u } = setup(31);
    u.manager.confidence = 60;
    u.manager.patience = 1;
    g.soul.shieldPromise = { season: g.season, from: g.week, to: g.week + 1, kept: false, proposals: 0 };
    const d = addProposal(g, u);
    resolveDecision(g, d.id, 'expire');
    expect(g.soul.shieldPromise?.proposals).toBe(1);
    expect(u.manager.confidence).toBe(60); // vencer no castiga por sí solo
    g.week = g.soul.shieldPromise?.to ?? g.week;
    soulWeekEnd(g);
    expect(u.manager.confidence).toBe(60 + SOUL.poaching.promiseBrokenConfidence);
    expect(g.soul.shieldPromise).toBeNull();
  });

  it('un pedido que vence justo en la última semana de la promesa también cuenta', () => {
    const { g, u } = setup(32);
    u.manager.confidence = 60;
    u.manager.patience = 1;
    g.soul.shieldPromise = { season: g.season, from: g.week, to: g.week, kept: false, proposals: 0 };
    addProposal(g, u, g.week);
    soulWeekEnd(g);
    expect(u.manager.confidence).toBe(60 + SOUL.poaching.promiseBrokenConfidence);
  });

  it('sin pedidos en la ventana no hay castigo, y vetar no suma un castigo extra por el vencimiento', () => {
    const { g, u } = setup(33);
    u.manager.confidence = 60;
    u.manager.patience = 1;
    g.soul.shieldPromise = { season: g.season, from: g.week, to: g.week, kept: false, proposals: 0 };
    soulWeekEnd(g);
    expect(u.manager.confidence).toBe(60);
    const { g: g2, u: u2 } = setup(34);
    u2.manager.confidence = 60;
    u2.manager.patience = 1;
    g2.soul.shieldPromise = { season: g2.season, from: g2.week, to: g2.week + 1, kept: false, proposals: 0 };
    const d = addProposal(g2, u2);
    resolveDecision(g2, d.id, 'veto');
    // Veto normal + doble por la promesa; el vencimiento no se suma dos veces.
    expect(u2.manager.confidence).toBe(60 + 2 * MANAGER.vetoConfidence);
    expect(g2.soul.shieldPromise?.proposals).toBe(1);
  });
});

describe('3.2 idolExitPenalty: listar y deslistar no castiga más de una vez por temporada', () => {
  it('listar / deslistar / listar baja la aprobación una sola vez; la temporada siguiente vuelve a contar', () => {
    const { g, u } = setup(41);
    const idol = u.squad.find((p) => !p.loanFrom) as Player;
    idol.isIdol = true;
    idol.seasonsAtClub = 6;
    idol.wantsOut = false;
    idol.noRenew = false;
    u.approval = 70;
    setTransferListed(g, idol.id, true);
    const afterFirst = u.approval;
    expect(afterFirst).toBeLessThan(70);
    for (let i = 0; i < 3; i++) {
      setTransferListed(g, idol.id, false);
      setTransferListed(g, idol.id, true);
    }
    expect(u.approval).toBe(afterFirst);
    g.season += 1;
    setTransferListed(g, idol.id, false);
    setTransferListed(g, idol.id, true);
    expect(u.approval).toBeLessThan(afterFirst);
  });
});

describe('3.3 La IA no crea dinero al abortar un fichaje', () => {
  it('si el fichaje excede la tolerancia se revierte limpio: ni caja ni plantel ni libro cambian por él', () => {
    const orig = AI.overTolerance;
    let exercised = 0;
    try {
      // Con la tolerancia alta apenas sobre la baja, cualquier fichaje de mejora supera el tope y se aborta.
      (AI as { overTolerance: number }).overTolerance = AI.underTolerance + 0.01;
      for (let seed = 1; seed <= 12; seed++) {
        const g = createCareer({ seed, tier: 3 });
        const club = Object.values(g.clubs).find((c) => !c.isUser && c.tier === 3) as Club;
        const WT = aiWageTarget(club);
        // Plantel parejo y flojo (mejorable), con sueldos al 94,9 % del tope: el único movimiento posible es fichar.
        const T = affordableOvr(WT);
        for (const p of club.squad) {
          p.ovr = Math.round(T) - 6;
          p.wage = Math.round(wRef(p.ovr));
        }
        const k = (AI.underTolerance - 0.001) * (WT / weeklyWages(club));
        for (const p of club.squad) p.wage = Math.round(p.wage * k);
        const ids = club.squad.map((p) => p.id).join(',');
        const bal = club.balance;
        const sellsIn = club.ledger.transfersIn ?? 0;
        const signing = club.ledger.signing ?? 0;
        aiManageSquad(g, club, 1);
        if (club.squad.map((p) => p.id).join(',') === ids) {
          exercised++;
          expect(club.balance).toBe(bal);
          expect(club.ledger.transfersIn ?? 0).toBe(sellsIn);
          expect(club.ledger.signing ?? 0).toBe(signing);
        }
      }
    } finally {
      (AI as { overTolerance: number }).overTolerance = orig;
    }
    expect(exercised).toBeGreaterThan(0);
  });
});

describe('3.4 Candados faltantes', () => {
  it('releasePlayer: no rescinde al último arquero propio', () => {
    const { g, u } = setup(51);
    const gks = u.squad.filter((p) => p.pos === 'POR');
    for (const extra of gks.slice(1)) u.squad.splice(u.squad.indexOf(extra), 1);
    while (u.squad.length < PLAYERS.minSquad + 3) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 40, age: 25, tier: u.tier, squad: u.squad }));
    const gk = u.squad.find((p) => p.pos === 'POR') as Player;
    const n = u.squad.length;
    const bal = u.balance;
    expect(releasePlayer(g, gk.id).ok).toBe(false);
    expect(u.squad.length).toBe(n);
    expect(u.balance).toBe(bal);
    // Con otro arquero propio sí se puede.
    u.squad.push(makePlayer(g, { pos: 'POR', ovr: 40, age: 25, tier: u.tier, squad: u.squad }));
    expect(releasePlayer(g, gk.id).ok).toBe(true);
  });

  it('releasePlayer y sendManagerToCourse validan canSpend', () => {
    const { g, u } = setup(52);
    while (u.squad.length < PLAYERS.minSquad + 3) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 40, age: 25, tier: u.tier, squad: u.squad }));
    const p = u.squad.find((x) => x.pos !== 'POR' && !x.loanFrom) as Player;
    p.years = 3;
    p.wage = 50_000;
    const floor = -clubDebtCap(u) * ECONOMY.spendFloorShare;
    u.balance = floor + 1; // casi sin margen: cualquier gasto lo rompe
    const n = u.squad.length;
    expect(releasePlayer(g, p.id).ok).toBe(false);
    expect(u.squad.length).toBe(n);
    expect(u.balance).toBe(floor + 1);
    expect(sendManagerToCourse(g).ok).toBe(false);
    expect(u.manager.course).toBeUndefined();
    expect(u.balance).toBe(floor + 1);
    u.balance = 50_000_000;
    expect(sendManagerToCourse(g).ok).toBe(true);
  });

  it('robo de DT: blindar sin caja se bloquea y el vencimiento automático cae a negar el permiso', () => {
    const { g, u } = setup(53);
    const floor = -clubDebtCap(u) * ECONOMY.spendFloorShare;
    u.balance = floor + 1;
    u.manager.confidence = 60;
    u.manager.patience = 1;
    const mk = (): Extract<Decision, { kind: 'poaching' }> =>
      addDecision(g, {
        kind: 'poaching',
        suitorId: g.divisions[2][0] as string,
        clause: 100_000,
        shield: 500_000,
        title: 't',
        body: 'b',
        options: [],
        defaultOption: 'shield',
        expires: g.week,
      }) as Extract<Decision, { kind: 'poaching' }>;
    const d = mk();
    const out = resolveDecisionOutcome(g, d.id, 'shield');
    expect(out.status).toBe('blocked');
    expect(g.decisions.some((x) => x.id === d.id)).toBe(true);
    expect(u.balance).toBe(floor + 1);
    autoResolve(g, (x) => x.id === d.id);
    expect(g.decisions.some((x) => x.id === d.id)).toBe(false);
    expect(u.balance).toBe(floor + 1);
    expect(u.manager.confidence).toBe(60 + SOUL.poaching.blockConfidence);
    // Con caja sí blinda.
    u.balance = 50_000_000;
    const d2 = mk();
    expect(resolveDecisionOutcome(g, d2.id, 'shield').status).toBe('closed');
  });

  /** Fuerza ofertas: un jugador con cláusula mínima que quiere irse, hasta 300 intentos (cada uno avanza g.rng). */
  function clauseSale(g: Game, u: Club, p: Player): boolean {
    p.clause = 1;
    p.wantsOut = true;
    p.ovr = tierMid(u.tier) + 2;
    for (let i = 0; i < 300; i++) {
      generateBid(g, u);
      if (!u.squad.includes(p)) return true;
    }
    return false;
  }

  it('cláusula: no vende si deja al usuario bajo el mínimo del plantel (y vende con plantel normal)', () => {
    const { g, u } = setup(54);
    while (u.squad.length < PLAYERS.minSquad + 2) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 40, age: 25, tier: u.tier, squad: u.squad }));
    const a = u.squad.find((p) => p.pos === 'DEL') as Player;
    expect(clauseSale(g, u, a)).toBe(true);
    // Ahora en el mínimo exacto: no se vende nadie por cláusula.
    while (u.squad.length > PLAYERS.minSquad) u.squad.splice(u.squad.findIndex((p) => p.pos !== 'POR' && p !== a && !p.isIdol), 1);
    const b = u.squad.find((p) => p.pos === 'MED') as Player;
    u.squad.length === PLAYERS.minSquad || expect.fail('plantel no quedó en el mínimo');
    g.decisions = [];
    expect(clauseSale(g, u, b)).toBe(false);
    expect(u.squad.length).toBe(PLAYERS.minSquad);
  });

  it('cláusula: no vende al único arquero del plantel', () => {
    const { g, u } = setup(55);
    for (const extra of u.squad.filter((p) => p.pos === 'POR').slice(1)) u.squad.splice(u.squad.indexOf(extra), 1);
    while (u.squad.length < PLAYERS.minSquad + 4) u.squad.push(makePlayer(g, { pos: 'DEF', ovr: 40, age: 25, tier: u.tier, squad: u.squad }));
    const gk = u.squad.find((p) => p.pos === 'POR') as Player;
    expect(clauseSale(g, u, gk)).toBe(false);
    expect(u.squad).toContain(gk);
  });

  it('compradores IA con plantel lleno (o sin margen FFP) no compran', () => {
    const { g, u } = setup(56);
    for (const c of Object.values(g.clubs)) {
      if (c.isUser) continue;
      while (c.squad.length < PLAYERS.maxSquad) c.squad.push(makePlayer(g, { pos: 'DEF', ovr: 40, age: 25, tier: c.tier, squad: c.squad }));
    }
    const p = u.squad.find((x) => x.pos === 'DEL') as Player;
    expect(clauseSale(g, u, p)).toBe(false);
    expect(g.decisions.some((d) => d.kind === 'bid')).toBe(false);
  });
});

describe('3.5 manager.patience en todos los cambios de confianza', () => {
  it('applyManagerConfidence: multiplica solo los deltas negativos, sin patience rige 1 y respeta 0–100', () => {
    const m = { confidence: 60, patience: 1.35 as number | undefined };
    expect(applyManagerConfidence(m, -10)).toBeCloseTo(-13.5, 6);
    expect(m.confidence).toBeCloseTo(46.5, 6);
    applyManagerConfidence(m, 10);
    expect(m.confidence).toBeCloseTo(56.5, 6);
    const n = { confidence: 60, patience: undefined as number | undefined };
    applyManagerConfidence(n, -10);
    expect(n.confidence).toBe(50);
    applyManagerConfidence(n, -999);
    expect(n.confidence).toBe(0);
    applyManagerConfidence(n, 999);
    expect(n.confidence).toBe(100);
  });

  it('un veto, un cambio de estilo y negar el permiso al DT respetan su paciencia', () => {
    const { g, u } = setup(61);
    u.manager.patience = 2;
    u.manager.confidence = 80;
    const d = addProposal(g, u);
    resolveDecision(g, d.id, 'veto');
    expect(u.manager.confidence).toBe(80 + MANAGER.vetoConfidence * 2);
    u.manager.confidence = 80;
    // El estilo actual no cambia: pedir otro.
    const other = (['Posesión', 'Mixto', 'Directo'] as const).find((s) => s !== u.manager.style) as 'Mixto';
    requestStyleChange(g, other);
    expect(u.manager.confidence).toBe(80 + MANAGER.styleChangeConfidence * 2);
  });

  it('ningún módulo del motor (salvo util) escribe la confianza del DT con un delta crudo', () => {
    const dir = new URL('../engine/', import.meta.url);
    const bad: string[] = [];
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.ts') || f === 'util.ts') continue;
      const src = readFileSync(new URL(f, dir), 'utf8');
      // Los aumentos (aprobar un pedido, blindar, cumplir la promesa) no escalan con la paciencia: se permiten crudos.
      const raw = src.split('\n').filter((l) => /confidence\s*=\s*(clamp|Math\.(min|max))\(|confidence\s*[+-]=/.test(l) && !/approveConfidence|shieldConfidence|promiseKeptConfidence/.test(l));
      if (raw.length > 0) bad.push(`${f}: ${raw.join(' | ')}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('3.6 Consecuencias UI = motor', () => {
  function bidFor(g: Game, u: Club, p: Player): Extract<Decision, { kind: 'bid' }> {
    const buyer = Object.values(g.clubs).find((c) => !c.isUser && c.tier === u.tier) as Club;
    return addDecision(g, {
      kind: 'bid',
      bid: { clubId: buyer.id, playerId: p.id, amount: 100_000 },
      title: 'Oferta',
      body: 'x',
      options: [
        { id: 'accept', label: 'Aceptar', consequence: '' },
        { id: 'reject', label: 'Rechazar', consequence: '' },
      ],
      defaultOption: 'reject',
      expires: g.week + 1,
    }) as Extract<Decision, { kind: 'bid' }>;
  }

  it('aceptar la oferta por un titular que no quería irse baja la confianza del DT (y el texto lo dice)', () => {
    const { g, u } = setup(71);
    u.manager.patience = 1;
    const starter = plannedXI(u).find((x) => x.player && x.player.pos !== 'POR')?.player as Player;
    starter.wantsOut = false;
    starter.transferListed = false;
    u.manager.confidence = 70;
    const d = bidFor(g, u, starter);
    const txt = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'accept')?.reaction ?? '';
    expect(txt).toContain(`−${TRANSFERS.starterSaleConfidenceHit}`);
    resolveDecision(g, d.id, 'accept');
    expect(u.manager.confidence).toBe(70 - TRANSFERS.starterSaleConfidenceHit);
  });

  it('sin golpe si quería irse, si ya estaba en venta o si es suplente (y el texto no promete uno)', () => {
    for (const mode of ['wantsOut', 'listed', 'bench'] as const) {
      const { g, u } = setup(72);
      u.manager.patience = 1;
      const xi = new Set(plannedXI(u).map((x) => x.player?.id));
      const p = (mode === 'bench' ? u.squad.find((x) => !xi.has(x.id) && x.pos !== 'POR') : plannedXI(u).find((x) => x.player && x.player.pos !== 'POR')?.player) as Player;
      p.wantsOut = mode === 'wantsOut';
      p.transferListed = mode === 'listed';
      u.manager.confidence = 70;
      const d = bidFor(g, u, p);
      const txt = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'accept')?.reaction ?? '';
      expect(txt, mode).not.toContain('al DT no le gusta');
      resolveDecision(g, d.id, 'accept');
      expect(u.manager.confidence, mode).toBe(70);
    }
  });

  it('naming: aceptar baja la aprobación en ECONOMY.namingApprovalHit (como dice el texto); rechazar no', () => {
    for (const option of ['accept', 'reject'] as const) {
      const { g, u } = setup(73);
      u.approval = 60;
      const d = addDecision(g, {
        kind: 'naming',
        offer: { name: 'Acme', kind: 'naming', annual: 1_000_000, yearsLeft: 5, bonus: 0, target: null },
        title: 'Naming',
        body: 'x',
        options: [
          { id: 'accept', label: 'Aceptar', consequence: '' },
          { id: 'reject', label: 'Rechazar', consequence: '' },
        ],
        defaultOption: 'accept',
        expires: 4,
      });
      const txt = getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'accept')?.reaction ?? '';
      expect(txt).toContain(`−${ECONOMY.namingApprovalHit}`);
      resolveDecision(g, d.id, option);
      expect(u.approval).toBe(option === 'accept' ? 60 - ECONOMY.namingApprovalHit : 60);
    }
  });
});
