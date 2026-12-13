/**
 * Pulido visual: planteles sin "inicial + apellido" repetidos, 2–3 arqueros en el plantel inicial del usuario
 * y formato decimal con coma.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  VISUAL_POLISH,
  createCareer,
  fmtDecimal,
  nameKey,
  uniqueName,
  neededPosition,
  userClub,
  youthPlayer,
  type Club,
  type Game,
  type Tier,
} from '../engine';

const SEEDS = [1, 2, 3, 42, 777, 9001];
const TIERS_ALL: Tier[] = [1, 2, 3, 4, 5, 6];

function dupKeys(c: Club): string[] {
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const p of c.squad) {
    const k = nameKey(p.name);
    if (seen.has(k)) dups.push(k);
    seen.add(k);
  }
  return dups;
}

const keepers = (c: Club): number => c.squad.filter((p) => p.pos === 'POR').length;

/** Partidas de todas las divisiones; en la más baja, también sin `tier` (plantel propio del club sorteado). */
function careers(): { label: string; g: Game }[] {
  const out: { label: string; g: Game }[] = [];
  for (const seed of SEEDS) {
    out.push({ label: `seed ${seed} sin tier`, g: createCareer({ seed }) });
    for (const tier of TIERS_ALL) out.push({ label: `seed ${seed} N${tier}`, g: createCareer({ seed, tier }) });
  }
  return out;
}

describe('Nombres de jugadores', () => {
  it('nameKey es inicial + apellido, sin importar mayúsculas', () => {
    expect(nameKey('Jack Ashby')).toBe('j. ashby');
    expect(nameKey('James  Ashby')).toBe(nameKey('jack ashby'));
  });

  it('uniqueName corre el apellido si choca y deja igual el que no choca', () => {
    const squad = [{ name: 'Jack Ashby' }];
    expect(uniqueName('Tom Ashby', squad)).toBe('Tom Ashby');
    const fixed = uniqueName('James Ashby', squad);
    expect(nameKey(fixed)).not.toBe(nameKey('Jack Ashby'));
    expect(fixed.startsWith('James ')).toBe(true);
    // Determinístico: misma entrada, misma salida.
    expect(uniqueName('James Ashby', squad)).toBe(fixed);
  });

  it('sin inicial + apellido repetidos en ningún plantel generado (6 divisiones, varias semillas)', () => {
    for (const { label, g } of careers()) {
      for (const c of Object.values(g.clubs)) expect(dupKeys(c), `${label} · ${c.name}`).toEqual([]);
    }
  });

  it('los juveniles de la cantera (cierre) tampoco repiten nombres del plantel', () => {
    for (const seed of SEEDS) {
      const g = createCareer({ seed });
      for (const c of Object.values(g.clubs).slice(0, 30)) {
        for (let i = 0; i < 8; i++) c.squad.push(youthPlayer(g, c, neededPosition(c)));
        expect(dupKeys(c), `seed ${seed} · ${c.name}`).toEqual([]);
      }
    }
  });
});

describe('Arqueros del plantel inicial', () => {
  it(`el club del usuario arranca con ${VISUAL_POLISH.startKeepers.min}–${VISUAL_POLISH.startKeepers.max} arqueros en todas las divisiones`, () => {
    for (const { label, g } of careers()) {
      const n = keepers(userClub(g));
      expect(n, label).toBeGreaterThanOrEqual(VISUAL_POLISH.startKeepers.min);
      expect(n, label).toBeLessThanOrEqual(VISUAL_POLISH.startKeepers.max);
    }
  });

  it('el plantel inicial sigue siendo determinístico', () => {
    const a = createCareer({ seed: 5 });
    const b = createCareer({ seed: 5 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.week).toBe(1);
    expect(CALENDAR.weeks).toBe(52);
  });
});

describe('Formato decimal con coma', () => {
  it('usa coma decimal y punto de miles', () => {
    expect(fmtDecimal(40.6)).toBe('40,6');
    expect(fmtDecimal(40)).toBe('40,0');
    expect(fmtDecimal(87.25, 2)).toBe('87,25');
    expect(fmtDecimal(1234.5)).toBe('1.234,5');
    expect(fmtDecimal(-1.5)).toBe('−1,5');
    expect(fmtDecimal(3.14159, 0)).toBe('3');
  });
});
