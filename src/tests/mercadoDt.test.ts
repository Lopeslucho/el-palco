/**
 * Mercado real de DTs: candidatos con atributos visibles y determinísticos por bloque de semanas, interino con
 * castigo progresivo y tope duro, compensación por DT acotada (sin granja de DTs), capacitación diferida y
 * compatibilidad de partidas guardadas.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  MANAGER,
  MANAGER_MARKET,
  SOUL,
  TIERS,
  TIER_LIST,
  advanceClosing,
  advanceWeek,
  autoCandidateId,
  courseCost,
  createCareer,
  developmentCoach,
  fireManager,
  getHirePreview,
  getManagerMarket,
  hireManager,
  interimWeekEnd,
  managerCompensation,
  managerCompensationCap,
  managerContractWeeks,
  managerFireCost,
  managerLevel,
  managerWage,
  marketBlock,
  marketCandidates,
  migrateGame,
  poachingCompensation,
  releaseManager,
  managerSearchBlocker,
  resolveDecision,
  resolvePoaching,
  sendManagerToCourse,
  stdManagerLevel,
  stdManagerWage,
  userClub,
  type Decision,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

const log = (s: string): void => console.log(s);
const snap = (g: Game): string => JSON.stringify(g);

/** Partida en la división pedida, en la semana pedida, sin decisiones pendientes. */
function careerAt(seed: number, tier: Tier, week = 10): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  return g;
}

type Pick = Extract<Decision, { kind: 'managerPick' }>;
const searchDecision = (g: Game): Pick | undefined => g.decisions.find((d): d is Pick => d.kind === 'managerPick' && d.search === true);
const names = (g: Game): string[] => marketCandidates(g).map((c) => `${c.id}:${c.manager.name}`);

describe('Mercado de DTs — candidatos visibles y determinísticos', () => {
  it('misma semana → misma lista; mirarla no muta la partida ni mueve el RNG', () => {
    const g = careerAt(31, 4, 12);
    const before = snap(g);
    const a = getManagerMarket(g);
    const b = getManagerMarket(structuredClone(g));
    expect(snap(g)).toBe(before);
    expect(a.candidates.map((c) => c.manager.name)).toEqual(b.candidates.map((c) => c.manager.name));
    expect(a.candidates.map((c) => c.wage)).toEqual(b.candidates.map((c) => c.wage));
  });

  it('la lista solo cambia al cambiar de bloque (cada 2 semanas)', () => {
    const g = careerAt(32, 3, 9);
    const at = (w: number): string[] => {
      g.week = w;
      return names(g);
    };
    expect(marketBlock(9)).toBe(marketBlock(10));
    expect(at(9)).toEqual(at(10));
    expect(at(11)).toEqual(at(12));
    expect(at(11)).not.toEqual(at(10));
    expect(at(13)).not.toEqual(at(12));
    // Otra temporada, otra lista.
    g.week = 11;
    const s = names(g);
    g.season++;
    expect(names(g)).not.toEqual(s);
  });

  it('3–4 candidatos con nivel, C/M/S, estilo, sueldo, paciencia y compensación visibles', () => {
    let withClub = 0;
    let free = 0;
    let five = 0;
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2]) {
        const g = createCareer({ seed: 40 + seed, tier });
        for (const week of [1, 5, 13, 27, 41]) {
          g.week = week;
          const v = getManagerMarket(g);
          // Más opciones: los 3–4 de siempre más perfiles nuevos hasta 5 en total.
          expect(v.candidates.length).toBeGreaterThanOrEqual(MANAGER_MARKET.candidates[0]);
          expect(v.candidates.length).toBeLessThanOrEqual(MANAGER_MARKET.totalCandidates);
          if (v.candidates.length === 5) five++;
          expect(new Set(v.candidates.map((c) => c.manager.name)).size).toBe(v.candidates.length);
          for (const c of v.candidates) {
            const m = c.manager;
            for (const k of ['C', 'M', 'S'] as const) expect(m[k]).toBeGreaterThanOrEqual(1);
            for (const k of ['C', 'M', 'S'] as const) expect(m[k]).toBeLessThanOrEqual(99);
            expect(c.level).toBe(managerLevel(m));
            expect(Math.abs(c.level - stdManagerLevel(tier))).toBeLessThanOrEqual(8);
            expect(['Posesión', 'Mixto', 'Directo']).toContain(m.style);
            expect(['Paciente', 'Normal', 'Impaciente']).toContain(c.patience);
            expect(c.wage).toBeGreaterThan(0);
            expect(c.wage).toBeCloseTo(stdManagerWage(tier) * (m.wageFactor ?? 1), 6);
            expect(m.name).not.toBe(userClub(g).manager.name);
            if (c.clubName) {
              withClub++;
              expect(c.fee).toBeGreaterThan(0);
              expect(c.fee).toBeLessThanOrEqual(managerCompensationCap(tier) + 1);
              expect(c.clubYears).toBeGreaterThanOrEqual(1);
              expect(g.clubs[c.clubId as string]?.isUser).toBe(false);
            } else {
              free++;
              expect(c.fee).toBe(0);
            }
          }
        }
      }
    }
    log(`Mercado DT: ${withClub} con club y ${free} libres; ${five} listas de 5`);
    expect(withClub).toBeGreaterThan(0);
    expect(free).toBeGreaterThan(0);
    expect(five).toBeGreaterThan(0);
  });

  it('despedir con un ex-ídolo disponible: ocupa uno de los lugares, gratis y con aplausos', () => {
    const g = careerAt(33, 4, 12);
    g.soul.formerIdolManagers.push({ playerId: 7, name: 'Ron Whitlock', age: 40, personality: 'Leal', season: g.season - 1 });
    const v = getManagerMarket(g);
    expect(v.candidates.length).toBeLessThanOrEqual(MANAGER_MARKET.totalCandidates);
    const ex = v.candidates.find((c) => c.idol);
    expect(ex?.manager.name).toBe('Ron Whitlock');
    expect(ex?.fee).toBe(0);
    expect(ex?.manager.confidence).toBe(SOUL.idols.exManagerConfidence);
  });
});

describe('Mercado de DTs — interino (sin interinato eterno)', () => {
  it('el despido deja un interino 6–8 puntos abajo, a sueldo estándar y sin bonus de desarrollo', () => {
    const g = careerAt(34, 4, 12);
    const u = userClub(g);
    const out = u.ledger.managerOut ?? 0; // la indemnización es gestión del DT, no multa (Fase 4.1)
    const cost = managerFireCost(u);
    expect(fireManager(g).ok).toBe(true);
    expect((u.ledger.managerOut ?? 0) - out).toBeCloseTo(cost, 6);
    const m = u.manager;
    expect(m.interim).toBe(true);
    const gap = stdManagerLevel(4) - managerLevel(m);
    expect(gap).toBeGreaterThanOrEqual(-MANAGER_MARKET.interim.level[1]);
    expect(gap).toBeLessThanOrEqual(-MANAGER_MARKET.interim.level[0]);
    expect(managerWage(u)).toBe(stdManagerWage(4));
    expect(developmentCoach({ ...m, C: 80 })).toBe(MANAGER_MARKET.interim.devCoachCap);
    // Al interino no se lo despide (no hay indemnización que pagar para "resetear" el plazo).
    expect(fireManager(g).ok).toBe(false);
    expect(sendManagerToCourse(g).ok).toBe(false);
    const d = searchDecision(g);
    expect(d).toBeDefined();
    expect(d?.expires).toBe(g.week + MANAGER_MARKET.interim.maxWeeks - 1);
    expect(d?.candidates.filter((c) => c.kind === 'interino')).toHaveLength(1);
  });

  it('2 semanas de gracia; desde la 3ª caen aprobación y moral, cada semana más', () => {
    const g = careerAt(35, 4, 12);
    const u = userClub(g);
    fireManager(g);
    const first = g.managerSearch?.firstWeek as number;
    const drops: number[] = [];
    const moraleDrops: number[] = [];
    for (let n = 1; n <= MANAGER_MARKET.interim.maxWeeks; n++) {
      g.week = first + n - 1;
      u.approval = 60;
      for (const p of u.squad) p.morale = 60;
      interimWeekEnd(g);
      drops.push(60 - u.approval);
      moraleDrops.push(60 - (u.squad[0]?.morale ?? 60));
    }
    const I = MANAGER_MARKET.interim;
    expect(drops).toEqual([0, 0, I.approvalStep, 2 * I.approvalStep, 3 * I.approvalStep]);
    expect(moraleDrops).toEqual([0, 0, I.moraleStep, 2 * I.moraleStep, 3 * I.moraleStep]);
  });

  it('tope duro: en la 5ª semana del interino la elección es obligatoria (el humano no avanza sin elegir)', () => {
    for (const seed of [36, 37, 38]) {
      const g = careerAt(seed, 3, 12);
      fireManager(g);
      const deadline = g.week + MANAGER_MARKET.interim.maxWeeks - 1;
      while (g.week < deadline && !g.gameOver) {
        expect(managerSearchBlocker(g)).toBeNull();
        advanceWeek(g);
      }
      expect(g.week).toBe(deadline);
      // Semana 5: no se juega. Ni avanzar ni saltar mueven la semana, y la decisión sigue ahí.
      const r = advanceWeek(g);
      expect(r.blocked).toBe(managerSearchBlocker(g));
      expect(r.matches).toHaveLength(0);
      expect(g.week).toBe(deadline);
      expect(userClub(g).manager.interim).toBe(true);
      expect(searchDecision(g)).toBeDefined();
      // El presidente elige: confirmar al interino con su nivel real (o contratar del mercado) destraba la semana.
      const lvl = managerLevel(userClub(g).manager);
      resolveDecision(g, (searchDecision(g) as Pick).id, 'interino');
      expect(managerSearchBlocker(g)).toBeNull();
      expect(managerLevel(userClub(g).manager)).toBe(lvl);
      advanceWeek(g);
      expect(g.week).toBe(deadline + 1);
      log(`Interino seed ${seed}: semana ${deadline} frenada hasta elegir; confirmado ${userClub(g).manager.name} (nivel ${lvl})`);
    }
  });

  it('solo bots y simulaciones (auto) resuelven solos al tope: mejor candidato asequible o el interino', () => {
    for (const seed of [36, 37, 38]) {
      const g = careerAt(seed, 3, 12);
      fireManager(g);
      const deadline = g.week + MANAGER_MARKET.interim.maxWeeks - 1;
      const expected = autoCandidateId(g);
      while (g.week <= deadline && !g.gameOver) advanceWeek(g, { auto: true });
      expect(userClub(g).manager.interim).toBeUndefined();
      expect(g.managerSearch).toBeUndefined();
      expect(searchDecision(g)).toBeUndefined();
      log(`Interino seed ${seed} (auto): ${expected} → ${userClub(g).manager.name}`);
    }
  });

  it('confirmar al interino lo deja con su nivel real y 2 años de contrato', () => {
    const g = careerAt(39, 4, 12);
    fireManager(g);
    const m = userClub(g).manager;
    const lvl = managerLevel(m);
    const d = searchDecision(g) as Pick;
    resolveDecision(g, d.id, 'interino');
    expect(userClub(g).manager.interim).toBeUndefined();
    expect(managerLevel(userClub(g).manager)).toBe(lvl);
    expect(userClub(g).manager.years).toBe(MANAGER_MARKET.interim.confirmYears);
    expect(g.managerSearch).toBeUndefined();
  });

  it('la decisión sigue al mercado: misma lista dentro del bloque, nueva al cambiar', () => {
    const g = careerAt(40, 4, 9);
    fireManager(g);
    const ids = (): string[] => (searchDecision(g) as Pick).candidates.map((c) => `${c.id}:${c.manager.name}`);
    const w9 = ids();
    advanceWeek(g);
    expect(g.week).toBe(10);
    expect(ids()).toEqual(w9);
    advanceWeek(g);
    expect(g.week).toBe(11);
    expect(ids()).not.toEqual(w9);
  });

  it('bots y simulaciones no se traban: el robo, la renuncia o el fin de contrato se resuelven solos', () => {
    // Bot: resuelve la elección en el acto con la opción por defecto (el mejor asequible).
    const g = careerAt(41, 4, 15);
    fireManager(g);
    botWeek(g, BOTS.competent);
    expect(userClub(g).manager.interim).toBeUndefined();
    expect(g.decisions.some((d) => d.kind === 'managerPick')).toBe(false);
    // Fin de contrato en el cierre: el interino arranca la temporada y se elige en la pretemporada.
    const h = careerAt(42, 4, 44);
    userClub(h).manager.years = 1;
    advanceWeek(h);
    expect(h.closing?.step).toBe('STEP_1_VERDICT');
    advanceClosing(h);
    expect(h.closing?.managerExpired).toBe(true);
    expect(releaseManager(h).ok).toBe(true);
    expect(userClub(h).manager.interim).toBe(true);
    expect(searchDecision(h)).toBeUndefined();
    let guard = 0;
    while (h.closing && guard++ < 8) {
      h.closing.expired = [];
      h.closing.youth = [];
      advanceClosing(h);
    }
    expect(h.week).toBe(1);
    expect(userClub(h).manager.interim).toBe(true);
    expect(searchDecision(h)?.expires).toBe(MANAGER_MARKET.interim.maxWeeks);
    for (let i = 0; i < MANAGER_MARKET.interim.maxWeeks; i++) advanceWeek(h, { auto: true });
    expect(userClub(h).manager.interim).toBeUndefined();
  });
});

describe('Mercado de DTs — compensación acotada (sin granja de DTs)', () => {
  it('depende de las semanas que le quedan y del sueldo real, con tope por división', () => {
    for (const tier of TIER_LIST) {
      const std = stdManagerWage(tier);
      const cap = managerCompensationCap(tier);
      expect(cap).toBeCloseTo(TIERS[tier].annualRevenue * MANAGER_MARKET.compensation.revenueCap, 6);
      // Más semanas o más sueldo → más compensación (hasta el tope).
      expect(managerCompensation(tier, std, 10)).toBeLessThan(managerCompensation(tier, std, 30));
      expect(managerCompensation(tier, std * 0.8, 20)).toBeLessThan(managerCompensation(tier, std * 1.2, 20));
      // Nunca más que el tope ni que la mitad del sueldo que le queda; siempre menos que despedirlo.
      for (const weeks of [1, 10, 52, 150]) {
        for (const k of [0.6, 1, 1.8, 5]) {
          const v = managerCompensation(tier, std * k, weeks);
          expect(v).toBeLessThanOrEqual(cap + 1);
          expect(v).toBeLessThanOrEqual(std * k * weeks * MANAGER_MARKET.compensation.wageShare + 10_000);
        }
      }
      expect(cap).toBeLessThan(TIERS[tier].annualRevenue * MANAGER.fireCost);
    }
    // Ejemplos (N4, DT a sueldo estándar £3.200/sem).
    expect(stdManagerWage(4)).toBe(3_200);
    expect(managerContractWeeks(3, 20)).toBe(137);
    expect(managerCompensation(4, 3_200, managerContractWeeks(3, 20))).toBe(75_000);
    expect(managerCompensation(4, 3_200, managerContractWeeks(1, 30))).toBe(37_000);
    log(`Compensación N4: 3 años en Sem 20 → £75.000 (tope); 1 año en Sem 30 → £37.000 · N2 tope £${managerCompensationCap(2)}`);
  });

  it('el robo usa la fórmula acotada: un contrato largo no infla la cláusula', () => {
    const g = careerAt(43, 3, 20);
    const u = userClub(g);
    u.manager.years = 1;
    const short = poachingCompensation(g);
    u.manager.years = 3;
    const long = poachingCompensation(g);
    u.manager.years = 40;
    const absurd = poachingCompensation(g);
    expect(short).toBeLessThan(long);
    expect(absurd).toBe(long);
    expect(absurd).toBeLessThanOrEqual(managerCompensationCap(3) + 1);
    // Cobrar la compensación: mismo circuito que cualquier salida (interino + mercado).
    u.manager.years = 3;
    const course = sendManagerToCourse(g);
    expect(course.ok).toBe(true);
    const min = u.ledger.managerIn ?? 0;
    resolvePoaching(
      g,
      {
        id: 99_999,
        kind: 'poaching',
        suitorId: g.divisions[2][0] as string,
        clause: long,
        shield: 10_000,
        title: '',
        body: '',
        options: [],
        defaultOption: 'shield',
        expires: g.week + 2,
      },
      'release',
    );
    expect((u.ledger.managerIn ?? 0) - min).toBe(long);
    expect(u.manager.interim).toBe(true);
    expect(u.manager.course).toBeUndefined();
    expect(g.news.some((n) => n.text.startsWith('Se perdió la capacitación'))).toBe(true);
    expect(searchDecision(g)).toBeDefined();
  });

  it('búsqueda manual con DT: la vista previa muestra el costo exacto y contratar cobra exactamente eso', () => {
    const g = careerAt(44, 4, 14);
    const u = userClub(g);
    u.balance = 2_000_000;
    const view = getManagerMarket(g);
    const target = [...view.candidates].sort((a, b) => b.fee - a.fee)[0];
    expect(target).toBeDefined();
    const pv = getHirePreview(g, target?.id as string);
    expect(pv?.fireCost).toBeCloseTo(managerFireCost(u), 6);
    expect(pv?.total).toBeCloseTo((pv?.fee ?? 0) + (pv?.fireCost ?? 0), 6);
    expect(pv?.cashAfter).toBeCloseTo(u.balance - (pv?.total ?? 0), 6);
    const out = u.ledger.managerOut ?? 0;
    const bal = u.balance;
    expect(hireManager(g, target?.id as string).ok).toBe(true);
    // Fase 4.1: la indemnización y la compensación van las dos a la gestión del DT.
    expect((u.ledger.managerOut ?? 0) - out).toBeCloseTo((pv?.fireCost ?? 0) + (pv?.fee ?? 0), 6);
    expect(u.balance).toBeCloseTo(bal - (pv?.total ?? 0), 6);
    expect(u.manager.name).toBe(target?.manager.name);
    expect(u.manager.interim).toBeUndefined();
    expect(u.manager.years).toBe(MANAGER.contractYears);
    expect(g.managerSearch).toBeUndefined();
    // El contratado ya no aparece en el mercado.
    expect(marketCandidates(g).some((c) => c.manager.name === u.manager.name)).toBe(false);
  });
});

describe('Mercado de DTs — capacitación diferida', () => {
  it('se paga al empezar, termina en 1–2 semanas, una activa y una por temporada', () => {
    const g = careerAt(45, 4, 12);
    const u = userClub(g);
    u.manager.pot = 99;
    u.manager.lastCourseSeason = 0;
    const before = { bal: u.balance, C: u.manager.C };
    expect(sendManagerToCourse(g).ok).toBe(true);
    expect(u.balance).toBeCloseTo(before.bal - courseCost(u), 6);
    const weeks = u.manager.course?.weeksLeft ?? 0;
    expect([1, 2]).toContain(weeks);
    expect(sendManagerToCourse(g).ok).toBe(false);
    for (let i = 0; i < weeks; i++) {
      expect(u.manager.C).toBe(before.C);
      advanceWeek(g);
    }
    expect(u.manager.course).toBeUndefined();
    expect(u.manager.C - before.C).toBeGreaterThanOrEqual(MANAGER.courseGain[0]);
    expect(sendManagerToCourse(g).ok).toBe(false);
  });

  it('si el DT se va antes de terminarla, se pierde la inversión sin mejora', () => {
    const g = careerAt(46, 4, 12);
    const u = userClub(g);
    u.manager.lastCourseSeason = 0;
    const spent = u.ledger.course ?? 0;
    expect(sendManagerToCourse(g).ok).toBe(true);
    expect((u.ledger.course ?? 0) - spent).toBeCloseTo(courseCost(u), 6);
    fireManager(g);
    expect(u.manager.course).toBeUndefined();
    expect(u.manager.interim).toBe(true);
    expect(g.news.some((n) => n.text.startsWith('Se perdió la capacitación'))).toBe(true);
    advanceWeek(g);
    advanceWeek(g);
    expect((u.ledger.course ?? 0) - spent).toBeCloseTo(courseCost(u), 6);
  });
});

describe('Mercado de DTs — compatibilidad de partidas guardadas', () => {
  it('una partida sin los campos nuevos se carga igual; migrar dos veces no cambia nada', () => {
    const g = careerAt(47, 4, 12);
    const raw = JSON.parse(snap(g)) as Game;
    delete raw.managerSearch;
    const m1 = migrateGame(raw);
    expect(m1.managerSearch).toBeUndefined();
    expect(userClub(m1).manager.interim).toBeUndefined();
    const once = snap(m1);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
  });

  it('una elección de DT pendiente de antes (interino + "DT del mercado") pasa al mercado real', () => {
    const g = careerAt(48, 4, 16);
    const u = userClub(g);
    const interim = { ...u.manager, name: 'Gary Pell', confidence: SOUL.poaching.interimConfidence };
    u.manager = interim;
    g.decisions.push({
      id: g.nextId++,
      kind: 'managerPick',
      candidates: [
        { id: 'mercado', kind: 'mercado', manager: { ...interim, name: 'Neil Craddock' }, fee: 50_000, approval: 0 },
        { id: 'interino', kind: 'interino', manager: { ...interim }, fee: 0, approval: 0 },
      ],
      title: 'Elegí al nuevo DT',
      body: '',
      options: [
        { id: 'mercado', label: 'Neil Craddock', consequence: '' },
        { id: 'interino', label: 'Gary Pell', consequence: '' },
      ],
      defaultOption: 'interino',
      expires: g.week + 1,
    });
    const m = migrateGame(JSON.parse(snap(g)) as Game);
    const mu = userClub(m);
    expect(mu.manager.interim).toBe(true);
    expect(m.managerSearch).toEqual({ season: m.season, firstWeek: m.week });
    const d = searchDecision(m) as Pick;
    expect(d).toBeDefined();
    expect(m.decisions.filter((x) => x.kind === 'managerPick')).toHaveLength(1);
    expect(d.candidates.some((c) => c.manager.name === 'Neil Craddock')).toBe(false);
    expect(d.candidates.filter((c) => c.kind !== 'interino').length).toBeGreaterThanOrEqual(3);
    const once = snap(m);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
    // Y se resuelve con normalidad.
    resolveDecision(m, d.id, 'auto');
    expect(userClub(m).manager.interim).toBeUndefined();
  });

  it('un robo de DT pendiente de antes recalcula la cláusula con la fórmula acotada', () => {
    const g = careerAt(49, 4, 20);
    g.decisions.push({
      id: g.nextId++,
      kind: 'poaching',
      suitorId: g.divisions[3][0] as string,
      clause: 800_000,
      shield: 43_750,
      title: '',
      body: '',
      options: [
        { id: 'block', label: 'Negar el permiso', consequence: '' },
        { id: 'shield', label: 'Blindar el proyecto', consequence: '' },
        { id: 'release', label: 'Cobrar la cláusula y dejarlo ir', consequence: '+£800.000 · Elegís al reemplazo ya' },
      ],
      defaultOption: 'shield',
      expires: g.week + 2,
    });
    const m = migrateGame(JSON.parse(snap(g)) as Game);
    const p = m.decisions.find((d) => d.kind === 'poaching') as Extract<Decision, { kind: 'poaching' }>;
    // Bloque 5 · Fase 3: la paga el club de arriba, así que escala con su ingreso (tope: 10 % del ingreso del usuario).
    expect(p.clause).toBe(poachingCompensation(m, m.clubs[p.suitorId]));
    expect(p.clause).toBeLessThanOrEqual(TIERS[4].annualRevenue * MANAGER_MARKET.poach.maxRevenueShare);
    expect(p.clause).toBeLessThan(800_000);
    expect(p.options.find((o) => o.id === 'release')?.consequence).toContain('mercado de DTs');
    const once = snap(m);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
  });

  it('la elección vieja tras un despido (seguir con el actual o el ex-ídolo) se conserva y se resuelve', () => {
    const g = careerAt(50, 4, 18);
    const u = userClub(g);
    const ex = { ...u.manager, name: 'Ben Hollis', exIdol: true, confidence: SOUL.idols.exManagerConfidence };
    g.decisions.push({
      id: g.nextId++,
      kind: 'managerPick',
      candidates: [
        { id: 'actual', kind: 'interino', manager: { ...u.manager }, fee: 0, approval: 0 },
        { id: 'exidolo-1', kind: 'exIdolo', manager: ex, fee: 25_000, approval: SOUL.idols.exManagerApproval },
      ],
      title: 'Elegí al nuevo DT',
      body: '',
      options: [],
      defaultOption: 'actual',
      expires: g.week + 1,
    });
    const m = migrateGame(JSON.parse(snap(g)) as Game);
    expect(userClub(m).manager.interim).toBeUndefined();
    const d = m.decisions.find((x) => x.kind === 'managerPick') as Pick;
    expect(d.search).toBeUndefined();
    resolveDecision(m, d.id, 'exidolo-1');
    expect(userClub(m).manager.name).toBe('Ben Hollis');
  });
});

describe('Robo de DT — fórmula vieja vs nueva (registro)', () => {
  it('registra la comparación por división', () => {
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const rev = TIERS[tier].annualRevenue;
      const oldRemaining = (years: number, week: number): number => rev * SOUL.poaching.salaryShare * (years - 1 + (CALENDAR.weeks - week + 1) / CALENDAR.weeks);
      const o = oldRemaining(3, 20);
      const n = managerCompensation(tier, stdManagerWage(tier), managerContractWeeks(3, 20));
      log(`${TIERS[tier].code} (3 años, Sem 20): vieja £${Math.round(o * 1.5)}–£${Math.round(o * 2.5)} · nueva £${n}`);
      expect(n).toBeLessThan(o * 1.5);
    }
  });
});
