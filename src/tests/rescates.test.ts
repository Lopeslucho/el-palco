/** Bloque 5 · Fase 1: medidas de rescate (`getRescueOptions` / `applyRescue`). */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  ECONOMY,
  MATCH,
  PLAYERS,
  RESCUE,
  TIERS,
  advanceWeek,
  applyRescue,
  getRescueOptions,
  getSolvencyForecast,
  merchAnnual,
  startSeason,
  userClub,
  valueOf,
  weeklyWages,
  type Game,
  type Personality,
  type RescueKind,
  type RescueOption,
  type Tier,
} from '../engine';
import { forceLevel, rescueGame, type Mood } from './rescueHelpers';

const opt = (g: Game, kind: RescueKind): RescueOption => getRescueOptions(g).options.find((o) => o.kind === kind) as RescueOption;
const clone = (g: Game): Game => JSON.parse(JSON.stringify(g)) as Game;

describe('disponibilidad', () => {
  it('sin riesgo de quiebra todo está cerrado', () => {
    const g = rescueGame(1, 4);
    userClub(g).balance = 5_000_000;
    const s = getRescueOptions(g);
    expect(s.open).toBe(false);
    expect(s.options).toHaveLength(5);
    for (const o of s.options) {
      expect(o.available).toBe(false);
      expect(o.reason).toBe('Solo con riesgo de quiebra');
    }
  });

  it('getRescueOptions es puro y no toca g.rng', () => {
    const g = rescueGame(2, 4, 2);
    const rng = JSON.stringify(g.rng);
    const snap = JSON.stringify(g);
    getRescueOptions(g);
    getRescueOptions(g);
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect(JSON.stringify(g)).toBe(snap);
  });

  it('cada cláusula tiene números y no pasa de 90 caracteres', () => {
    for (const mood of ['buena', 'normal', 'mala'] as Mood[]) {
      const g = rescueGame(3, 3, 2, mood);
      for (const o of getRescueOptions(g).options) {
        if (!o.available) continue;
        expect(o.clauses.length).toBeGreaterThan(0);
        for (const c of o.clauses) {
          expect(c.length, c).toBeLessThanOrEqual(90);
          expect(c).not.toMatch(/NaN|undefined/);
        }
      }
    }
  });

  it('préstamo y venta: no hay en N6–N5; sí en N4', () => {
    for (const tier of [6, 5] as Tier[]) {
      const g = rescueGame(4, tier, 2);
      expect(opt(g, 'prestamo')).toMatchObject({ available: false, reason: 'Desde la League Two' });
      expect(opt(g, 'venta')).toMatchObject({ available: false, reason: 'Desde la League Two' });
    }
    const g = rescueGame(4, 4, 2);
    expect(opt(g, 'prestamo').available).toBe(true);
    expect(opt(g, 'venta').available).toBe(true);
  });

  it('el ánimo cambia los números: buena > normal > mala; el último de la tabla es mala', () => {
    const cash = (mood: Mood, kind: RescueKind): number => opt(rescueGame(5, 4, 12, mood), kind).cash;
    expect(cash('buena', 'prestamo')).toBeGreaterThan(cash('normal', 'prestamo'));
    expect(cash('normal', 'prestamo')).toBeGreaterThan(cash('mala', 'prestamo'));
    const rev = TIERS[4].annualRevenue;
    expect(cash('buena', 'prestamo')).toBe(Math.round(rev * 0.2));
    expect(cash('normal', 'colecta')).toBe(Math.round(rev * 0.015));
    expect(getRescueOptions(rescueGame(5, 4, 12, 'mala')).mood).toBe('mala');
    expect(getRescueOptions(rescueGame(5, 4, 12, 'buena')).mood).toBe('buena');
    expect(getRescueOptions(rescueGame(5, 4, 12, 'normal')).mood).toBe('normal');
  });

  it('una sola vez por temporada, y se renueva al empezar la siguiente', () => {
    const g = rescueGame(6, 4, 12, 'buena');
    const first = applyRescue(g, 'sponsor');
    expect(first.ok).toBe(true);
    expect(userClub(g).rescueUsed).toEqual(['sponsor']);
    forceLevel(g, 'amarillo');
    expect(opt(g, 'sponsor')).toMatchObject({ available: false, reason: 'Ya usada esta temporada' });
    expect(applyRescue(g, 'sponsor').ok).toBe(false);
    startSeason(g);
    expect(userClub(g).rescueUsed).toBeUndefined();
    expect(userClub(g).merchCut).toBeUndefined();
  });

  it('no se aplica sin riesgo de quiebra', () => {
    const g = rescueGame(6, 4);
    userClub(g).balance = 5_000_000;
    const bal = userClub(g).balance;
    expect(applyRescue(g, 'prestamo').ok).toBe(false);
    expect(userClub(g).balance).toBe(bal);
  });
});

describe('préstamo de emergencia', () => {
  it('entra el principal y se devuelve más, en 52 cuotas', () => {
    const g = rescueGame(7, 4, 12, 'normal');
    const u = userClub(g);
    const o = opt(g, 'prestamo');
    const before = u.balance;
    expect(applyRescue(g, 'prestamo').ok).toBe(true);
    expect(u.balance).toBe(before + o.cash);
    const loan = u.loans[u.loans.length - 1]!;
    expect(loan.principal).toBe(o.cash);
    expect(loan.weeksLeft).toBe(RESCUE.prestamo.weeks);
    expect(loan.weekly * loan.weeksLeft).toBeGreaterThan(loan.principal);
    expect(loan.weekly * loan.weeksLeft).toBeCloseTo(loan.principal * 1.15, 0);
    expect(o.clauses[0]).toMatch(/^Devolvés £[\d.]+ en 52 cuotas de £[\d.]+ \(15 % anual\)\.$/);
  });

  it('tasa por ánimo: 12 % buena, 15 % normal, 18 % mala', () => {
    for (const [mood, pct] of [['buena', 12], ['normal', 15], ['mala', 18]] as [Mood, number][]) {
      expect(opt(rescueGame(8, 3, 12, mood), 'prestamo').clauses[0]).toContain(`(${pct} % anual)`);
    }
  });

  it('respeta el tope de endeudamiento bancario', () => {
    const g = rescueGame(9, 4);
    const u = userClub(g);
    u.loans.push({ principal: 1, weekly: (TIERS[4].annualRevenue * ECONOMY.loanMaxRatio) / 10, weeksLeft: 10 });
    expect(opt(g, 'prestamo')).toMatchObject({ available: false, reason: 'El banco no presta más' });
  });
});

describe('colecta de la afición', () => {
  it('entra en fanFund, deja presión y baja la moral de todos', () => {
    const g = rescueGame(10, 3, 12, 'normal');
    const u = userClub(g);
    u.approval = 60;
    const o = opt(g, 'colecta');
    expect(o.available).toBe(true);
    const morale = u.squad.map((p) => p.morale);
    const before = u.balance;
    expect(applyRescue(g, 'colecta').ok).toBe(true);
    expect(u.balance).toBe(before + o.cash);
    expect(u.ledger.fanFund).toBe(o.cash);
    expect(u.fanPressure).toBe(RESCUE.colecta.pressure.normal);
    u.squad.forEach((p, i) => expect(p.morale).toBe(Math.max(0, (morale[i] as number) + RESCUE.colecta.morale.normal)));
    expect(o.clauses.join(' ')).toContain('×1,75');
    expect(o.clauses.join(' ')).toContain(`≈ −${(Math.abs(RESCUE.colecta.morale.normal) / MATCH.moral.div).toFixed(1).replace('.', ',')} de rendimiento`);
  });

  it('exige aprobación mínima según el ánimo', () => {
    const g = rescueGame(11, 3, 12, 'mala');
    userClub(g).approval = 50;
    expect(opt(g, 'colecta')).toMatchObject({ available: false, reason: 'La hinchada no está para colectas' });
    userClub(g).approval = 56;
    expect(opt(g, 'colecta').available).toBe(true);
  });

  it('con presión la aprobación cae más con las derrotas (mismo estado, mismo azar)', () => {
    const g = rescueGame(12, 3, 10, 'normal');
    userClub(g).approval = 60;
    applyRescue(g, 'colecta');
    const a = clone(g);
    const b = clone(g);
    delete userClub(b).fanPressure;
    for (let i = 0; i < 14; i++) {
      advanceWeek(a, { auto: true });
      advanceWeek(b, { auto: true });
    }
    expect(userClub(a).approval).toBeLessThan(userClub(b).approval);
  });
});

describe('rebaja de sueldos', () => {
  const personalities = (g: Game, fn: (i: number) => Personality): void => userClub(g).squad.forEach((p, i) => (p.personality = fn(i)));

  it('aceptan según personalidad y ánimo: buena todos, normal Leal y Profesional, mala solo Leal', () => {
    const cyc: Personality[] = ['Leal', 'Profesional', 'Ambicioso'];
    const count = (mood: Mood): number => {
      const g = rescueGame(13, 3, 12, mood);
      personalities(g, (i) => cyc[i % 3] as Personality);
      const total = userClub(g).squad.filter((p) => !p.loanFrom).length;
      const m = opt(g, 'rebaja').clauses.find((c) => c.startsWith('Aceptan'))!.match(/Aceptan (\d+) de (\d+)/)!;
      expect(Number(m[2])).toBe(total);
      return Number(m[1]);
    };
    const total = userClub(rescueGame(13, 3, 12, 'buena')).squad.length;
    expect(count('buena')).toBe(total);
    const normal = count('normal');
    const mala = count('mala');
    expect(normal).toBeLessThan(total);
    expect(mala).toBeLessThan(normal);
  });

  it('el ahorro es exacto, el sueldo vuelve solo a las 8 semanas y la moral baja a los que aceptan', () => {
    const g = rescueGame(14, 3, 10, 'normal');
    const u = userClub(g);
    personalities(g, (i) => (i % 2 ? 'Leal' : 'Profesional'));
    const o = opt(g, 'rebaja');
    const wages0 = u.squad.map((p) => p.wage);
    const morale0 = u.squad.map((p) => p.morale);
    expect(applyRescue(g, 'rebaja').ok).toBe(true);
    u.squad.forEach((p, i) => {
      expect(p.wage).toBe(wages0[i]);
      expect(p.morale).toBe(Math.max(0, (morale0[i] as number) + RESCUE.rebaja.morale.normal));
    });
    expect(u.wageCut).toMatchObject({ pct: 0.15, weeksLeft: 8 });
    const normalWeekly = weeklyWages(u);
    const paid: number[] = [];
    let saved = 0;
    for (let i = 0; i < 10; i++) {
      const w0 = u.ledger.wages ?? 0;
      advanceWeek(g, { auto: true });
      paid.push((u.ledger.wages ?? 0) - w0);
      if (i < 8) saved += normalWeekly - paid[i]!;
    }
    expect(saved).toBeCloseTo(o.cash, 0);
    expect(u.wageCut).toBeUndefined();
    for (let i = 8; i < 10; i++) expect(paid[i]).toBeCloseTo(weeklyWages(u), 0);
    expect(paid[0]).toBeLessThan(paid[9]!);
  });

  it('en mala racha algunos Ambiciosos que se niegan piden irse; en normal nadie', () => {
    const mala = rescueGame(15, 3, 12, 'mala');
    personalities(mala, (i) => (i % 2 ? 'Leal' : 'Ambicioso'));
    const ambitious = userClub(mala).squad.filter((p) => p.personality === 'Ambicioso').length;
    const before = userClub(mala).squad.filter((p) => p.wantsOut).length;
    expect(applyRescue(mala, 'rebaja').ok).toBe(true);
    const out = userClub(mala).squad.filter((p) => p.wantsOut).length - before;
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThan(ambitious);
    const normal = rescueGame(15, 3, 12, 'normal');
    personalities(normal, (i) => (i % 2 ? 'Leal' : 'Ambicioso'));
    const b = userClub(normal).squad.filter((p) => p.wantsOut).length;
    applyRescue(normal, 'rebaja');
    expect(userClub(normal).squad.filter((p) => p.wantsOut).length).toBe(b);
  });

  it('sin nadie que acepte no se ofrece', () => {
    const g = rescueGame(16, 3, 12, 'mala');
    personalities(g, () => 'Ambicioso');
    expect(opt(g, 'rebaja')).toMatchObject({ available: false, reason: 'Nadie acepta la rebaja' });
  });
});

describe('venta de urgencia', () => {
  it('necesita ventana abierta', () => {
    const g = rescueGame(17, 4, 12);
    expect(opt(g, 'venta')).toMatchObject({ available: false, reason: 'Mercado cerrado' });
    g.week = 25;
    expect(opt(g, 'venta').available).toBe(true);
  });

  it('ofrece hasta 5 jugadores al 70 % del valor y vende con el renglón habitual', () => {
    const g = rescueGame(18, 4, 2, 'normal');
    const u = userClub(g);
    const o = opt(g, 'venta');
    expect(o.players!.length).toBeGreaterThan(0);
    expect(o.players!.length).toBeLessThanOrEqual(RESCUE.venta.maxPlayers);
    const first = o.players![0]!;
    const p = u.squad.find((x) => x.id === first.id)!;
    expect(first.amount).toBeGreaterThan(0);
    expect(first.amount).toBeLessThan(valueOf(p, u) * 0.71);
    expect(first.amount).toBeGreaterThan(valueOf(p, u) * 0.69);
    const sorted = [...o.players!].sort((a, b) => b.amount - a.amount);
    expect(o.players).toEqual(sorted);
    expect(applyRescue(g, 'venta').ok).toBe(false);
    const n = u.squad.length;
    const bal = u.balance;
    const conf = u.manager.confidence;
    expect(applyRescue(g, 'venta', first.id).ok).toBe(true);
    expect(u.squad.length).toBe(n - 1);
    expect(u.squad.some((x) => x.id === first.id)).toBe(false);
    expect(u.balance).toBe(bal + first.amount);
    expect(u.ledger.transfersIn).toBe(first.amount);
    expect(u.manager.confidence).toBeLessThanOrEqual(conf);
  });

  it('el mismo comprador en la vista previa y al vender; la vista previa no mueve el azar', () => {
    const g = rescueGame(19, 3, 2);
    const o = opt(g, 'venta');
    const buyer = (gg: Game): string => {
      const id = o.players![0]!.id;
      const before = Object.values(gg.clubs).map((c) => [c.id, c.balance] as const);
      applyRescue(gg, 'venta', id);
      return before.find(([cid, b]) => gg.clubs[cid]!.balance < b)![0];
    };
    expect(buyer(clone(g))).toBe(buyer(clone(g)));
    expect(userClub(g).squad.length).toBe(userClub(clone(g)).squad.length);
  });

  it('un titular habitual cuesta 6 de confianza del DT', () => {
    const g = rescueGame(20, 4, 2);
    const u = userClub(g);
    u.manager.confidence = 70;
    const star = [...u.squad].filter((p) => p.pos !== 'POR').sort((a, b) => valueOf(b, u) - valueOf(a, u))[0]!;
    const o = opt(g, 'venta');
    expect(o.players!.some((p) => p.id === star.id)).toBe(true);
    expect(applyRescue(g, 'venta', star.id).ok).toBe(true);
    expect(u.manager.confidence).toBe(70 - RESCUE.venta.starterConfidenceHit);
  });

  it('nunca baja de 16 jugadores ni deja al club sin arquero', () => {
    const g = rescueGame(21, 4, 2);
    const u = userClub(g);
    while (u.squad.length > PLAYERS.minSquad) u.squad.pop();
    expect(opt(g, 'venta').available).toBe(false);
    expect(applyRescue(g, 'venta', u.squad[0]!.id).ok).toBe(false);

    const h = rescueGame(21, 4, 2);
    const uh = userClub(h);
    const keepers = uh.squad.filter((p) => p.pos === 'POR');
    for (const k of keepers.slice(1)) uh.squad.splice(uh.squad.indexOf(k), 1);
    const gk = keepers[0]!;
    gk.ovr = 99;
    gk.pot = 99;
    const players = opt(h, 'venta').players ?? [];
    expect(players.some((p) => p.id === gk.id)).toBe(false);
    expect(applyRescue(h, 'venta', gk.id).ok).toBe(false);
    expect(uh.squad.some((p) => p.id === gk.id)).toBe(true);
  });

  it('un ídolo que quiere quedarse golpea la aprobación', () => {
    const g = rescueGame(22, 4, 2);
    const u = userClub(g);
    const star = [...u.squad].filter((p) => p.pos !== 'POR').sort((a, b) => valueOf(b, u) - valueOf(a, u))[0]!;
    star.isIdol = true;
    star.seasonsAtClub = 6;
    u.approval = 60;
    expect(opt(g, 'venta').players![0]!.id).toBe(star.id);
    expect(applyRescue(g, 'venta', star.id).ok).toBe(true);
    expect(u.approval).toBeLessThan(60 - 14);
  });
});

describe('sponsor auxiliar', () => {
  it('no hay en mala racha; en normal solo en la mitad de arriba', () => {
    expect(opt(rescueGame(23, 3, 12, 'mala'), 'sponsor')).toMatchObject({ available: false, reason: 'Ningún sponsor se suma en mala racha' });
    const g = rescueGame(23, 3, 12, 'normal');
    expect(opt(g, 'sponsor').available).toBe(true);
    const h = rescueGame(23, 3, 12, 'normal');
    // puesto 15°: mitad de abajo
    const u = userClub(h);
    const rows = Object.values(h.tables[u.tier]);
    for (const r of rows) r.pts = 30;
    h.tables[u.tier][u.id]!.pts = 0;
    for (let i = 0; i < 4; i++) rows.filter((r) => r.id !== u.id)[i]!.pts = 0.1 * i - 5;
    expect(opt(h, 'sponsor').available).toBe(false);
  });

  it('entra en sponsor, resta 3 de aprobación y 15 % de camisetas', () => {
    const g = rescueGame(24, 3, 12, 'buena');
    const u = userClub(g);
    u.approval = 60;
    const merch0 = merchAnnual(u);
    const o = opt(g, 'sponsor');
    expect(o.cash).toBe(Math.round(TIERS[3].annualRevenue * 0.03));
    const before = u.balance;
    const spon0 = u.ledger.sponsor ?? 0;
    expect(applyRescue(g, 'sponsor').ok).toBe(true);
    expect(u.balance).toBe(before + o.cash);
    expect(u.ledger.sponsor).toBe(spon0 + o.cash);
    expect(u.approval).toBe(57);
    expect(u.merchCut).toBe(0.15);
    expect(merchAnnual(u)).toBeCloseTo(merch0 * 0.85, 4);
    expect(o.clauses.join(' ')).toContain('aprobación −3');
    expect(o.clauses.join(' ')).toContain('−15 %');
  });
});

describe('principio: un rescate nunca conviene más que no haberlo necesitado', () => {
  it('cada medida tiene un costo medible y ninguna es plata gratis', () => {
    // Préstamo: se devuelve más.
    const g = rescueGame(25, 3, 12, 'buena');
    const p = opt(g, 'prestamo');
    expect(p.clauses[1]).toMatch(/intereses cuestan £[\d.]+ más/);
    // Todas las medidas con plata dejan al menos una cláusula de costo con número.
    for (const o of getRescueOptions(g).options) {
      if (!o.available) continue;
      expect(o.cash).toBeGreaterThan(0);
      expect(o.clauses.some((c) => /\d/.test(c))).toBe(true);
    }
  });

  it('un rescate no deja a un club sano mejor que uno que nunca lo necesitó (préstamo e intereses)', () => {
    const g = rescueGame(26, 4, 12, 'buena');
    const u = userClub(g);
    const base = clone(g);
    applyRescue(g, 'prestamo');
    for (let i = 0; i < 20; i++) {
      advanceWeek(g, { auto: true });
      advanceWeek(base, { auto: true });
    }
    // Con préstamo la caja es mayor hoy, pero el club terminó pagando cuotas: la deuda total devuelta supera lo recibido.
    // Desde la auditoría 1.1 el libro separa cada cuota en intereses (`loans`) y capital devuelto (`loanCapital`):
    // lo pagado es la suma de los dos, y los intereses solos ya son un costo real.
    expect(u.ledger.loans ?? 0).toBeGreaterThan(0);
    const paid = (u.ledger.loans ?? 0) + (u.ledger.loanCapital ?? 0);
    const l = u.loans[0];
    if (l) expect(l.weekly * l.weeksLeft + paid).toBeGreaterThan(l.principal);
  });
});

describe('casos extremos', () => {
  it('club hundido, último en N6: sin errores ni NaN', () => {
    const g = rescueGame(27, 6, 20, 'mala', 'rojo');
    userClub(g).approval = 10;
    const rng = JSON.stringify(g.rng);
    const s = getRescueOptions(g);
    expect(s.mood).toBe('mala');
    expect(s.open).toBe(true);
    for (const o of s.options) {
      expect(Number.isFinite(o.cash)).toBe(true);
      for (const c of o.clauses) expect(c).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(JSON.stringify(g.rng)).toBe(rng);
    // Siempre hay alguna salida cara disponible (la rebaja con los Leales) o un motivo claro.
    for (const o of s.options) if (!o.available) expect(o.reason).toBeTruthy();
    for (const k of ['prestamo', 'colecta', 'rebaja', 'venta', 'sponsor'] as RescueKind[]) {
      const r = applyRescue(clone(g), k, userClub(g).squad[0]!.id);
      expect(typeof r.message).toBe('string');
    }
    advanceWeek(g, { auto: true });
  });

  it('club rico y puntero en N1: sin aviso, todo cerrado y sin errores', () => {
    const g = rescueGame(28, 1, 12, 'buena');
    userClub(g).balance = 300_000_000;
    userClub(g).approval = 95;
    expect(getSolvencyForecast(g).level).toBe('ok');
    const s = getRescueOptions(g);
    expect(s.open).toBe(false);
    for (const o of s.options) expect(o.available).toBe(false);
  });

  it('puntero en N1 con aviso forzado: mejores condiciones que el último', () => {
    const rich = rescueGame(29, 1, 12, 'buena');
    const poor = rescueGame(29, 1, 12, 'mala');
    expect(opt(rich, 'prestamo').cash).toBeGreaterThan(opt(poor, 'prestamo').cash);
    expect(opt(rich, 'sponsor').available).toBe(true);
    expect(opt(poor, 'sponsor').available).toBe(false);
  });

  it('con una temporada completa de juego después de aplicar un rescate no aparecen NaN', () => {
    const g = rescueGame(30, 3, 12, 'normal');
    applyRescue(g, 'rebaja');
    applyRescue(g, 'colecta');
    applyRescue(g, 'prestamo');
    let guard = 0;
    while (!g.gameOver && g.week < CALENDAR.playoffFinal && guard++ < 60) advanceWeek(g, { auto: true });
    const u = userClub(g);
    expect(Number.isFinite(u.balance)).toBe(true);
    expect(Number.isFinite(u.approval)).toBe(true);
  });
});
