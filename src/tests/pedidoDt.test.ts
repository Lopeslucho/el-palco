/**
 * Pedido del DT: claridad de la tarjeta (rótulos que salen del motor) y sugerencia acotada de salidas
 * (máx. 1 por ventana, solo con motivo real, las opciones solo marcan, confianza y partidas viejas).
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  EXIT_SUGGESTION,
  MANAGER,
  SQUAD,
  advanceWeek,
  createCareer,
  exitOccupancy,
  getDecisionConsequences,
  getExitSuggestionCandidate,
  getLoanOutStatus,
  getProposalCostBreakdown,
  loanOutPlayer,
  loansOut,
  makePlayer,
  migrateGame,
  proposalHeadline,
  proposalKindLabel,
  proposalOptions,
  resolveDecision,
  suggestExit,
  userClub,
  wRef,
  type Decision,
  type Game,
  type Player,
  type TransferProposal,
} from '../engine';
import { BOTS, botWeek } from './bots';

type ExitDecision = Extract<Decision, { kind: 'exitSuggestion' }>;

let nextId = 950_000;

/** Suplente propio de OVR bajo, sin potencial de más y con sueldo justo (no es motivo por sí solo). */
function addBench(g: Game, opts: Partial<Pick<Player, 'age' | 'ovr' | 'pot' | 'wage'>> = {}): Player {
  const u = userClub(g);
  const p = makePlayer(g, { pos: 'MED', ovr: opts.ovr ?? 50, age: opts.age ?? 27, tier: u.tier });
  p.id = nextId++;
  p.ovr = opts.ovr ?? 50;
  p.pot = opts.pot ?? p.ovr;
  p.wage = opts.wage ?? Math.round(wRef(p.ovr) * 0.9);
  p.years = 3;
  p.isIdol = false;
  u.squad.push(p);
  return p;
}

/** Plantel sin ningún motivo: sin juveniles con potencial, sin sueldos caros y lejos del tope. */
function neutralize(g: Game, size = 20): void {
  const u = userClub(g);
  for (const p of u.squad) {
    p.pot = p.ovr;
    p.wage = Math.min(p.wage, Math.round(wRef(p.ovr)));
  }
  u.squad.sort((a, b) => b.ovr - a.ovr);
  u.squad.length = Math.min(u.squad.length, size);
  g.decisions = g.decisions.filter((d) => d.kind !== 'proposal');
}

/** Carrera en N4 (traspasos pagos), Sem 2: ventana de verano abierta, sin pedidos ni presupuesto pendientes. */
function career(seed = 31, tier: 4 | 5 = 4): Game {
  const g = createCareer({ seed, tier });
  g.week = 2;
  neutralize(g);
  return g;
}

/** Plantel largo (desde el umbral) con un suplente claramente más flojo que el resto. */
function fullSquad(g: Game): Player {
  const u = userClub(g);
  while (u.squad.length < SQUAD.longFrom - 1) addBench(g, { ovr: 52 });
  return addBench(g, { ovr: 40 });
}

const exitDecision = (g: Game): ExitDecision | undefined => g.decisions.find((d): d is ExitDecision => d.kind === 'exitSuggestion');

describe('Pedido del DT: rótulos claros', () => {
  const base: TransferProposal = { kind: 'free', player: {} as Player, fromClub: null, fee: 0, wage: 1_200, years: 2, signingBonus: 0, round: 0 };

  it('cabecera inequívoca según lo que propone el DT', () => {
    expect(proposalHeadline('loan')).toBe('El DT pide traer a préstamo a');
    expect(proposalHeadline('free')).toBe('El DT pide fichar libre a');
    expect(proposalHeadline('transfer')).toBe('El DT pide comprar a');
  });

  it("'AGENTE LIBRE + PRIMA' solo con prima > 0; con prima 0, 'AGENTE LIBRE'", () => {
    expect(proposalKindLabel({ kind: 'free', signingBonus: 0 })).toBe('Agente libre');
    expect(proposalKindLabel({ kind: 'free', signingBonus: 15_000 })).toBe('Agente libre + prima');
    expect(getProposalCostBreakdown(base)[0]?.label).toBe('Agente libre');
    expect(getProposalCostBreakdown({ ...base, signingBonus: 15_000 })[0]).toMatchObject({ label: 'Agente libre + prima', amount: 15_000 });
  });

  it('cesión: cargo £0 y el sueldo semanal real que paga el club (sin bloque «Cesión £0»)', () => {
    const loan = getProposalCostBreakdown({ ...base, kind: 'loan', fromClub: 'x', wage: 2_345 });
    expect(loan.map((f) => f.label)).toEqual(['Cargo', 'Sueldo']);
    expect(loan[0]).toMatchObject({ amount: 0, weekly: false });
    expect(loan[1]).toMatchObject({ amount: 2_345, weekly: true });
    expect(loan.some((f) => f.label === 'Cesión')).toBe(false);
  });

  it('los botones no repiten textos: la ronda va en el rótulo y vetar no duplica la reacción', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    const u = userClub(g);
    const prop: TransferProposal = { ...base, kind: 'transfer', fromClub: 'x', fee: 100_000, player: u.squad[0] as Player };
    const opts = proposalOptions(g, u, prop);
    expect(opts.map((o) => o.id)).toEqual(['approve', 'counter', 'veto']);
    expect(opts.find((o) => o.id === 'counter')?.consequence).not.toMatch(/ronda/i);
    g.decisions.push({ id: 77_777, kind: 'proposal', proposal: prop, title: 't', body: 'b', options: opts, defaultOption: 'expire', expires: 4 });
    const veto = getDecisionConsequences(g, 77_777)?.options.find((o) => o.id === 'veto');
    expect(veto?.reaction).toBe('');
  });
});

describe('Pedido del DT: sugerencia de salidas', () => {
  it('sin motivo real no hay sugerencia (0), ni en toda la ventana', () => {
    const g = career();
    expect(getExitSuggestionCandidate(g)).toBeNull();
    expect(suggestExit(g)).toBeNull();
    expect(g.decisions.some((d) => d.kind === 'exitSuggestion')).toBe(false);
    // Fuera de ventana tampoco, aunque haya motivo.
    const closed = career();
    fullSquad(closed);
    closed.week = 10;
    expect(suggestExit(closed)).toBeNull();
  });

  it('plantel cerca del tope: sugiere al suplente más flojo y como máximo 1 por ventana', () => {
    const g = career();
    const weakest = fullSquad(g);
    const d = suggestExit(g) as ExitDecision;
    expect(d).not.toBeNull();
    expect(d.reason).toBe('plantelLleno');
    expect(d.playerId).toBe(weakest.id);
    expect(d.route).toBe('transfer');
    expect(d.options.map((o) => o.id)).toEqual(['list', 'cut', 'use', 'keep']);
    expect(d.expires).toBe(CALENDAR.windows[0][1]);
    // Con la sugerencia pendiente, y después de resolverla, no llega otra en la misma ventana.
    expect(suggestExit(g)).toBeNull();
    resolveDecision(g, d.id, 'list');
    expect(suggestExit(g)).toBeNull();
    g.week = 3;
    expect(suggestExit(g)).toBeNull();
    // La ventana de invierno tiene su propio cupo.
    g.week = CALENDAR.windows[1][0] + 1;
    expect(suggestExit(g)).not.toBeNull();
    expect(EXIT_SUGGESTION.perWindow).toBe(1);
  });

  it('en una temporada simulada nunca hay más de 1 sugerencia por ventana', () => {
    const g = createCareer({ seed: 7 });
    const perWindow = new Map<string, Set<number>>();
    const s = g.season;
    while (!g.gameOver && g.season === s && !g.closing) {
      for (const d of g.decisions) {
        if (d.kind !== 'exitSuggestion') continue;
        const w = CALENDAR.windows.findIndex(([a, b]) => g.week >= a && g.week <= b);
        expect(w).toBeGreaterThanOrEqual(0);
        const key = `${g.season}-${w}`;
        perWindow.set(key, (perWindow.get(key) ?? new Set()).add(d.id));
      }
      botWeek(g, BOTS.fair);
    }
    for (const ids of perWindow.values()) expect(ids.size).toBeLessThanOrEqual(1);
    // No es vacuo: con esta semilla el DT sugiere salidas (juveniles sin minutos o plantel lleno).
    expect(perWindow.size).toBeGreaterThan(0);
  });

  it('juvenil con potencial sin minutos: sugiere buscarle una cesión', () => {
    const g = career();
    const kid = addBench(g, { age: 19, ovr: 44, pot: 60 });
    const c = getExitSuggestionCandidate(g);
    expect(c?.reason).toBe('juvenilSinMinutos');
    expect(c?.route).toBe('loan');
    expect(c?.player.id).toBe(kid.id);
    const d = suggestExit(g) as ExitDecision;
    expect(d.options.map((o) => o.id)).toEqual(['loan', 'cut', 'use', 'keep']);
  });

  it('suplente caro fuera del XI: sugiere ponerlo en transferibles', () => {
    const g = career();
    const pricey = addBench(g, { age: 29, ovr: 50, wage: Math.round(wRef(50) * 1.6) });
    const c = getExitSuggestionCandidate(g);
    expect(c).toMatchObject({ reason: 'suplenteCaro', route: 'transfer' });
    expect(c?.player.id).toBe(pricey.id);
  });

  it('nunca propone a un titular, a un ídolo ni a alguien ya marcado', () => {
    const g = career();
    const pricey = addBench(g, { age: 29, ovr: 50, wage: Math.round(wRef(50) * 1.6) });
    pricey.isIdol = true;
    expect(getExitSuggestionCandidate(g)).toBeNull();
    pricey.isIdol = false;
    pricey.transferListed = true;
    expect(getExitSuggestionCandidate(g)).toBeNull();
    pricey.transferListed = false;
    pricey.loanListed = true;
    expect(getExitSuggestionCandidate(g)).toBeNull();
    // Un titular caro no es «suplente caro».
    const g2 = career();
    const star = userClub(g2).squad[0] as Player;
    star.wage = Math.round(wRef(star.ovr) * 2);
    expect(getExitSuggestionCandidate(g2)).toBeNull();
  });

  it('las opciones solo marcan: no venden ni ceden, ni mueven la caja', () => {
    const g = career();
    const weakest = fullSquad(g);
    const u = userClub(g);
    const before = { balance: u.balance, squad: u.squad.length, out: loansOut(u).length };
    const d = suggestExit(g) as ExitDecision;
    resolveDecision(g, d.id, 'list');
    expect(weakest.transferListed).toBe(true);
    expect(u.squad.some((p) => p.id === weakest.id)).toBe(true);
    expect({ balance: u.balance, squad: u.squad.length, out: loansOut(u).length }).toEqual(before);

    const y = career();
    const kid = addBench(y, { age: 19, ovr: 44, pot: 60 });
    const yu = userClub(y);
    const yBefore = { balance: yu.balance, squad: yu.squad.length, out: loansOut(yu).length };
    const yd = suggestExit(y) as ExitDecision;
    resolveDecision(y, yd.id, 'loan');
    expect(kid.loanListed).toBe(true);
    expect(yu.squad.some((p) => p.id === kid.id)).toBe(true);
    expect({ balance: yu.balance, squad: yu.squad.length, out: loansOut(yu).length }).toEqual(yBefore);
    // La cesión real sigue pasando por el flujo existente (ficha → Ceder), que limpia la marca.
    expect(getLoanOutStatus(y, kid.id).block).toBeNull();
    expect(loanOutPlayer(y, kid.id).ok).toBe(true);
    expect(kid.loanListed).toBeUndefined();
  });

  it('mantener: confianza −leve solo si el descarte era necesario (plantel largo)', () => {
    const g = career();
    fullSquad(g);
    expect(exitOccupancy(g)).toBe(SQUAD.longFrom);
    const conf = userClub(g).manager.confidence;
    const d = suggestExit(g) as ExitDecision;
    expect(getDecisionConsequences(g, d.id)?.options.find((o) => o.id === 'keep')?.reaction).toMatch(/no le gusta/);
    resolveDecision(g, d.id, 'keep');
    expect(userClub(g).manager.confidence).toBe(conf + EXIT_SUGGESTION.keepConfidence);
    expect(EXIT_SUGGESTION.keepConfidence).toBeLessThan(0);
    expect(EXIT_SUGGESTION.keepConfidence).toBeGreaterThan(MANAGER.vetoConfidence - 1);

    // Juvenil (plantel lejos del tope): mantenerlo no molesta al DT.
    const y = career();
    addBench(y, { age: 19, ovr: 44, pot: 60 });
    const yConf = userClub(y).manager.confidence;
    resolveDecision(y, (suggestExit(y) as ExitDecision).id, 'keep');
    expect(userClub(y).manager.confidence).toBe(yConf);

    // Si vence sin respuesta, no pasa nada.
    const e = career();
    fullSquad(e);
    const ed = suggestExit(e) as ExitDecision;
    e.week = ed.expires;
    advanceWeek(e, { auto: true });
    expect(exitDecision(e)).toBeUndefined();
    expect(userClub(e).squad.every((p) => !p.transferListed && !p.loanListed)).toBe(true);
  });

  it('no cuenta como pedido de fichaje ni toca el presupuesto de la ventana; es determinística y no mueve el RNG', () => {
    const g = career();
    fullSquad(g);
    const u = userClub(g);
    const budget = { transfer: u.transferBudget, wage: u.wageBudget };
    const rng = JSON.stringify(g.rng);
    const twin = JSON.parse(JSON.stringify(g)) as Game;
    const d = suggestExit(g) as ExitDecision;
    const t = suggestExit(twin) as ExitDecision;
    expect(t.playerId).toBe(d.playerId);
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect({ transfer: u.transferBudget, wage: u.wageBudget }).toEqual(budget);
    expect(g.decisions.filter((x) => x.kind === 'proposal')).toHaveLength(0);
    expect(exitOccupancy(g)).toBe(u.squad.length);
  });

  it('una partida guardada vieja (sin los campos nuevos) carga con migrateGame y la sugerencia funciona', () => {
    const g = career();
    const raw = JSON.parse(JSON.stringify(g)) as Game;
    for (const c of Object.values(raw.clubs)) {
      delete (c as { exitSuggestions?: unknown }).exitSuggestions;
      for (const p of c.squad) delete (p as { loanListed?: unknown }).loanListed;
    }
    const m = migrateGame(raw);
    expect(userClub(m).exitSuggestions).toBeUndefined();
    fullSquad(m);
    expect(suggestExit(m)).not.toBeNull();
    expect(userClub(m).exitSuggestions).toMatchObject({ season: m.season, window: 0, count: 1 });

    // Valores inválidos o una sugerencia de un jugador que ya no está se descartan al cargar.
    const bad = JSON.parse(JSON.stringify(m)) as Game;
    (userClub(bad) as { exitSuggestions?: unknown }).exitSuggestions = { season: 'x' };
    const d = exitDecision(bad) as ExitDecision;
    const u = userClub(bad);
    u.squad = u.squad.filter((p) => p.id !== d.playerId);
    const mb = migrateGame(bad);
    expect(userClub(mb).exitSuggestions).toBeUndefined();
    expect(exitDecision(mb)).toBeUndefined();
    // Idempotente sobre una partida actual.
    const again = JSON.stringify(migrateGame(JSON.parse(JSON.stringify(m)) as Game));
    expect(JSON.stringify(migrateGame(JSON.parse(again) as Game))).toBe(again);
  });
});
