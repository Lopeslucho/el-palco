/**
 * Fase 2.3 — Cesiones al cierre en dos pasadas: todos los cedidos (entrantes y salientes) vuelven a su club antes
 * de evolucionar, así envejecen, evolucionan y descuentan contrato igual sin importar el orden de `g.clubs`.
 */
import { describe, expect, it } from 'vitest';
import {
  PLAYERS,
  advanceClosing,
  advanceWeek,
  createCareer,
  releaseRemainingExpired,
  resolveDecision,
  userClub,
  type Club,
  type Game,
  type Player,
} from '../engine';
import { BOTS } from './bots';

const clone = (g: Game): Game => JSON.parse(JSON.stringify(g)) as Game;

function decideAll(g: Game): void {
  let guard = 0;
  while (g.decisions.length > 0 && guard++ < 50) {
    const d = g.decisions[0];
    if (!d) break;
    resolveDecision(g, d.id, BOTS.competent.decide(g, d));
  }
}

/** Partida lista para entrar al Paso 2 del cierre (veredicto ya resuelto). */
function atVerdict(seed: number): Game {
  const g = createCareer({ seed, tier: 5 });
  let guard = 0;
  while (!g.closing && !g.gameOver && guard++ < 60) {
    BOTS.competent.week(g);
    decideAll(g);
    advanceWeek(g);
  }
  if (!g.closing || g.closing.step !== 'STEP_1_VERDICT') throw new Error('sin cierre en el Paso 1');
  return g;
}

let base: Game | null = null;
const fresh = (): Game => clone((base ??= atVerdict(7)));

let nextId = 7_000_000;

/** Joven con mucho potencial: evoluciona seguro (+2 a +5,5 por 20 años), no se retira y le quedan 3 años. */
function prospect(club: Club): Player {
  const p = structuredClone(club.squad.find((x) => !x.loanFrom && x.pos === 'MED') ?? (club.squad[0] as Player));
  p.id = nextId++;
  p.age = 19;
  p.ovr = 50;
  p.pot = 90;
  p.years = 3;
  p.isIdol = false;
  p.apps = 0;
  p.youth = false;
  p.noRenew = false;
  p.loanFrom = null;
  p.loanTo = null;
  p.loanShare = 1;
  delete p.loanCover;
  return p;
}

const allClubs = (g: Game): Club[] => Object.values(g.clubs);
const holders = (g: Game, id: number): Club[] => allClubs(g).filter((c) => c.squad.some((p) => p.id === id));
const find = (c: Club, id: number): Player | undefined => c.squad.find((p) => p.id === id);

/** Cede `p` del club `origin` al club `dest` como cesión entrante (`loanFrom`), sin tocar el RNG. */
function loanIn(origin: Club, dest: Club, p: Player): void {
  p.loanFrom = origin.id;
  p.loanShare = PLAYERS.loanWageShare;
  dest.squad.push(p);
}

function expectDeveloped(c: Club, id: number): void {
  const p = find(c, id);
  expect(p, `jugador ${id} en ${c.id}`).toBeDefined();
  const q = p as Player;
  expect(q.age).toBe(20);
  expect(q.years).toBe(2);
  expect(q.ovr).toBeGreaterThan(50);
  expect(q.loanFrom ?? null).toBeNull();
  expect(q.loanShare).toBe(1);
}

describe('Fase 2.3 — cesiones al cierre en dos pasadas', () => {
  it('cedido del PRIMER club de g.clubs al ÚLTIMO y del ÚLTIMO al PRIMERO: vuelven y evolucionan, envejecen y descuentan contrato', () => {
    const g = fresh();
    const clubs = allClubs(g).filter((c) => !c.isUser);
    const first = clubs[0] as Club;
    const last = clubs[clubs.length - 1] as Club;
    expect(first.id).not.toBe(last.id);
    const a = prospect(first);
    const b = prospect(last);
    // a: sale de `first` (ya sin él) y juega en `last`; b al revés.
    loanIn(first, last, a);
    loanIn(last, first, b);
    expect(advanceClosing(g).ok).toBe(true);
    expectDeveloped(first, a.id);
    expectDeveloped(last, b.id);
    expect(holders(g, a.id).map((c) => c.id)).toEqual([first.id]);
    expect(holders(g, b.id).map((c) => c.id)).toEqual([last.id]);
  });

  it('el resultado es el mismo con cualquier posición del origen: evoluciona exactamente igual que un jugador propio', () => {
    // Control: el mismo perfil, propio en su club (sin cesión). Los dos tienen las mismas reglas, así que
    // la ganancia de OVR cae en el mismo rango y el contrato baja lo mismo.
    const g = fresh();
    const clubs = allClubs(g).filter((c) => !c.isUser);
    const first = clubs[0] as Club;
    const last = clubs[clubs.length - 1] as Club;
    const loaned = prospect(first);
    const control = prospect(first);
    first.squad.push(control);
    loanIn(first, last, loaned);
    advanceClosing(g);
    const l = find(first, loaned.id) as Player;
    const c = find(first, control.id) as Player;
    expect([l.age, l.years]).toEqual([c.age, c.years]);
    const coachMax = 0.8 + 100 / 250;
    for (const x of [l, c]) {
      expect(x.ovr - 50).toBeGreaterThanOrEqual(2 * 0.8 - 1e-9);
      expect(x.ovr - 50).toBeLessThanOrEqual(5.5 * coachMax * (1 + first.stadium.academy * 0.04) + 1);
    }
  });

  it('cedido del usuario (loanTo) vuelve, evoluciona y envejece; su titularidad cuenta para el ídolo', () => {
    const g = fresh();
    const u = userClub(g);
    const p = prospect(u);
    p.apps = 38; // titular absoluto
    p.loanTo = (allClubs(g).find((c) => !c.isUser) as Club).id;
    p.loanCover = 0.5;
    u.loanedOut = [p];
    advanceClosing(g);
    expectDeveloped(u, p.id);
    const q = find(u, p.id) as Player;
    expect(q.loanTo ?? null).toBeNull();
    expect(q.loanCover).toBeUndefined();
    expect(u.loanedOut ?? []).toHaveLength(0);
    expect(q.starterSeasons).toBe(1);
  });

  it('cedido ENTRANTE del usuario vuelve a su origen antes de los ídolos del usuario, y evoluciona allá', () => {
    for (const where of ['first', 'last'] as const) {
      const g = fresh();
      const ai = allClubs(g).filter((c) => !c.isUser);
      const origin = (where === 'first' ? ai[0] : ai[ai.length - 1]) as Club;
      const u = userClub(g);
      const p = prospect(origin);
      p.apps = 38;
      loanIn(origin, u, p);
      advanceClosing(g);
      expectDeveloped(origin, p.id);
      expect(find(u, p.id)).toBeUndefined();
      expect(p.starterSeasons ?? 0).toBe(0);
      expect(holders(g, p.id)).toHaveLength(1);
    }
  });

  it('sin duplicados ni pérdidas: todo jugador previo sigue en un solo plantel, vencido pendiente o se fue por retiro / contrato', () => {
    const g = fresh();
    const ai = allClubs(g).filter((c) => !c.isUser);
    const u = userClub(g);
    // Mezcla de cesiones: salientes del usuario, entrantes del usuario, y entre clubs de la IA en ambos sentidos.
    const out = prospect(u);
    out.loanTo = (ai[1] as Club).id;
    out.loanCover = 0.5;
    u.loanedOut = [out];
    const inU = prospect(ai[2] as Club);
    loanIn(ai[2] as Club, u, inU);
    const a = prospect(ai[0] as Club);
    loanIn(ai[0] as Club, ai[ai.length - 1] as Club, a);
    const b = prospect(ai[ai.length - 1] as Club);
    loanIn(ai[ai.length - 1] as Club, ai[0] as Club, b);
    const before = new Map<number, Player>();
    for (const c of allClubs(g)) for (const p of [...c.squad, ...(c.loanedOut ?? [])]) before.set(p.id, structuredClone(p));
    advanceClosing(g);
    const seen = new Map<number, number>();
    for (const c of allClubs(g)) {
      for (const p of c.squad) {
        seen.set(p.id, (seen.get(p.id) ?? 0) + 1);
        expect(p.loanFrom ?? null).toBeNull();
        expect(p.loanTo ?? null).toBeNull();
      }
      expect(c.loanedOut ?? []).toHaveLength(0);
    }
    const expired = new Set((g.closing?.expired ?? []).map((p) => p.id));
    const retiredIdols = new Set((g.closing?.retiredIdols ?? []).map((r) => r.playerId));
    for (const [id, n] of seen) expect(n, `jugador ${id} duplicado`).toBe(1);
    for (const [id, p0] of before) {
      if (seen.has(id) || expired.has(id) || retiredIdols.has(id)) continue;
      // Solo pudo irse por retiro (edad) o por fin de contrato.
      const gone = p0.age + 1 >= PLAYERS.retireFrom || p0.years <= 1;
      expect(gone, `jugador ${id} (edad ${p0.age}, años ${p0.years}) se perdió sin motivo`).toBe(true);
    }
    for (const p of [out, inU, a, b]) expect(seen.get(p.id)).toBe(1);
  });

  it('JSON ida y vuelta a mitad del cierre da el mismo estado, y avanzar desde la copia da el mismo resultado', () => {
    const g = fresh();
    const ai = allClubs(g).filter((c) => !c.isUser);
    loanIn(ai[0] as Club, ai[ai.length - 1] as Club, prospect(ai[0] as Club));
    advanceClosing(g);
    const mid = JSON.stringify(g);
    const copy = JSON.parse(mid) as Game;
    expect(JSON.stringify(copy)).toBe(mid);
    // Ambos pasan al Paso 3 con las mismas decisiones: mismo estado final.
    for (const x of [g, copy]) releaseRemainingExpired(x);
    advanceClosing(g, { auto: true });
    advanceClosing(copy, { auto: true });
    expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  });

  it('determinismo: la misma partida armada dos veces da el mismo resultado', () => {
    const run = (): string => {
      const g = fresh();
      const ai = allClubs(g).filter((c) => !c.isUser);
      loanIn(ai[0] as Club, ai[ai.length - 1] as Club, prospect(ai[0] as Club));
      nextId = 7_000_000;
      advanceClosing(g);
      return JSON.stringify(g);
    };
    nextId = 7_000_000;
    const a = run();
    const b = run();
    expect(b).toBe(a);
  });
});
