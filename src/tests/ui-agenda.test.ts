/**
 * UI de la agenda semanal y de la campaña con 3 tipos, con partidas del motor: qué muestra la casilla de Club en cada
 * caso, que la agenda nunca cuenta como pendiente y que cada tipo de campaña llega a la pantalla con su costo y motivo.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  advanceWeek,
  confirmPricing,
  createCareer,
  doAgenda,
  getAgenda,
  getCityCampaignQuotes,
  getUrgentDecisions,
  resolveDecision,
  startCityCampaign,
  userClub,
  CITY_CAMPAIGN,
  type AgendaId,
  type CampaignKind,
  type Game,
} from '../engine';
import { AgendaBody } from '../ui/club/Agenda';
import { AGENDA_DONE, thirdTile } from '../ui/club/agendaView';
import { CampaignBody, campaignRowSub, campaignState } from '../ui/club/Campaign';
import { flowItems } from '../ui/decisions/flow';
import { fmtExact } from '../ui/match/money';
import { TIPS, TIP_MAX_CHARS, tipChars } from '../ui/guide/tips';

const noop = () => undefined;
const html = (el: ReactElement): string => renderToStaticMarkup(el);
const text = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;

/** Partida en la semana `week` sin nada por resolver. */
function quiet(seed: number, tier: 6 | 4 | 1 = 4, week = 8): Game {
  const g = createCareer({ seed, tier });
  const settle = () => {
    if (g.week === 1 && !g.preseason.pricingDone) confirmPricing(g);
    for (const d of [...g.decisions]) resolveDecision(g, d.id, d.defaultOption);
  };
  while (g.week < week && !g.gameOver) {
    settle();
    advanceWeek(g, { auto: true });
  }
  settle();
  g.decisions = [];
  return g;
}

const agendaHtml = (g: Game, selected: AgendaId | null = null) => text(html(createElement(AgendaBody, { view: getAgenda(g), selected, onSelect: noop })));
const campaignHtml = (g: Game) => html(createElement(CampaignBody, { quotes: getCityCampaignQuotes(g), state: campaignState(g), selected: null, onSelect: noop }));

describe('casilla de Club', () => {
  it('sin pendientes ofrece la agenda, sin insignia ni tono de urgencia, y no suma pendientes', () => {
    const g = quiet(3);
    expect(flowItems(g)).toHaveLength(0);
    expect(getAgenda(g).available).toBe(true);
    const usable = getAgenda(g).options.filter((o) => o.available).length;
    expect(thirdTile(g)).toEqual({ title: 'Agenda', value: `Elegí 1 de ${usable}`, sub: 'Es opcional', badge: 0, opens: 'agenda' });
    expect(getUrgentDecisions(g).some((u) => /agenda/i.test(`${u.title} ${u.detail}`))).toBe(false);
  });

  it('hecha la jugada dice qué se hizo y la sigue abriendo', () => {
    const g = quiet(3);
    const o = getAgenda(g).options.find((x) => x.available)!;
    expect(doAgenda(g, o.id).ok).toBe(true);
    const tile = thirdTile(g);
    expect(tile).toMatchObject({ title: 'Agenda', value: AGENDA_DONE[o.id], badge: 0, opens: 'agenda' });
    expect(tile.sub).toBe(getAgenda(g).done!.pending ? 'Se define al jugar' : '');
    expect(flowItems(g)).toHaveLength(0);
  });

  it('con pendientes queda como siempre', () => {
    const g = createCareer({ seed: 3, tier: 4 });
    const n = flowItems(g).length;
    expect(n).toBeGreaterThan(0);
    expect(thirdTile(g)).toMatchObject({ title: 'Pendientes', value: `${n} por resolver`, badge: n, opens: 'flow' });
  });

  it('fuera de temporada o sin acciones dice «Al día»', () => {
    const g = quiet(3);
    g.week = 44;
    g.decisions = [];
    expect(getAgenda(g).available).toBe(false);
    if (flowItems(g).length === 0) expect(thirdTile(g)).toEqual({ title: 'Pendientes', value: 'Al día', sub: 'Nada que decidir', tone: 'good', badge: 0, opens: null });
  });
});

describe('subpantalla de la agenda', () => {
  it('lista las 3 acciones con su costo y trae pista, ganancia y riesgo en el detalle', () => {
    const g = quiet(3);
    const view = getAgenda(g);
    const out = agendaHtml(g);
    expect(out).toContain('hacés una o ninguna');
    for (const o of view.options) {
      expect(out).toContain(o.label);
      expect(out).toContain(o.hint);
      expect(out).toContain(o.risk);
      if (o.cost > 0) expect(out).toContain(fmtExact(-o.cost));
    }
    // Nada preseleccionado.
    expect(html(createElement(AgendaBody, { view, selected: null, onSelect: noop }))).not.toContain('aria-checked="true"');
  });

  it('cuenta lo que pasó o que se define en el partido, y después el resultado de la apuesta', () => {
    let seen = false;
    for (let seed = 1; seed <= 30 && !seen; seed++) {
      const g = quiet(seed, 4, 10);
      const bet = getAgenda(g).options.find((o) => o.bet && o.available);
      if (!bet || !doAgenda(g, bet.id).ok || !getAgenda(g).done?.pending) continue;
      expect(agendaHtml(g)).toContain('Se define en el partido de esta semana.');
      expect(agendaHtml(g)).toContain(getAgenda(g).done!.text);
      advanceWeek(g, { auto: true });
      expect(agendaHtml(g)).toContain(getAgenda(g).last!.text);
      seen = true;
    }
    expect(seen).toBe(true);
  });

  it('el consejo entra en el largo máximo', () => {
    expect(tipChars(TIPS.agenda)).toBeLessThanOrEqual(TIP_MAX_CHARS);
  });
});

describe('campaña en la ciudad con 3 tipos', () => {
  it('muestra los tres con su costo (una vez) y el motivo de los que no se pueden', () => {
    const reasons = new Set<CampaignKind>();
    for (const tier of [6, 4, 1] as const) {
      for (const week of [2, 8, 20]) {
        const g = quiet(5, tier, week);
        const quotes = getCityCampaignQuotes(g);
        const out = text(campaignHtml(g));
        expect(quotes).toHaveLength(3);
        for (const q of quotes) {
          expect(out).toContain(q.label);
          expect(count(out, fmtExact(-q.cost)), q.kind).toBe(1);
          if (!q.available) {
            expect(out).toContain(q.reason!);
            reasons.add(q.kind);
          }
        }
        expect(out).toContain('una sola por temporada');
      }
    }
    expect(reasons.size).toBeGreaterThan(0);
  });

  it('fuera de plazo dice el motivo una sola vez y no hay nada para elegir', () => {
    const g = quiet(5);
    g.week = CITY_CAMPAIGN.toWeek + 1;
    const out = campaignHtml(g);
    expect(count(text(out), getCityCampaignQuotes(g)[0]!.reason!)).toBe(1);
    expect(out).not.toContain('role="radio"');
    expect(campaignRowSub(g)).toBe('No disponible ahora');
  });

  it('la fila y la pantalla resumen disponible, en marcha y ya hecha', () => {
    const g = quiet(5, 4, 8);
    expect(campaignRowSub(g)).toBe('Disponible · una por temporada');
    const q = getCityCampaignQuotes(g).find((x) => x.available)!;
    expect(startCityCampaign(g, q.kind).ok).toBe(true);
    expect(campaignRowSub(g)).toBe(`En marcha · faltan ${CITY_CAMPAIGN.weeks} semanas`);
    expect(text(campaignHtml(g))).toContain(q.label);
    expect(text(campaignHtml(g))).toContain(`Faltan ${CITY_CAMPAIGN.weeks} semanas.`);
    userClub(g).campaign!.weeksLeft = 0;
    expect(campaignRowSub(g)).toBe('Ya hecha esta temporada');
    expect(text(campaignHtml(g))).toContain('la temporada que viene');
  });
});
