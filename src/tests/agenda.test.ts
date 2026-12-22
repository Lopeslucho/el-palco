/**
 * Las 4 mejoras · agenda semanal del presidente (`agenda.ts`, `AGENDA`): 3 acciones por semana (1–42), una o ninguna,
 * sin repetir por 4 semanas, con apuestas que se resuelven al jugarse el partido. Nunca consume `g.rng`.
 */
import { describe, expect, it } from 'vitest';
import {
  AGENDA,
  AGENDA_ACTIONS,
  TIERS,
  advanceWeek,
  confirmPricing,
  createCareer,
  doAgenda,
  getAgenda,
  getUrgentDecisions,
  migrateGame,
  userClub,
  xiMorale,
  bestXI,
  type AgendaId,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

const rng = (g: Game): string => JSON.stringify(g.rng);
/** Carrera avanzada (con el bot competente) hasta la semana `w`. */
const at = (seed: number, tier: Tier, w: number): Game => {
  const g = createCareer({ seed, tier });
  confirmPricing(g);
  while (g.week < w && !g.gameOver) botWeek(g, BOTS.competent);
  return g;
};
/** Pone `id` en la oferta de la semana (para probar cada acción sin depender del sorteo). */
const offer = (g: Game, ...ids: AgendaId[]): void => {
  g.soul.agenda = { season: g.season, week: g.week, offer: ids, used: g.soul.agenda?.used ?? {} };
};
const squadMorale = (g: Game): number => xiMorale(bestXI(userClub(g)));
const setMorale = (g: Game, m: number): void => {
  for (const p of userClub(g).squad) {
    p.morale = m;
    p.underpaid = false;
  }
};

/** Texto de cara al jugador: sin frases cortadas, variables sin reemplazar ni montos sin separador de miles. */
const clean = (t: string): void => {
  expect(t, t).not.toMatch(/undefined|NaN|null|\{|\}|\[object/);
  expect(t, t).not.toMatch(/£\s?\d{4,}|\d{5,}|\d\.\d{4,}/);
  expect(t.trim(), t).toBe(t);
  expect(t, t).not.toMatch(/[,:;(]$/);
};

describe('Agenda del presidente · reglas', () => {
  it('3 acciones distintas de la Sem 1 a la 42, ninguna después; el selector es puro y nada toca g.rng', () => {
    const g = createCareer({ seed: 1, tier: 4 });
    confirmPricing(g);
    let weeks = 0;
    while (g.season === 1 && !g.gameOver && !g.closing) {
      const snap = JSON.stringify(g);
      const v = getAgenda(g);
      expect(JSON.stringify(g)).toBe(snap);
      if (g.week <= AGENDA.lastWeek) {
        expect(v.options.length, `semana ${g.week}`).toBe(AGENDA.perWeek);
        expect(new Set(v.options.map((o) => o.id)).size).toBe(AGENDA.perWeek);
        // La oferta de la semana no cambia aunque cambie el estado.
        userClub(g).manager.confidence = (g.week * 13) % 100;
        expect(getAgenda(g).options.map((o) => o.id)).toEqual(v.options.map((o) => o.id));
        weeks++;
      } else expect(v.options).toEqual([]);
      botWeek(g, BOTS.competent);
    }
    expect(weeks).toBe(AGENDA.lastWeek);
  });

  it('es opcional: no es un pendiente, no frena el avance y sin usarla la partida es byte a byte la de siempre', () => {
    const a = at(2, 3, 8);
    const before = getUrgentDecisions(a).length;
    getAgenda(a);
    expect(getUrgentDecisions(a).length).toBe(before);
    const week = a.week;
    expect(advanceWeek(a).blocked).toBeUndefined();
    expect(a.week).toBe(week + 1);
    // Hacer una acción no mueve el azar principal.
    const g = at(2, 3, 8);
    const r = rng(g);
    const o = getAgenda(g).options.find((x) => x.available)!;
    expect(doAgenda(g, o.id).ok).toBe(true);
    expect(rng(g)).toBe(r);
  });

  it('una por semana y solo de las ofrecidas; la siguiente semana vuelve a estar', () => {
    const g = at(3, 4, 7);
    const v = getAgenda(g);
    const [first, second] = v.options.filter((o) => o.available);
    const outside = AGENDA_ACTIONS.find((a) => !v.options.some((o) => o.id === a.id))!;
    expect(doAgenda(g, outside.id).ok).toBe(false);
    expect(doAgenda(g, first!.id).ok).toBe(true);
    const snap = JSON.stringify(g);
    expect(doAgenda(g, second!.id).ok).toBe(false);
    expect(doAgenda(g, first!.id).ok).toBe(false);
    expect(JSON.stringify(g)).toBe(snap);
    const done = getAgenda(g);
    expect(done.available).toBe(false);
    expect(done.done?.id).toBe(first!.id);
    expect(done.done?.text.length).toBeGreaterThan(10);
    botWeek(g, BOTS.competent);
    expect(getAgenda(g).done).toBeNull();
    expect(getAgenda(g).options.some((o) => o.available)).toBe(true);
  });

  it('una acción hecha no vuelve a ofrecerse por 4 semanas', () => {
    for (const seed of [1, 4]) {
      const g = createCareer({ seed, tier: 5 });
      confirmPricing(g);
      const last = new Map<AgendaId, number>();
      let done = 0;
      for (let i = 0; i < 100 && !g.gameOver; i++) {
        const now = g.season * 52 + g.week;
        const v = getAgenda(g);
        for (const o of v.options) if (last.has(o.id)) expect(now - last.get(o.id)!).toBeGreaterThan(AGENDA.cooldown);
        const o = v.options.find((x) => x.available);
        if (o) {
          expect(doAgenda(g, o.id).ok).toBe(true);
          last.set(o.id, now);
          done++;
        }
        botWeek(g, BOTS.competent);
      }
      expect(done).toBeGreaterThan(50);
    }
  });

  it('cobra exactamente el costo cotizado (renglón agenda); sin caja, lo pago no está disponible', () => {
    const paid = AGENDA_ACTIONS.filter((a) => a.cost);
    for (const tier of [1, 3, 6] as const) {
      for (const a of paid) {
        const g = at(5, tier, 7);
        const u = userClub(g);
        u.sponsor ??= { name: 'Prueba', kind: 'fixed3', annual: 1000, yearsLeft: 2, bonus: 0, target: null };
        offer(g, a.id);
        const o = getAgenda(g).options[0]!;
        expect(o.cost).toBe(Math.round(TIERS[u.tier].annualRevenue * a.cost!));
        if (!o.available) continue; // p. ej. entradas en una semana de visitante
        const before = u.ledger.agenda ?? 0;
        const balance = u.balance;
        const sponsor = u.ledger.sponsor ?? 0;
        expect(doAgenda(g, a.id).ok).toBe(true);
        const income = (u.ledger.sponsor ?? 0) - sponsor;
        expect((u.ledger.agenda ?? 0) - before).toBe(o.cost);
        expect(balance - u.balance).toBeCloseTo(o.cost - income, 4);
      }
      const broke = at(5, tier, 7);
      userClub(broke).balance = -TIERS[tier].annualRevenue;
      for (const a of paid) {
        offer(broke, a.id);
        const o = getAgenda(broke).options[0]!;
        expect(o.available).toBe(false);
        expect(doAgenda(broke, a.id).ok).toBe(false);
      }
    }
  });

  it('el efecto depende del momento: bien elegida suma y mal elegida resta', () => {
    const run = (morale: number): number => {
      const g = at(6, 3, 7);
      setMorale(g, morale);
      offer(g, 'capitan');
      const before = squadMorale(g);
      expect(doAgenda(g, 'capitan').ok).toBe(true);
      return squadMorale(g) - before;
    };
    expect(run(45)).toBeCloseTo(AGENDA.capitan.good, 6);
    expect(run(80)).toBeCloseTo(AGENDA.capitan.bad, 6);
    expect(run(63)).toBeCloseTo(0, 6);

    const dt = (confidence: number): number => {
      const g = at(6, 3, 7);
      userClub(g).manager.confidence = confidence;
      userClub(g).manager.patience = 1;
      offer(g, 'dt');
      doAgenda(g, 'dt');
      return userClub(g).manager.confidence - confidence;
    };
    expect(dt(40)).toBe(AGENDA.dt.good);
    expect(dt(90)).toBe(AGENDA.dt.bad);
  });

  it('el ahorro de «Revisar los gastos» sale del renglón de infraestructura y nunca lo deja negativo', () => {
    const g = at(7, 3, 9);
    const u = userClub(g);
    offer(g, 'gastos');
    const infra = u.ledger.infra!;
    const balance = u.balance;
    expect(doAgenda(g, 'gastos').ok).toBe(true);
    expect(u.balance - balance).toBeCloseTo(infra - u.ledger.infra!, 4);
    expect(u.balance).toBeGreaterThan(balance);
    expect(u.ledger.infra!).toBeGreaterThanOrEqual(0);
    const h = createCareer({ seed: 7, tier: 3 });
    offer(h, 'gastos');
    expect(getAgenda(h).options[0]!.available).toBe(false);
  });
});

describe('Agenda del presidente · apuestas', () => {
  it('la nota optimista se resuelve una sola vez con el partido, con una noticia y el efecto según el resultado', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const g = at(seed, 4, 9);
      const twin = structuredClone(g);
      offer(g, 'nota');
      expect(doAgenda(g, 'nota').ok).toBe(true);
      expect(getAgenda(g).done?.pending).toBe(true);
      const news = g.news.length;
      const rep = advanceWeek(g, { auto: true });
      advanceWeek(twin, { auto: true });
      const m = rep.matches.find((x) => x.comp === 'Liga')!;
      const home = m.home === g.userId;
      const diff = (home ? m.hg - m.ag : m.ag - m.hg);
      seen.add(diff > 0 ? 'G' : diff < 0 ? 'P' : 'E');
      expect(g.soul.agenda?.pending).toBeUndefined();
      const last = getAgenda(g).last!;
      expect(last.id).toBe('nota');
      expect(g.news.slice(news - 5).filter((n) => n.text === last.text).length).toBe(1);
      expect(rep.news).toContain(last.text);
      clean(last.text);
      const out = diff > 0 ? AGENDA.nota.win : diff < 0 ? AGENDA.nota.loss : AGENDA.nota.draw;
      expect(Math.sign(userClub(g).approval - userClub(twin).approval)).toBe(Math.sign(out.approval));
      // El azar del partido es el mismo: la apuesta no lo toca.
      expect(rng(g)).toBe(rng(twin));
      const snap = userClub(g).approval;
      botWeek(g, BOTS.competent);
      expect(g.news.filter((n) => n.text === last.text).length).toBe(1);
      expect(Number.isFinite(snap)).toBe(true);
    }
    expect(seen.has('G') && seen.has('P')).toBe(true);
  });

  it('sin partido de liga en la semana no hay apuestas', () => {
    const g = createCareer({ seed: 2, tier: 4 });
    confirmPricing(g);
    for (const id of ['nota', 'informe'] as const) {
      offer(g, id);
      expect(getAgenda(g).options[0]!.available).toBe(false);
      expect(doAgenda(g, id).ok).toBe(false);
    }
  });
});

describe('Agenda del presidente · textos, memoria y partidas viejas', () => {
  it('rótulos ≤ 32, pistas ≤ 90 y resultados sin frases cortadas ni montos sin formato, en las 6 divisiones', () => {
    const covered = new Set<AgendaId>();
    for (const tier of [1, 2, 3, 4, 5, 6] as const) {
      for (const w of [1, 5, 8, 17, 30, 42]) {
        const base = at(tier, tier, w);
        for (const variant of [0, 1, 2]) {
          for (const a of AGENDA_ACTIONS) {
            const g = structuredClone(base);
            const u = userClub(g);
            u.sponsor ??= { name: 'Prueba', kind: 'fixed3', annual: 1000, yearsLeft: 2, bonus: 0, target: null };
            if (variant === 1) {
              setMorale(g, 30);
              u.manager.confidence = 20;
              u.approval = 15;
              u.form = ['P', 'P', 'P', 'P', 'P'];
              u.balance = 0;
            }
            if (variant === 2) {
              setMorale(g, 90);
              u.manager.confidence = 95;
              u.form = ['G', 'G', 'G', 'G', 'G'];
              u.balance = TIERS[u.tier].annualRevenue * 3;
              for (const p of u.squad) p.name = 'Maximiliano Fitzwilliam-Harrington';
            }
            offer(g, a.id);
            const o = getAgenda(g).options[0]!;
            expect(o.label.length, o.label).toBeLessThanOrEqual(32);
            expect(o.hint.length, o.hint).toBeLessThanOrEqual(90);
            expect(o.hint.endsWith('.'), o.hint).toBe(true);
            expect(o.effects.length).toBeGreaterThan(0);
            for (const t of [o.label, o.hint, o.risk, ...o.effects, ...o.costs]) clean(t);
            if (o.reason) clean(o.reason);
            const r = doAgenda(g, a.id);
            clean(r.message);
            if (r.ok) {
              covered.add(a.id);
              expect(r.message.endsWith('.'), r.message).toBe(true);
              for (const p of u.squad) expect(p.morale >= 0 && p.morale <= 100).toBe(true);
              expect(u.approval >= 0 && u.approval <= 100).toBe(true);
            }
          }
        }
      }
    }
    expect(covered.size).toBe(AGENDA_ACTIONS.length);
  });

  it('el periodista recuerda la jugada, sin que la agenda tape el resto de sus recuerdos', () => {
    const g = at(8, 3, 5);
    g.soul.memory = [{ season: 1, week: 4, kind: 'veto', text: 'el presidente vetó un pedido' }];
    for (let i = 0; i < 15; i++) {
      const o = getAgenda(g).options.find((x) => x.available);
      if (o) doAgenda(g, o.id);
      botWeek(g, BOTS.competent);
    }
    const mine = g.soul.memory!.filter((m) => m.kind === 'agenda');
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(AGENDA.memoryKeep);
  });

  it('una partida sin los campos nuevos sigue andando; un estado roto se descarta', () => {
    const g = at(9, 4, 12);
    delete g.soul.agenda;
    const old = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
    expect(old.soul.agenda).toBeUndefined();
    const o = getAgenda(old).options.find((x) => x.available)!;
    expect(doAgenda(old, o.id).ok).toBe(true);
    // Ida y vuelta por JSON idéntica.
    const round = migrateGame(JSON.parse(JSON.stringify(old)) as Game);
    expect(round.soul.agenda).toEqual(old.soul.agenda);
    const bad = JSON.parse(JSON.stringify(old)) as Game;
    bad.soul.agenda = { season: 1, week: 2, offer: ['x', 'dt'], used: { x: 1, dt: 'a' }, done: { id: 'x' }, pending: { id: 'x' } } as never;
    expect(migrateGame(bad).soul.agenda).toEqual({ season: 1, week: 2, offer: ['dt'], used: {} });
    bad.soul.agenda = 'roto' as never;
    expect(migrateGame(bad).soul.agenda).toBeUndefined();
  });
});
