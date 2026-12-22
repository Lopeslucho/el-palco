/** Plantel → Descanso y rotación: resumen, conteo de cansados y textos de la decisión de Copa. */
import { describe, expect, it } from 'vitest';
import { CALENDAR, LOAD, createCareer, getRotationInfo, loadPenalty, setRotation, userClub, type Game } from '../engine';
import { offerCupLineup } from '../engine/rotation';
import { restedText, rotationSummary } from '../ui/squad/RotationScreen';
import { TIPS, tipChars, TIP_MAX_CHARS } from '../ui/guide/tips';

const fresh = (): Game => createCareer({ seed: 11, tier: 4 });

describe('Descanso y rotación (pantalla)', () => {
  it('el resumen cuenta a todos los cansados, no solo a los que entran en la lista', () => {
    const g = fresh();
    expect(rotationSummary(getRotationInfo(g))).toBe('Equilibrado · nadie llega cansado');
    const squad = userClub(g).squad.filter((p) => p.injury === 0);
    squad.slice(0, 9).forEach((p) => (p.load = 70));
    const info = getRotationInfo(g);
    expect(info.tiredCount).toBe(userClub(g).squad.filter((p) => p.injury === 0 && loadPenalty(p) > 0).length);
    expect(info.tiredCount).toBeGreaterThan(info.tired.length);
    expect(info.tired.length).toBe(LOAD.rotation.tiredShown);
    expect(rotationSummary(info)).toBe(`Equilibrado · ${info.tiredCount} jugadores cansados`);
  });

  it('nombra a dos y cuenta el resto', () => {
    expect(restedText([])).toBe('nadie');
    expect(restedText(['A', 'B'])).toBe('A y B');
    expect(restedText(['A', 'B', 'C', 'D'])).toBe('A, B y 2 más');
  });

  it('el pedido se confirma sin números de confianza y después hay que esperar', () => {
    const g = fresh();
    const r = setRotation(g, 'cuidar');
    expect(r.ok).toBe(true);
    expect(r.message).not.toMatch(/\d/);
    expect(getRotationInfo(g).canChange).toBe(false);
    expect(getRotationInfo(g).reason).toContain('semana');
  });

  it('la decisión de Copa muestra sus tres opciones con frases completas y consejo la primera vez', () => {
    const g = fresh();
    g.week = CALENDAR.cupWeeks[1]!;
    g.cup.alive = [g.userId, ...g.cup.alive.filter((id) => id !== g.userId)];
    g.cup.round = 1;
    const d = offerCupLineup(g);
    expect(d).not.toBeNull();
    const options = (d as { options: { id: string; consequence: string }[] }).options;
    expect(options.map((o) => o.id)).toEqual(['titulares', 'mixto', 'suplentes']);
    for (const o of options) {
      expect(o.consequence, o.consequence).not.toMatch(/\d/);
      for (const part of o.consequence.split(' · ')) expect(part, part).toMatch(/^[A-ZÁÉÍÓÚ]/);
    }
    expect(tipChars(TIPS.cupLineup)).toBeLessThanOrEqual(TIP_MAX_CHARS);
  });
});
