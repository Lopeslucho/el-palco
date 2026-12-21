/** Primer DT elegido al crear la carrera: candidatos, sueldo real y compatibilidad con la creación por defecto. */
import { describe, expect, it } from 'vitest';
import {
  fireManager,
  managerWageExtra,
  migrateGame,
  MANAGER,
  advanceWeek,
  createCareer,
  getInitialManagerCandidates,
  infraWeekly,
  initialManagerCandidatesOf,
  managerRating,
  stdManagerWage,
  userClub,
  type CareerOptions,
} from '../engine';

const OPTS: CareerOptions[] = [
  { seed: 11 },
  { seed: 12, tier: 6 },
  { seed: 13, tier: 1 },
  { seed: 14, tier: 1 },
  { seed: 15, tier: 3 },
];

describe('Primer DT: candidatos iniciales', () => {
  it('3 candidatos determinísticos, Austero < Equilibrado < Exigente en nivel y sueldo (N6 y N1)', () => {
    for (const o of OPTS) {
      const a = getInitialManagerCandidates(o);
      expect(getInitialManagerCandidates(o)).toEqual(a);
      expect(a.map((c) => c.profile)).toEqual(['Austero', 'Equilibrado', 'Exigente', 'Formador', 'Veterano']);
      const [aus, eq, ex] = a; // (más opciones: además vienen Formador y Veterano)
      expect(aus!.rating).toBeLessThan(eq!.rating);
      expect(eq!.rating).toBeLessThan(ex!.rating);
      expect(aus!.wage).toBeLessThan(eq!.wage);
      expect(eq!.wage).toBeLessThan(ex!.wage);
      expect(aus!.manager.confidence).toBeGreaterThan(eq!.manager.confidence);
      expect(ex!.manager.confidence).toBeLessThan(eq!.manager.confidence);
      expect(eq!.wageDelta).toBe(0);
      expect(managerRating(eq!.manager)).toBe(eq!.rating);
    }
  });

  it('el Equilibrado es exactamente el DT por defecto y elegirlo da la misma partida', () => {
    for (const o of OPTS) {
      const def = createCareer(o);
      const [, eq] = initialManagerCandidatesOf(def);
      expect(eq!.manager).toEqual(userClub(def).manager);
      expect(JSON.stringify(createCareer({ ...o, initialManager: eq }))).toBe(JSON.stringify(def));
    }
  });

  it('sin initialManager la creación no cambia: misma semilla, mismo mundo, DT estándar', () => {
    const a = createCareer({ seed: 77 });
    const b = createCareer({ seed: 77 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const u = userClub(a);
    expect(u.manager.wageFactor).toBeUndefined();
    expect(u.manager.patience).toBeUndefined();
    expect(u.manager.confidence).toBe(MANAGER.startConfidence);
  });

  it('cada candidato queda firmado y su sueldo pesa en el gasto semanal real', () => {
    for (const tier of [6, 1] as const) {
      const base = createCareer({ seed: 21, tier });
      const baseInfra = infraWeekly(userClub(base));
      for (const c of initialManagerCandidatesOf(base)) {
        const g = createCareer({ seed: 21, tier, initialManager: c });
        const u = userClub(g);
        expect(u.manager).toEqual(c.manager);
        expect(infraWeekly(u) - baseInfra).toBeCloseTo(c.wageDelta, 6);
        expect(c.wage).toBeCloseTo(stdManagerWage(u.tier) * (c.manager.wageFactor ?? 1), 6);
        // El débito semanal de infraestructura y staff (caja y FFP) incluye la diferencia de sueldo.
        const before = u.ledger.infra ?? 0;
        advanceWeek(g, { auto: true });
        expect((u.ledger.infra ?? 0) - before).toBeCloseTo(infraWeekly(u), 6);
      }
    }
  });

  it('Austero más paciente y Exigente menos paciente que el estándar', () => {
    const base = createCareer({ seed: 31, tier: 4 });
    const [aus, , ex] = initialManagerCandidatesOf(base);
    expect(aus!.manager.patience).toBeLessThan(1);
    expect(ex!.manager.patience).toBeGreaterThan(1);
  });

  it('topes seguros: C/M/S y potencial dentro de 1–99 en N6 y N1, con el orden de nivel intacto', () => {
    for (const tier of [6, 1] as const) {
      for (let seed = 1; seed <= 60; seed++) {
        const [aus, eq, ex] = initialManagerCandidatesOf(createCareer({ seed, tier }));
        for (const c of [aus!, eq!, ex!]) {
          for (const v of [c.manager.C, c.manager.M, c.manager.S, c.manager.pot]) {
            expect(v).toBeGreaterThanOrEqual(1);
            expect(v).toBeLessThanOrEqual(99);
          }
        }
        expect(aus!.rating).toBeLessThan(eq!.rating);
        expect(eq!.rating).toBeLessThan(ex!.rating);
      }
    }
  });

  it('paciencia y sueldo persisten al guardar/cargar, y las partidas viejas usan 1,0', () => {
    const base = createCareer({ seed: 44, tier: 6 });
    const [aus, , ex] = initialManagerCandidatesOf(base);
    for (const c of [aus!, ex!]) {
      const g = createCareer({ seed: 44, tier: 6, initialManager: c });
      const loaded = migrateGame(JSON.parse(JSON.stringify(g)));
      expect(userClub(loaded).manager.patience).toBe(c.manager.patience);
      expect(userClub(loaded).manager.wageFactor).toBe(c.manager.wageFactor);
      expect(infraWeekly(userClub(loaded))).toBeCloseTo(infraWeekly(userClub(g)), 6);
    }
    // Partida previa a la Pasada 1: sin campos nuevos → sueldo estándar y paciencia 1,0 (mismo resultado que el Equilibrado).
    const old = createCareer({ seed: 44, tier: 6, initialManager: ex! });
    delete userClub(old).manager.patience;
    delete userClub(old).manager.wageFactor;
    const oldLoaded = migrateGame(JSON.parse(JSON.stringify(old)));
    expect(managerWageExtra(userClub(oldLoaded))).toBe(0);
    const ref = createCareer({ seed: 44, tier: 6, initialManager: ex! });
    userClub(ref).manager.patience = 1;
    userClub(ref).manager.wageFactor = 1;
    for (let w = 0; w < 12; w++) {
      advanceWeek(oldLoaded, { auto: true });
      advanceWeek(ref, { auto: true });
    }
    expect(userClub(oldLoaded).manager.confidence).toBeCloseTo(userClub(ref).manager.confidence, 9);
  });

  it('al despedir al primer DT, el nuevo vuelve a sueldo y paciencia estándar', () => {
    const base = createCareer({ seed: 52, tier: 5 });
    const [, , ex] = initialManagerCandidatesOf(base);
    const g = createCareer({ seed: 52, tier: 5, initialManager: ex! });
    fireManager(g);
    const m = userClub(g).manager;
    expect(m.patience).toBeUndefined();
    expect(m.wageFactor).toBeUndefined();
    expect(managerWageExtra(userClub(g))).toBe(0);
  });
});

