/** «Cómo funciona»: qué consejo corresponde a cada ítem de la cola, una sola vez por carrera, y el guardado por carrera. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALENDAR, advanceWeek, createCareer, getUrgentDecisions, resolveDecision, userClub, type Game } from '../engine';
import { flowItems, type FlowItem } from '../ui/decisions/flow';
import {
  EMPTY_GUIDE,
  TIPS,
  TIP_MAX_CHARS,
  dueTip,
  markSeen,
  objectiveDue,
  objectiveSeenKey,
  resetTips,
  tipChars,
  tipIdForHeadline,
  tipIdForItem,
  type TipId,
} from '../ui/guide/tips';
import { guideKey, loadGuide, saveGuide } from '../ui/storage';
import type { Headline } from '../ui/sequence/headlines';

const fakeStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe('consejos: contenido', () => {
  it('cada consejo tiene título y 2–3 líneas, y no pasa de 220 caracteres en total', () => {
    expect(Object.keys(TIPS).sort()).toEqual(['agenda', 'bid', 'budget', 'closing', 'cupLineup', 'dilemma', 'pricing', 'proposal', 'rescue', 'sponsor', 'sponsorPoach']);
    for (const t of Object.values(TIPS)) {
      expect(t.title.length, t.id).toBeGreaterThan(0);
      expect(t.lines.length, t.id).toBeGreaterThanOrEqual(2);
      expect(t.lines.length, t.id).toBeLessThanOrEqual(3);
      expect(tipChars(t), `${t.id}: ${tipChars(t)} caracteres`).toBeLessThanOrEqual(TIP_MAX_CHARS);
    }
  });

  it('los números del texto salen de las constantes del motor', () => {
    expect(TIPS.proposal.lines.join(' ')).toContain('hasta 2 rondas');
    expect(TIPS.proposal.lines.join(' ')).toContain('3 de confianza');
    expect(TIPS.budget.lines.join(' ')).toContain('Austeridad, Bajo, Medio, Alto');
    expect(TIPS.budget.lines.join(' ')).toContain('hasta 4 pedidos');
    expect(TIPS.dilemma.lines.join(' ')).toContain('2 semanas');
    expect(TIPS.rescue.lines.join(' ')).toContain('4 semanas de Administración');
  });
});

describe('consejos: qué ítem dispara cuál', () => {
  it('pretemporada de la Sem 1: abonos, sponsor y presupuesto', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const ids = flowItems(g).map((it) => tipIdForItem(g, it));
    expect(ids).toContain('pricing');
    expect(ids).toContain('sponsor');
    expect(ids).toContain('budget');
    for (const it of flowItems(g)) {
      if (it.kind === 'pricing') expect(tipIdForItem(g, it)).toBe('pricing');
      if (it.kind === 'budget') expect(tipIdForItem(g, it)).toBe('budget');
    }
  });

  it('pedidos del DT, ofertas y dilemas de una temporada corrida tienen su consejo; el naming y las renovaciones no', () => {
    const seen = new Set<TipId | null>();
    for (const seed of [31, 32, 33]) {
      const g = createCareer({ seed, tier: 4 });
      for (let i = 0; i < 44 && !g.closing && !g.gameOver; i++) {
        for (const it of flowItems(g)) {
          const id = tipIdForItem(g, it);
          seen.add(id);
          const d = g.decisions.find((x) => x.id === it.decisionId);
          if (d?.kind === 'naming' || d?.kind === 'renewal') expect(id).toBeNull();
          if (d?.kind === 'proposal') expect(id).toBe('proposal');
          if (d?.kind === 'bid') expect(id).toBe('bid');
          if (d?.kind === 'dilemma') expect(id).toBe('dilemma');
          if (d?.kind === 'sponsor') expect(id).toBe('sponsor');
        }
        for (const d of [...g.decisions]) resolveDecision(g, d.id, d.defaultOption);
        void getUrgentDecisions(g);
        advanceWeek(g);
      }
    }
    expect(seen.has('proposal')).toBe(true);
  });

  it('la alerta de caja con medidas de rescate dispara el consejo de quiebra; los otros titulares no', () => {
    const base = { key: 'k', tone: 'neutral', eyebrow: '', figure: null, title: '' } as const;
    expect(tipIdForHeadline({ ...base, kind: 'caja', rescue: true } as Headline)).toBe('rescue');
    expect(tipIdForHeadline({ ...base, kind: 'resultado' } as Headline)).toBeNull();
    expect(tipIdForHeadline({ ...base, kind: 'caja' } as Headline)).toBeNull();
  });

  it('un ítem sin decisión (ya resuelta) no tiene consejo', () => {
    const g = createCareer({ seed: 5, tier: 3 });
    const ghost: FlowItem = { key: 'd999', kind: 'decision', decisionId: 999, category: 'Dilema', weeksLeft: null };
    expect(tipIdForItem(g, ghost)).toBeNull();
  });
});

describe('consejos: una sola vez por carrera', () => {
  it('se muestra hasta que se marca visto; después no vuelve', () => {
    let s = EMPTY_GUIDE;
    expect(dueTip(s, 'pricing')?.id).toBe('pricing');
    expect(dueTip(s, null)).toBeNull();
    s = markSeen(s, 'pricing');
    expect(dueTip(s, 'pricing')).toBeNull();
    expect(dueTip(s, 'sponsor')?.id).toBe('sponsor');
    expect(markSeen(s, 'pricing')).toBe(s);
  });

  it('«Consejos: No» los apaga; «Volver a ver» los reactiva y olvida los vistos (el objetivo por temporada se conserva)', () => {
    let s = markSeen(markSeen(EMPTY_GUIDE, 'pricing'), objectiveSeenKey(1));
    s = { ...s, enabled: false };
    expect(dueTip(s, 'sponsor')).toBeNull();
    s = resetTips(s);
    expect(s.enabled).toBe(true);
    expect(dueTip(s, 'pricing')?.id).toBe('pricing');
    expect(s.seen).toEqual([objectiveSeenKey(1)]);
  });

  it('el objetivo sale una vez por temporada, solo en la pretemporada', () => {
    const g = createCareer({ seed: 8, tier: 4 });
    const end = CALENDAR.preseason[1];
    expect(objectiveDue(EMPTY_GUIDE, g, end)).toBe(true);
    const s = markSeen(EMPTY_GUIDE, objectiveSeenKey(g.season));
    expect(objectiveDue(s, g, end)).toBe(false);
    expect(objectiveDue(s, { ...g, season: g.season + 1 } as Game, end)).toBe(true);
    expect(objectiveDue(EMPTY_GUIDE, { ...g, week: end + 1 } as Game, end)).toBe(false);
  });
});

describe('consejos: guardado por carrera', () => {
  const store = fakeStorage();
  beforeEach(() => vi.stubGlobal('localStorage', store));
  afterEach(() => {
    vi.unstubAllGlobals();
    store.m.clear();
  });

  it('la clave sale de la semilla y el club; carreras distintas no comparten lo visto', () => {
    const a = createCareer({ seed: 41, tier: 4 });
    const b = createCareer({ seed: 42, tier: 4 });
    expect(guideKey(a)).toContain(`${a.seed}:${a.userId}`);
    expect(guideKey(a)).not.toBe(guideKey(b));
    saveGuide(a, markSeen(EMPTY_GUIDE, 'pricing'));
    expect(loadGuide(a).seen).toEqual(['pricing']);
    expect(loadGuide(b)).toEqual(EMPTY_GUIDE);
    saveGuide(b, { enabled: false, seen: [] });
    expect(loadGuide(b).enabled).toBe(false);
    expect(loadGuide(a).enabled).toBe(true);
    expect(userClub(a).id).toBe(a.userId);
  });

  it('un guardado roto o inexistente vuelve al estado inicial', () => {
    const g = createCareer({ seed: 43, tier: 4 });
    expect(loadGuide(g)).toEqual(EMPTY_GUIDE);
    store.setItem(guideKey(g), '{no es json');
    expect(loadGuide(g)).toEqual(EMPTY_GUIDE);
    store.setItem(guideKey(g), JSON.stringify({ seen: [1, 'x'] }));
    expect(loadGuide(g)).toEqual({ enabled: true, seen: ['x'] });
  });
});
