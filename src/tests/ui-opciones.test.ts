/**
 * Elecciones de 4 o 5 opciones (modo compacto): una fila de 44 px por opción con el dinero una sola vez y,
 * debajo, el detalle de la elegida. Datos falsos solo acá.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COMPACT_FROM, CompactOptions, compactMoney, type OptionView } from '../ui/decisions/DecisionCard';

const view = (id: string, money: string, extra: Partial<OptionView> = {}): OptionView => ({
  id,
  label: `Opción ${id} con un rótulo bastante largo para probar el corte`,
  money,
  note: `Nota ${id}`,
  reaction: '',
  impact: '',
  why: '',
  ...extra,
});

describe('UI de elecciones con 4–5 opciones', () => {
  it('compactMoney deja el primer tramo en la fila y el resto en el detalle', () => {
    expect(compactMoney('Caja +£180.000 · Sueldos −£1.802/sem')).toEqual({ row: '+£180.000', rest: 'Sueldos −£1.802/sem' });
    expect(compactMoney('£295.500 por año')).toEqual({ row: '£295.500/año', rest: '' });
    expect(compactMoney('')).toEqual({ row: '', rest: '' });
  });

  it('cada opción es una fila elegible y su dinero aparece una sola vez', () => {
    expect(COMPACT_FROM).toBe(4);
    for (const n of [4, 5]) {
      const views = Array.from({ length: n }, (_, i) => view(String.fromCharCode(65 + i), `−£${(i + 1) * 1000}`, { impact: 'Moral 63→65', why: 'Por qué' }));
      const html = renderToStaticMarkup(createElement(CompactOptions, { views, selected: null, onSelect: () => undefined }));
      expect(html.split('role="radio"').length - 1).toBe(n);
      views.forEach((v) => expect(html.split(v.money).length - 1, v.id).toBe(1));
      expect(html).toContain('Tocá una opción');
    }
  });

  it('con una fila elegida marca aria-checked y deja visible solo su detalle', () => {
    const views = [view('A', '£0', { note: 'detalle-A' }), view('B', '+£5.000', { note: 'detalle-B' }), view('C', '£0'), view('D', '£0')];
    const html = renderToStaticMarkup(createElement(CompactOptions, { views, selected: 'B', onSelect: () => undefined }));
    expect(html.split('aria-checked="true"').length - 1).toBe(1);
    expect(html).toMatch(/class="col-start-1 row-start-1 min-w-0 "[^>]*><p[^>]*>detalle-B/);
    expect(html).toMatch(/invisible"[^>]*aria-hidden="true"><p[^>]*>detalle-A/);
  });
});
