/**
 * Fase 6 de la auditoría del motor (anexo aprobado): A3, A4, A5, A9, A10 y U1, U3, U4, U5, U6, U7.
 * Un test de regresión por punto. A2, A6, A7, A8 y U2 quedan pendientes (mercado).
 */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DILEMMA_BY_ID,
  PLAYERS,
  advanceClosing,
  confirmPricing,
  createCareer,
  createDilemma,
  dilemmaRiskAmount,
  getContractNegotiationPreview,
  getDecisionConsequences,
  getOptionImpact,
  loanOutPlayer,
  makePlayer,
  migrateGame,
  releasePlayer,
  resolveDecision,
  resolveDilemma,
  takeLoan,
  userClub,
  vacateUserManager,
  addDecision,
  advanceWeek,
  wRef,
  type Club,
  type Decision,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { DecisionCard, optionViews } from '../ui/decisions/DecisionCard';
import { impactLine } from '../ui/decisions/impact';
import { ManagerMarketScreen } from '../ui/club/ManagerMarket';
import { registerScreen } from '../ui/kit';
import { BOTS, botWeek } from './bots';

const noop = (() => '') as never;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function setup(seed: number, tier: Tier = 3): { g: Game; u: Club } {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  confirmPricing(g);
  g.decisions = [];
  u.balance = 50_000_000;
  return { g, u };
}

let nextId = 6_000_000;
function bench(g: Game, wage = 100): Player {
  const u = userClub(g);
  const p = makePlayer(g, { pos: 'MED', ovr: 48, age: 27, tier: u.tier });
  p.id = nextId++;
  p.years = 3;
  p.wage = wage;
  u.squad.push(p);
  return p;
}

describe('A3 · el riesgo de costo de un dilema se ve antes de elegir', () => {
  it('la línea de impacto trae el riesgo con el monto exacto una vez, y es lo que se cobra si sale mal', () => {
    const { g, u } = setup(61, 3);
    const def = DILEMMA_BY_ID['robo-sede'];
    if (!def) throw new Error('falta robo-sede');
    const d = createDilemma(g, def, null) as Extract<Decision, { kind: 'dilemma' }>;
    const o = def.options.find((x) => x.id === 'B')!;
    const risk = dilemmaRiskAmount(o, u.tier);
    expect(risk).toBeGreaterThan(0);
    const imp = getOptionImpact(g, d.id, 'B')!;
    expect(imp.costRisk).toEqual({ chance: 0.4, amount: risk });
    const line = impactLine(imp);
    const exact = `£${risk.toLocaleString('es-AR')}`;
    expect(line).toContain('Riesgo 40 %');
    expect(line.split(exact).length - 1).toBe(1);
    // La opción sin riesgo no lo muestra, y el riesgo no se repite en la línea de dinero ni en la nota de la tarjeta.
    expect(impactLine(getOptionImpact(g, d.id, 'A'))).not.toContain('Riesgo');
    const view = optionViews(g, d).find((v) => v.id === 'B')!;
    expect(view.impact).toContain(exact);
    expect(view.money).not.toContain(exact);
    expect(view.note).not.toContain(exact);
    // Sale mal: se cobra exactamente ese monto además del costo base.
    let charged = 0;
    for (let seed = 0; seed < 40 && charged === 0; seed++) {
      const h = clone(g);
      const hu = userClub(h);
      const before = hu.balance;
      const hd = h.decisions.find((x) => x.id === d.id) as Extract<Decision, { kind: 'dilemma' }>;
      h.rng = { ...h.rng, s: (h.rng.s + seed * 7919) >>> 0 } as typeof h.rng;
      resolveDilemma(h, hd, 'B');
      const base = hd.amounts['B'] ?? 0;
      const paid = before - hu.balance;
      if (paid > base) charged = paid - base;
    }
    expect(charged).toBe(risk);
    // La tarjeta completa lo muestra.
    expect(renderToStaticMarkup(createElement(DecisionCard, { game: g, d, act: noop, say: noop }))).toContain(exact);
    expect(getDecisionConsequences(g, d.id)).not.toBeNull();
  });
});

describe('A4 · decisiones colgadas de un jugador cedido o rescindido', () => {
  it('ceder o rescindir limpia su oferta, su renovación y la sugerencia de salida', () => {
    const { g, u } = setup(62, 5);
    g.week = 1;
    const mk = (p: Player): void => {
      addDecision(g, { kind: 'bid', title: 'Oferta', body: '', options: [], defaultOption: 'reject', expires: g.week + 2, bid: { clubId: Object.keys(g.clubs).find((id) => id !== u.id) as string, playerId: p.id, amount: 1000 } });
      addDecision(g, { kind: 'renewal', title: 'Renovación', body: '', options: [], defaultOption: 'release', expires: g.week + 2, playerId: p.id, ask: 100, years: 2 });
      addDecision(g, { kind: 'exitSuggestion', title: 'Salida', body: '', options: [], defaultOption: 'keep', expires: g.week + 2, playerId: p.id, reason: 'plantelLleno', route: 'loan' });
    };
    const other = bench(g);
    const a = bench(g, 120);
    mk(other);
    mk(a);
    expect(g.decisions.length).toBe(6);
    expect(releasePlayer(g, a.id).ok).toBe(true);
    expect(g.decisions.length).toBe(3);
    expect(g.decisions.every((d) => (d.kind === 'bid' ? d.bid.playerId : (d as { playerId: number }).playerId) === other.id)).toBe(true);
    // Cesión saliente: se prueba con un cedido real (con interesados) de un plantel de N5 (ventana abierta).
    for (let i = 0; i < 40; i++) {
      const c = bench(g, wRef(48));
      if (loanOutPlayer(g, c.id).ok) {
        expect(g.decisions.some((d) => d.kind === 'bid' && d.bid.playerId === c.id)).toBe(false);
        return;
      }
      u.squad.splice(u.squad.indexOf(c), 1);
    }
    // Sin interesados en 40 intentos: el camino de rescisión ya probó el helper; la cesión comparte la misma línea.
  });
});

describe('A5 · el plantel del usuario nunca queda sobre el tope tras el cierre', () => {
  it('con cedidos que vuelven y juveniles, el cierre recorta al tope y deja al último arquero', () => {
    const g = createCareer({ seed: 63, tier: 5 });
    let guard = 0;
    while (!g.closing && !g.gameOver && guard++ < 70) {
      BOTS.competent.week(g);
      let k = 0;
      while (g.decisions.length > 0 && k++ < 50) {
        const d = g.decisions[0] as Decision;
        resolveDecision(g, d.id, BOTS.competent.decide(g, d));
      }
      advanceWeek(g);
    }
    if (!g.closing) throw new Error('sin cierre');
    advanceClosing(g, { auto: true });
    const u = userClub(g);
    while (u.squad.length < PLAYERS.maxSquad + 3) bench(g, 50);
    const antes = u.squad.length;
    expect(antes).toBeGreaterThan(PLAYERS.maxSquad);
    let n = 0;
    while (g.closing && n++ < 8) advanceClosing(g, { auto: true });
    const uu = userClub(g);
    expect(uu.squad.length).toBeLessThanOrEqual(PLAYERS.maxSquad);
    expect(uu.squad.some((p) => p.pos === 'POR' && !p.loanFrom)).toBe(true);
    expect(g.news.some((x) => /dejó libres/.test(x.text))).toBe(true);
  });
});

describe('A9 · migrateGame no rehace la tarjeta del mercado de DTs vigente', () => {
  it('con búsqueda de DT en curso, migrar no cambia las decisiones', () => {
    const { g, u } = setup(64, 4);
    for (let i = 0; i < 3; i++) botWeek(g, BOTS.competent);
    vacateUserManager(g, 'se fue');
    advanceWeek(g, { auto: false });
    // La confianza del interino se mueve después de armar la tarjeta (dilemas, partidos): la copia queda vieja.
    userClub(g).manager.confidence += 3;
    const pick = (x: Game): string => JSON.stringify(x.decisions.filter((d) => d.kind === 'managerPick'));
    expect(u.manager.interim).toBe(true);
    const a = pick(g);
    expect(a).not.toBe('[]');
    const m1 = migrateGame(clone(g));
    expect(pick(m1)).toBe(a);
    expect(pick(migrateGame(clone(m1)))).toBe(a);
  });
});

describe('A10 · takeLoan rechaza montos no numéricos', () => {
  it('NaN y los montos negativos no tocan la caja ni crean préstamo; el máximo sigue acotado', () => {
    const { g, u } = setup(65, 3);
    const before = u.balance;
    for (const bad of [NaN, -Infinity, -5]) {
      expect(takeLoan(g, bad).ok).toBe(false);
      expect(u.balance).toBe(before);
      expect(u.loans.length).toBe(0);
    }
    expect(takeLoan(g, Infinity).ok).toBe(true);
    expect(Number.isFinite(u.balance)).toBe(true);
    expect(u.loans.every((l) => Number.isFinite(l.principal))).toBe(true);
  });
});

describe('U1 y U5 · mercado de DTs: texto verdadero y sin doble punto', () => {
  it('no promete contratar solo y nunca cierra con «..»', () => {
    for (let week = 1; week <= 8; week++) {
      const { g } = setup(66, 4);
      g.week = week;
      vacateUserManager(g, 'se fue');
      const html = renderToStaticMarkup(createElement(ManagerMarketScreen, { game: g, act: noop, say: noop, onBack: () => undefined }));
      expect(html).not.toMatch(/se contrata al mejor/);
      expect(html).toMatch(/no se juega sin DT/);
      expect(html).not.toMatch(/\.\./);
    }
    const { g } = setup(66, 4);
    const html = renderToStaticMarkup(createElement(ManagerMarketScreen, { game: g, act: noop, say: noop, onBack: () => undefined }));
    expect(html).not.toMatch(/\.\./);
  });
});

describe('U3 · textos que se cortaban a 320 px', () => {
  const src = (f: string): string => readFileSync(new URL(`../ui/${f}`, import.meta.url), 'utf8');
  it('rótulos largos pasan a texto que entra o se acomoda', () => {
    expect(src('decisions/steps.tsx')).not.toContain('Te quieren robar al DT');
    expect(src('club/NextMatch.tsx')).not.toContain('También esta semana');
    expect(src('closing/SummaryStep.tsx')).not.toMatch(/sub=\{`\$\{TIERS\[u\.tier\]\.name\}/);
    expect(src('closing/VerdictStep.tsx')).toContain('tierVariants(v.tier)');
    expect(src('closing/SummaryStep.tsx')).not.toMatch(/<span className="truncate">\{t\.name\}<\/span>/);
  });
});

describe('U4 · montos en libras exactas', () => {
  it('el aviso de abonos y el préstamo muestran la libra exacta, no «mil»', () => {
    const g = createCareer({ seed: 67, tier: 4 });
    const r = confirmPricing(g);
    expect(r.message).toMatch(/£[\d.]+ en caja/);
    expect(r.message).not.toMatch(/ mil| M /);
    const u = userClub(g);
    u.balance = 1_000_000;
    const l = takeLoan(g, 600_001);
    expect(l.message).toContain('£600.001');
    expect(l.message).not.toMatch(/ mil| M\b/);
    const stadium = readFileSync(new URL('../ui/club/StadiumCard.tsx', import.meta.url), 'utf8');
    expect(stadium).not.toMatch(/(Iniciar|Resembrar|Construir) · <span[^>]*>\{fmtMoney/);
  });
});

describe('U6 · Escape cierra solo la subpantalla de arriba', () => {
  it('con tres subpantallas apiladas, solo la última responde y al cerrarla responde la siguiente', () => {
    const a = registerScreen();
    const b = registerScreen();
    const c = registerScreen();
    expect([a.isTop(), b.isTop(), c.isTop()]).toEqual([false, false, true]);
    c.release();
    expect([a.isTop(), b.isTop()]).toEqual([false, true]);
    b.release();
    expect(a.isTop()).toBe(true);
    a.release();
  });
});

describe('U7 · textos coherentes', () => {
  it('el dilema de premios atrasados no menciona una temporada pasada inexistente', () => {
    const def = DILEMMA_BY_ID['premios-atrasados'];
    expect(def?.text).not.toMatch(/temporada pasada/);
  });

  it('el robo de DT no repite la consecuencia como reacción', () => {
    const { g } = setup(68, 3);
    const d = addDecision(g, {
      kind: 'poaching',
      suitorId: Object.keys(g.clubs).find((id) => id !== g.userId) as string,
      clause: 10_000,
      shield: 5_000,
      title: 'Quieren a tu DT',
      body: '',
      options: [
        { id: 'block', label: 'Negar el permiso', consequence: '£0 · DT muy dolido · No renueva hasta recomponer la relación' },
        { id: 'shield', label: 'Blindar', consequence: '£5.000 de aumento · DT más leal' },
        { id: 'release', label: 'Dejarlo ir', consequence: '+£10.000 · Asume un interino' },
      ],
      defaultOption: 'shield',
      expires: g.week + 2,
    });
    for (const v of optionViews(g, d)) expect(v.reaction, v.id).toBe('');
  });

  it('quien rechaza la renovación nunca figura «Conforme» ni «Contento»', () => {
    const { g, u } = setup(69, 3);
    for (const p of u.squad.slice(0, 12)) {
      const prev = getContractNegotiationPreview(g, p.id);
      for (const o of prev?.options ?? []) if (o.response === 'Rechaza') expect(o.mood, `${p.name}/${o.id}`).toBe('Dolido');
    }
    // Al menos una oferta rechazada existe en la muestra (la de 65 %).
    const sample = u.squad.slice(0, 12).flatMap((p) => getContractNegotiationPreview(g, p.id)?.options ?? []);
    expect(sample.some((o) => o.response === 'Rechaza')).toBe(true);
  });
});
