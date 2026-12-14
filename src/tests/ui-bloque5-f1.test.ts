/**
 * Bloque 5 · Fase 1 (UI): titulares de la semana, botón fijo y reglas de «elegir y confirmar».
 */
import { describe, expect, it } from 'vitest';
import { advanceWeek, createCareer, resolveDecision, type Game } from '../engine';
import { MAX_HEADLINES, cashAlertChanged, weekHeadlines } from '../ui/sequence/headlines';
import { dockFor, type StepSpec } from '../ui/decisions/steps';

const resolveAll = (g: Game) => {
  for (const d of [...g.decisions]) resolveDecision(g, d.id, d.defaultOption);
};

describe('weekHeadlines', () => {
  it('una semana sin novedades no cuesta pantallas extra', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    resolveAll(g);
    advanceWeek(g);
    const prev = structuredClone(g);
    resolveAll(g);
    const report = advanceWeek(g);
    expect(report.matches.some((m) => m.home === g.userId || m.away === g.userId)).toBe(false);
    expect(weekHeadlines(prev, g, report).filter((h) => h.kind !== 'otras' || (h.items?.length ?? 0) > 0)).toHaveLength(report.news.length > 0 ? 1 : 0);
  });

  it('nunca pasa de 4 titulares (más una tarjeta «Otras novedades») y el resultado va con su marcador', () => {
    const g = createCareer({ seed: 9, tier: 3 });
    let sawResult = false;
    for (let i = 0; i < 60 && !g.gameOver && g.week < 43; i++) {
      resolveAll(g);
      const prev = structuredClone(g);
      const report = advanceWeek(g, { auto: true });
      const hs = weekHeadlines(prev, g, report);
      expect(hs.filter((h) => h.kind !== 'otras').length).toBeLessThanOrEqual(MAX_HEADLINES);
      expect(hs.filter((h) => h.kind === 'otras').length).toBeLessThanOrEqual(1);
      for (const h of hs.filter((x) => x.kind === 'resultado')) {
        sawResult = true;
        expect(h.figure?.type).toBe('score');
      }
    }
    expect(sawResult).toBe(true);
  });

  it('la alerta de caja no se repite: una foto idéntica nunca la dispara', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    expect(cashAlertChanged(g, g)).toBe(false);
    g.clubs[g.userId]!.balance = -9_999_999;
    expect(cashAlertChanged(g, structuredClone(g))).toBe(false);
  });
});

describe('botón fijo: elegir y confirmar', () => {
  const spec = (choices?: StepSpec['choices']): StepSpec => ({ body: null, choices, confirm: () => undefined });

  it('sin elección dice «Elegí una opción» y está deshabilitado (nunca confirma una decisión con opciones)', () => {
    const s = spec([{ id: 'a', confirmLabel: 'Aceptar' }, { id: 'b', confirmLabel: 'Rechazar' }]);
    expect(dockFor(s, null)).toEqual({ label: 'Elegí una opción', disabled: true });
    expect(dockFor(s, 'zzz').disabled).toBe(true);
  });

  it('con una fila elegida dice «Confirmar · opción» y, si corresponde, lleva el monto', () => {
    const s = spec([{ id: 'a', confirmLabel: 'Fijar precios', money: '+£1.000' }, { id: 'b', confirmLabel: 'Otra' }]);
    expect(dockFor(s, 'a')).toEqual({ label: 'Confirmar · Fijar precios', money: '+£1.000' });
  });

  it('una fila deshabilitada no se puede confirmar', () => {
    const s = spec([{ id: 'a', confirmLabel: 'Alto', disabled: true }]);
    expect(dockFor(s, 'a').disabled).toBe(true);
  });

  it('las tarjetas informativas avanzan con «Continuar»', () => {
    expect(dockFor(spec(), null)).toEqual({ label: 'Continuar' });
  });
});
