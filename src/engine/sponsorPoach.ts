/**
 * Bloque 5 · Fase 2: sponsor que sigue al éxito. Una vez por temporada, con el club rindiendo muy por encima de lo
 * esperado, otro sponsor quiere el lugar del actual. A (cambiar), B (renovar), C (seguir igual, por defecto). Solo el
 * usuario. El azar sale de `soulRng` (nunca de `g.rng`). Constantes en `SPONSOR_POACH`.
 */
import { CALENDAR, SPONSOR_POACH } from './tiers.config';
import type { Contract, Decision, Game } from './types';
import { chance, pick } from './rng';
import { soulRng } from './soulRng';
import { SPONSOR_NAMES } from './economy';
import { roundMoney } from './valuation';
import { addDecision, addNews, clamp, fmtExact, positionOf, userClub, winStreak } from './util';

type PoachDecision = Extract<Decision, { kind: 'sponsorPoach' }>;

const pct = (x: number): string => `${Math.round(x * 100)} %`;

/** Éxito del club (0–1): 1 en el 1.º, 0 desde `refRank`. Mueve cuánto sube la oferta. */
export function sponsorSuccess(position: number): number {
  return clamp((SPONSOR_POACH.refRank - position) / (SPONSOR_POACH.refRank - 1), 0, 1);
}

/** Ingreso anual que hoy rinde el sponsor: el anual más el premio si va camino a cobrarlo (sponsor por objetivos). */
export function effectiveSponsorAnnual(g: Game): number {
  const u = userClub(g);
  const s = u.sponsor;
  if (!s) return 0;
  return s.annual + (s.kind === 'objective' && s.target !== null && positionOf(g, u.id) <= s.target ? s.bonus : 0);
}

/** ¿Se cumple la condición de éxito? Puestos mejor que lo esperado, Top 4 o racha de victorias. */
export function sponsorPoachCondition(g: Game): boolean {
  const u = userClub(g);
  const pos = positionOf(g, u.id);
  return u.expectedRank - pos >= SPONSOR_POACH.overperform || pos <= SPONSOR_POACH.topZone || winStreak(u) >= SPONSOR_POACH.winStreak;
}

/** Las dos ofertas (A: otro sponsor, B: el actual iguala) para el estado de hoy. Pura: sin azar. */
export function sponsorPoachOffers(g: Game, newName: string): { offer: Contract; counter: Contract } | null {
  const u = userClub(g);
  const s = u.sponsor;
  if (!s) return null;
  const eff = effectiveSponsorAnnual(g);
  const k = sponsorSuccess(positionOf(g, u.id));
  const [sa, sb] = SPONSOR_POACH.switchRaise;
  const [ra, rb] = SPONSOR_POACH.renewRaise;
  const offer: Contract = {
    name: newName,
    kind: 'fixed3',
    annual: roundMoney(eff * (1 + sa + (sb - sa) * k)),
    yearsLeft: SPONSOR_POACH.switchYears,
    bonus: 0,
    target: null,
    relegationCut: SPONSOR_POACH.relegationCut,
  };
  const counter: Contract = {
    name: s.name,
    kind: 'fixed3',
    annual: roundMoney(eff * (1 + ra + (rb - ra) * k)),
    yearsLeft: SPONSOR_POACH.renewYears,
    bonus: 0,
    target: null,
  };
  return { offer, counter };
}

/** Semanas de ingreso que quedan en la temporada (incluida la semana en curso y el receso). */
const weeksLeftInYear = (g: Game): number => Math.max(0, CALENDAR.weeks - g.week + 1);

/** Caja de la temporada en curso de quedarse con `c` en vez del contrato actual: la diferencia prorrateada (y el premio por objetivos que se pierde). */
export function sponsorPoachCash(g: Game, c: Contract | null): number {
  const u = userClub(g);
  const s = u.sponsor;
  if (!s || !c || c === s) return 0;
  const lostBonus = s.kind === 'objective' && s.target !== null && positionOf(g, u.id) <= s.target ? s.bonus : 0;
  return Math.round(((c.annual - s.annual) * weeksLeftInYear(g)) / CALENDAR.weeks - lostBonus);
}

/** Texto de la opción A. */
function switchText(o: Contract, base: number): string {
  return `${fmtExact(o.annual)} por año (+${pct(o.annual / Math.max(1, base) - 1)}) · ${o.yearsLeft} temporadas · −${pct(o.relegationCut ?? 0)} si descendés · pagan la rescisión`;
}
function renewText(o: Contract, base: number): string {
  return `${fmtExact(o.annual)} por año (+${pct(o.annual / Math.max(1, base) - 1)}) · ${o.yearsLeft} temporadas fijas · inmune a descensos`;
}

/** Semana a semana: ¿otro sponsor quiere el lugar del actual? Máximo una vez por temporada. */
export function maybeSponsorPoach(g: Game): Decision | null {
  const P = SPONSOR_POACH;
  const u = userClub(g);
  if (!u.sponsor || g.soul.sponsorPoachSeason === g.season || g.closing) return null;
  if (g.week < P.weeks[0] || g.week > P.weeks[1]) return null;
  if (g.decisions.some((d) => d.kind === 'sponsorPoach')) return null;
  if (!sponsorPoachCondition(g)) return null;
  const rng = soulRng(g, 'sponsorPoach');
  if (!chance(rng, P.weeklyChance)) return null;
  const names = SPONSOR_NAMES.filter((n) => n !== u.sponsor?.name);
  const o = sponsorPoachOffers(g, pick(rng, names));
  if (!o) return null;
  g.soul.sponsorPoachSeason = g.season;
  const base = effectiveSponsorAnnual(g);
  return addDecision(g, {
    kind: 'sponsorPoach',
    offer: o.offer,
    counter: o.counter,
    title: `${o.offer.name} quiere ser nuestro sponsor`,
    body: `Con el club ${positionOf(g, u.id)}° en la tabla, ${o.offer.name} ofrece más que ${u.sponsor.name} y paga la rescisión. ${u.sponsor.name} puede igualar en parte.`,
    options: [
      { id: 'switch', label: `Cambiar a ${o.offer.name}`, consequence: switchText(o.offer, base) },
      { id: 'renew', label: `Renovar con ${u.sponsor.name}`, consequence: renewText(o.counter, base) },
      { id: 'keep', label: 'Seguir igual', consequence: `${fmtExact(u.sponsor.annual)} por año · sin cambios` },
    ],
    defaultOption: 'keep',
    expires: Math.min(CALENDAR.playoffFinal, g.week + P.expiresWeeks),
  });
}

export function resolveSponsorPoach(g: Game, d: PoachDecision, option: string): string {
  const u = userClub(g);
  const cur = u.sponsor;
  if (option === 'switch') {
    u.sponsor = { ...d.offer };
    return `Cambiaste a ${d.offer.name}: ${fmtExact(d.offer.annual)} por año durante ${d.offer.yearsLeft} temporadas${cur ? `; pagaron la rescisión de ${cur.name}` : ''}.`;
  }
  if (option === 'renew' && d.counter) {
    u.sponsor = { ...d.counter };
    return `${d.counter.name} renovó: ${fmtExact(d.counter.annual)} por año durante ${d.counter.yearsLeft} temporadas fijas.`;
  }
  return `Seguís con ${cur?.name ?? 'el sponsor actual'}, sin cambios.`;
}

/** Consecuencias exactas de cada opción (para `getDecisionConsequences`). */
export function sponsorPoachConsequence(g: Game, d: PoachDecision, option: string): { cash: number; annual: number; reaction: string } {
  const u = userClub(g);
  const cur = u.sponsor;
  if (option === 'switch') {
    return {
      cash: sponsorPoachCash(g, d.offer),
      annual: d.offer.annual,
      reaction: `${d.offer.yearsLeft} temporadas. Si descendés, el sponsor recorta ${pct(d.offer.relegationCut ?? 0)} (queda en ${fmtExact(Math.round(d.offer.annual * (1 - (d.offer.relegationCut ?? 0))))}). Pagan la rescisión de ${cur?.name ?? 'el actual'}.`,
    };
  }
  if (option === 'renew' && d.counter) {
    return {
      cash: sponsorPoachCash(g, d.counter),
      annual: d.counter.annual,
      reaction: `${d.counter.yearsLeft} temporadas fijas con ${d.counter.name}, inmune a descensos. Si ascendés, el contrato no se renegocia con la división nueva.`,
    };
  }
  return {
    cash: 0,
    annual: cur?.annual ?? 0,
    reaction: cur ? `Sin cambios: ${cur.name} sigue ${cur.yearsLeft} ${cur.yearsLeft === 1 ? 'temporada' : 'temporadas'} más.` : 'Sin cambios.',
  };
}

/** Cierre de temporada: si descendió, aplica la cláusula del sponsor (una sola vez). Devuelve el recorte anual o 0. */
export function applyRelegationClause(g: Game, clubId: string): number {
  const c = g.clubs[clubId];
  const s = c?.sponsor;
  if (!c || !s || !s.relegationCut) return 0;
  const cut = roundMoney(s.annual * s.relegationCut);
  s.annual -= cut;
  delete s.relegationCut;
  if (c.isUser) addNews(g, `${s.name} recorta ${fmtExact(cut)} por año por el descenso (cláusula del contrato).`);
  return cut;
}
