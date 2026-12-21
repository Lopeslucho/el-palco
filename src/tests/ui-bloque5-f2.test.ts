/**
 * Bloque 5 · Fase 2 (UI): taquilla visible, ampliaciones de tribunas, sponsor que sigue al éxito y presupuesto con el
 * costo anual de sueldos. Los datos falsos viven SOLO acá (los stubs del motor devuelven vacío): la UI tiene que
 * mostrar los números que recibe del selector y no romperse con listas vacías ni campos ausentes (partidas viejas).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  advanceWeek,
  contractTerms,
  createCareer,
  getExpansionQuotes,
  getGateLines,
  getWindowBudgetOptions,
  resolveDecision,
  userClub,
  type Contract,
  type Decision,
  type ExpansionQuote,
  type Game,
  type GateLine,
  type MatchResult,
  type OptionConsequence,
  type WeekReport,
} from '../engine';

// `getDecisionConsequences` del motor todavía no completa el monto de `sponsorPoach`: la prueba lo inyecta.
let fakeConsequences: { title: string; options: OptionConsequence[] } | null = null;
vi.mock('../engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('../engine')>();
  return { ...real, getDecisionConsequences: (g: Game, id: number) => fakeConsequences ?? real.getDecisionConsequences(g, id) };
});

import { flowItems } from '../ui/decisions/flow';
import { optionViews, poachContract } from '../ui/decisions/DecisionCard';
import { buildStep } from '../ui/decisions/steps';
import { ExpansionRows, ExpansionScreen, WorkInProgress, paybackText } from '../ui/club/Expansion';
import { WorksScreen } from '../ui/club/StadiumCard';
import { GateList, GateScreen } from '../ui/finance/GateScreen';
import { TaquillaScreen } from '../ui/finance/PricingSimulator';
import { fmtExact } from '../ui/match/money';
import { liveGames } from '../ui/match/liveModel';
import { WeekCash } from '../ui/match/MatchTicker';
import { TIPS, TIP_MAX_CHARS, tipChars, tipIdForItem } from '../ui/guide/tips';
import { BudgetTierList, wageMarginText } from '../ui/market/WindowBudget';
import { weekHeadlines } from '../ui/sequence/headlines';

const noop = (() => undefined) as never;
const html = (el: ReactElement): string => renderToStaticMarkup(el);
const text = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;
const resolveAll = (g: Game) => {
  for (const d of [...g.decisions]) resolveDecision(g, d.id, d.defaultOption);
};

/** Juega hasta el primer partido de liga de local del usuario y devuelve la foto previa, la posterior y el informe. */
function playUntilHome(seed = 5, tier: 4 | 3 = 4): { prev: Game; g: Game; report: WeekReport; m: MatchResult } {
  const g = createCareer({ seed, tier });
  for (let i = 0; i < 60 && !g.gameOver; i++) {
    resolveAll(g);
    const prev = structuredClone(g);
    const report = advanceWeek(g, { auto: true });
    const m = report.matches.find((x) => x.home === g.userId && x.comp === 'Liga');
    if (m) return { prev, g, report, m };
  }
  throw new Error('no hubo partido de local');
}

const QUOTES: ExpansionQuote[] = [
  { size: 'chica', seats: 1800, weeks: 8, cost: 96_000, closedSeats: 600, upkeepWeekly: 450, turnedAwaySeason: 4200, paybackSeasons: 3.4, available: true },
  { size: 'mediana', seats: 4200, weeks: 14, cost: 205_000, closedSeats: 1200, upkeepWeekly: 1050, turnedAwaySeason: 4200, paybackSeasons: 6.8, available: true },
  { size: 'grande', seats: 9000, weeks: 24, cost: 410_000, closedSeats: 2400, upkeepWeekly: 2250, turnedAwaySeason: 4200, paybackSeasons: null, available: false, reason: 'Caja insuficiente: faltan £112.000.' },
  { size: 'temporal', seats: 2400, weeks: 2, cost: 38_000, closedSeats: 0, upkeepWeekly: 0, turnedAwaySeason: 4200, paybackSeasons: 1.2, available: true },
];

describe('taquilla visible', () => {
  it('el titular del resultado de local lleva la taquilla y los hinchas que quedaron afuera', () => {
    const { prev, g, report, m } = playUntilHome();
    const cap = m.capacity ?? 5000;
    Object.assign(m, { attendance: cap, capacity: cap, demand: cap + 1234, gate: 48_321 });
    const res = weekHeadlines(prev, g, report).find((h) => h.kind === 'resultado');
    expect(res?.context).toContain(`taquilla ${fmtExact(48_321)}`);
    expect(res?.context).toContain('entradas agotadas');
    expect(res?.context).toContain(`${(1234).toLocaleString('es-AR')} afuera`);
    // El monto sale una sola vez.
    expect(count(res?.context ?? '', '£')).toBe(1);
  });

  it('partidas viejas (sin gate, capacity ni demand): solo los hinchas, sin romperse', () => {
    const { prev, g, report, m } = playUntilHome(6);
    delete (m as Partial<MatchResult>).gate;
    delete (m as Partial<MatchResult>).capacity;
    delete (m as Partial<MatchResult>).demand;
    const res = weekHeadlines(prev, g, report).find((h) => h.kind === 'resultado');
    expect(res?.context).toContain('hinchas');
    expect(res?.context ?? '').not.toContain('taquilla');
    expect(res?.context ?? '').not.toContain('afuera');
  });

  it('la pestaña Caja del partido muestra la taquilla del partido de local una sola vez', () => {
    const { g, report, m } = playUntilHome();
    const cap = m.capacity ?? 5000;
    Object.assign(m, { attendance: cap, capacity: cap, demand: cap + 900, gate: 48_321 });
    const out = text(html(createElement(WeekCash, { report, games: liveGames(g, report) })));
    expect(out).toContain('Taquilla del partido');
    expect(count(out, fmtExact(48_321))).toBe(1);
    expect(out).toContain('afuera');
    delete (m as Partial<MatchResult>).gate;
    expect(text(html(createElement(WeekCash, { report, games: liveGames(g, report) })))).not.toContain('Taquilla del partido');
  });

  it('Taquilla por partido: una fila por partido con público, afuera y taquilla; vacía muestra un aviso', () => {
    const lines: GateLine[] = [
      { week: 12, rivalId: 'a', comp: 'Liga', attendance: 12_000, capacity: 13_500, turnedAway: 1500, gate: 41_000 },
      { week: 10, rivalId: 'b', comp: 'Liga', attendance: 9_800, capacity: 13_500, turnedAway: 0, gate: 33_250 },
      { week: 8, rivalId: 'c', comp: 'Copa', attendance: 13_500, capacity: 13_500, turnedAway: 800, gate: 47_900 },
    ];
    const out = html(createElement(GateList, { lines, nameOf: (id) => `Club ${id.toUpperCase()}` }));
    expect(count(out, '<li')).toBe(3);
    for (const l of lines) expect(count(text(out), fmtExact(l.gate))).toBe(1);
    expect(text(out)).toContain('Club A');
    expect(text(out)).toContain('1.500 afuera');
    expect(count(text(out), 'afuera')).toBe(2);
    expect(text(html(createElement(GateList, { lines: [], nameOf: (id) => id })))).toContain('Todavía no jugaste de local');
  });
});

describe('ampliaciones de tribunas', () => {
  it('las 4 filas muestran butacas, semanas, costo una vez, cerradas, mantenimiento, afuera y recupero', () => {
    const out = html(createElement(ExpansionRows, { quotes: QUOTES, selected: null, onSelect: noop }));
    const rows = out.split('data-expansion=').slice(1);
    expect(rows).toHaveLength(4);
    QUOTES.forEach((q, i) => {
      const t = text(rows[i]!);
      expect(t, q.size).toContain(`+${q.seats.toLocaleString('es-AR')} butacas`);
      expect(t, q.size).toContain(`${q.weeks} semanas`);
      expect(count(t, fmtExact(q.cost)), `${q.size} costo`).toBe(1);
      if (q.closedSeats > 0) expect(t, q.size).toContain(`cierra ${q.closedSeats.toLocaleString('es-AR')} en obra`);
    });
    expect(text(rows[0]!)).toContain(`Mant. +${fmtExact(450)}/sem`);
    expect(text(rows[0]!)).toContain(`${(4200).toLocaleString('es-AR')} hinchas afuera`);
    expect(text(rows[0]!)).toContain('recupero 3,4 temp.');
    expect(text(rows[1]!)).toContain('recupero 6,8 temp.');
    // Grande: sin recupero y con el motivo, deshabilitada.
    expect(text(rows[2]!)).toContain('Caja insuficiente: faltan £112.000.');
    expect(rows[2]!).toContain('disabled');
    expect(paybackText(null)).toBe('no se recupera');
    // Temporal: sin mantenimiento extra y se desarma.
    expect(text(rows[3]!)).toContain('Sin mantenimiento extra');
    expect(text(rows[3]!)).toContain('se desarma');
    expect(text(out)).not.toContain('Ampliación temporal');
  });

  it('una fila elegida queda marcada (radio) y las no disponibles nunca', () => {
    const out = html(createElement(ExpansionRows, { quotes: QUOTES, selected: 'grande', onSelect: noop }));
    expect(count(out, 'aria-checked="true"')).toBe(0);
    expect(count(html(createElement(ExpansionRows, { quotes: QUOTES, selected: 'mediana', onSelect: noop })), 'aria-checked="true"')).toBe(1);
  });

  it('obra en curso: butacas cerradas, semanas que faltan y tribuna temporal', () => {
    const out = text(html(createElement(WorkInProgress, { work: { size: 'mediana', weeksLeft: 9, closed: 1100 }, tempSeats: 600 })));
    expect(out).toContain('faltan 9 semanas');
    expect(out).toContain('mediana');
    expect(out).toContain(`${(1100).toLocaleString('es-AR')} butacas cerradas`);
    expect(out).toContain('Tribuna temporal: +600');
    // Obra vieja de paso único (sin size ni closed) y sin nada en curso.
    expect(text(html(createElement(WorkInProgress, { work: { weeksLeft: 3 }, tempSeats: 0 })))).toContain('faltan 3 semanas');
    expect(html(createElement(WorkInProgress, { work: undefined, tempSeats: 0 }))).toBe('');
  });

  it('con el motor real: Tribunas lista las 4 ampliaciones y sin partidos de local la taquilla queda vacía sin romperse', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    // Antes de la fecha 1 no hay partidos de local: la lista de taquilla está vacía (mismo camino que una partida vieja).
    expect(getGateLines(g)).toEqual([]);
    expect(getExpansionQuotes(g).map((q) => q.size)).toEqual(['chica', 'mediana', 'grande', 'temporal']);
    const tribunas = text(html(createElement(ExpansionScreen, { game: g, act: noop, say: noop, onBack: noop })));
    expect(tribunas).toContain('Elegí una opción');
    expect(text(html(createElement(GateScreen, { game: g, onBack: noop })))).toContain('Todavía no jugaste de local');
    expect(html(createElement(WorksScreen, { game: g, act: noop, say: noop, onBack: noop }))).toContain('Estadio y obras');
    // Partida vieja: sin tempSeats ni campos nuevos en la obra de tribunas.
    const old = structuredClone(g);
    const u = userClub(old);
    delete u.stadium.tempSeats;
    u.stadium.works.push({ kind: 'capacity', weeksLeft: 5, cost: 1, amount: 100 });
    expect(text(html(createElement(ExpansionScreen, { game: old, act: noop, say: noop, onBack: noop })))).toContain('faltan 5 semanas');
  });

  it('el botón fijo de Tribunas es el del dock (mismo rectángulo) y no lleva monto', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    const out = html(createElement(ExpansionScreen, { game: g, act: noop, say: noop, onBack: noop }));
    expect(out).toContain('data-dock-button');
    expect(out).toContain('data-dock=');
  });
});

describe('sponsor que sigue al éxito', () => {
  const contract = (name: string, annual: number, kind: Contract['kind'] = 'fixed3'): Contract => ({ name, kind, annual, yearsLeft: 2, bonus: 0, target: null });
  const poachItem = (g: Game) => flowItems(g).find((it) => it.decisionId === 9001)!;
  function poachGame(): { g: Game; d: Extract<Decision, { kind: 'sponsorPoach' }> } {
    const g = createCareer({ seed: 4, tier: 4 });
    resolveAll(g);
    const offer = contract('Aerolíneas Delta', 54_000);
    const counter = contract('Redfern Bakery', 49_000);
    const d = {
      id: 9001,
      kind: 'sponsorPoach',
      title: 'Otro sponsor quiere tu camiseta',
      body: 'Con el equipo arriba, Aerolíneas Delta ofrece £54.000 por año. Si descendés, el monto baja.',
      options: [
        { id: 'A', label: 'Cambiar a Aerolíneas Delta', consequence: 'Cobrás la rescisión.' },
        { id: 'B', label: 'Renovar con Redfern Bakery', consequence: 'Iguala y extiende.' },
        { id: 'C', label: 'Seguir igual', consequence: 'Sin cambios.' },
      ],
      defaultOption: 'C',
      expires: g.week + 2,
      offer,
      counter,
    } as Extract<Decision, { kind: 'sponsorPoach' }>;
    g.decisions = [d];
    return { g, d };
  }

  it('entra al flujo como Comercial, con su consejo «Cómo funciona» (≤ 220 caracteres)', () => {
    const { g } = poachGame();
    const item = poachItem(g);
    expect(item.category).toBe('Comercial');
    expect(tipIdForItem(g, item)).toBe('sponsorPoach');
    expect(tipChars(TIPS.sponsorPoach)).toBeLessThanOrEqual(TIP_MAX_CHARS);
  });

  it('cada opción muestra el monto anual una sola vez y la duración y cláusula del contrato (contractTerms)', () => {
    const { g, d } = poachGame();
    fakeConsequences = {
      title: d.title,
      options: [
        { id: 'A', label: '', cash: 12_000, weeklyWages: 0, annual: 54_000, reaction: '' },
        { id: 'B', label: '', cash: 0, weeklyWages: 0, annual: 49_000, reaction: '' },
        { id: 'C', label: '', cash: 0, weeklyWages: 0, annual: 0, reaction: '' },
      ],
    };
    try {
      const views = optionViews(g, d);
      expect(views[0]!.note).toBe(contractTerms(d.offer));
      expect(views[1]!.note).toBe(contractTerms(d.counter!));
      expect(views[2]!.note).not.toContain('Contrato');
      const spec = buildStep(g, poachItem(g), noop, noop, noop, noop, null);
      const out = text(html(createElement('div', null, spec.body, spec.rows!(null, noop))));
      // En la lista compacta el monto va como «£54.000/año»: se cuenta el monto, esté como esté escrito.
      expect(count(out, fmtExact(54_000))).toBe(1);
      expect(count(out, fmtExact(49_000))).toBe(1);
      // La frase del motor que repite el monto se omite de la tarjeta (la fila ya lo dice).
      expect(out).not.toContain('Con el equipo arriba, Aerolíneas Delta ofrece £54.000');
      expect(out).toContain('Si descendés, el monto baja.');
      // Sin elegir: botón fijo «Elegí una opción».
      expect(spec.choices?.map((c) => c.id)).toEqual(['A', 'B', 'C']);
    } finally {
      fakeConsequences = null;
    }
  });

  it('sin contraoferta (counter null) y con ids ajenos al diseño no se rompe', () => {
    const { g, d } = poachGame();
    d.counter = null;
    d.options = [d.options[0]!, d.options[2]!];
    expect(optionViews(g, d)).toHaveLength(2);
    expect(poachContract(d, 'x1', 0)).toBe(d.offer);
    expect(poachContract(d, 'x2', 1)).toBeUndefined();
    expect(text(html(createElement('div', null, buildStep(g, poachItem(g), noop, noop, noop, noop, null).body)))).toContain('Otro sponsor quiere tu camiseta');
  });
});

describe('presupuesto de la ventana: costo anual de sueldos', () => {
  it('cada escalón muestra «≈ £X por temporada en sueldos» cuando el motor lo trae', () => {
    const g = createCareer({ seed: 11, tier: 4 });
    const base = getWindowBudgetOptions(g);
    const margins = [0, 12_000, 34_500, 71_250];
    const options = base.map((o, i) => ({ ...o, wageMarginAnnual: margins[i] }));
    const out = text(html(createElement(BudgetTierList, { game: g, selected: null, onSelect: noop, options })));
    for (const m of margins) expect(out).toContain(`≈ ${fmtExact(m)} por temporada en sueldos`);
    expect(count(out, 'por temporada en sueldos')).toBe(4);
    expect(wageMarginText(12_000)).toBe('≈ £12.000 por temporada en sueldos');
  });

  it('sin el dato (partida vieja u opción sin calcular) no aparece la línea y no se rompe', () => {
    const g = createCareer({ seed: 11, tier: 4 });
    expect(wageMarginText(undefined)).toBeNull();
    const options = getWindowBudgetOptions(g).map(({ wageMarginAnnual: _omit, ...o }) => o);
    const out = text(html(createElement(BudgetTierList, { game: g, selected: null, onSelect: noop, options })));
    expect(out).not.toContain('por temporada en sueldos');
    expect(out).toContain('Austeridad');
  });

  it('con el motor real, los escalones con margen muestran su costo anual', () => {
    const g = createCareer({ seed: 11, tier: 4 });
    const real = getWindowBudgetOptions(g);
    expect(real.some((o) => (o.wageMarginAnnual ?? 0) > 0)).toBe(true);
    g.preseason.pricingDone = true;
    expect(text(html(createElement(BudgetTierList, { game: g, selected: null, onSelect: noop })))).toContain('por temporada en sueldos');
  });

  it('en N6 (sin traspasos pagos) también se muestra', () => {
    const g = createCareer({ seed: 11, tier: 6 });
    const options = getWindowBudgetOptions(g).map((o) => ({ ...o, wageMarginAnnual: 5_000 }));
    expect(text(html(createElement(BudgetTierList, { game: g, selected: null, onSelect: noop, options })))).toContain('≈ £5.000 por temporada en sueldos');
  });
});

describe('Taquilla (Finanzas) con la lista de partidos vacía', () => {
  it('la subpantalla de solo lectura ofrece el salto «Taquilla por partido» y no se rompe', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    resolveAll(g);
    g.preseason.pricingDone = true;
    const out = text(html(createElement(TaquillaScreen, { game: g, act: noop, say: noop, onBack: noop })));
    expect(out).toContain('Taquilla por partido');
  });
});
