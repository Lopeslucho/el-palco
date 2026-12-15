/**
 * Bloque 5 · Fase 2: ampliaciones de tribunas (usuario e IA). Cuatro tamaños (`EXPANSION`), una a la vez. Mientras dura
 * la obra se cierra una parte de la capacidad (`Work.closed`, vuelve al terminar); la tribuna temporal se alquila por lo
 * que queda de la temporada y se desarma al cerrar (`Stadium.tempSeats`). Las obras siguen en el receso. Puro salvo
 * `startExpansionFor` y `disarmTemporaryStands`, que mutan el club. No consume `g.rng`.
 */
import { AI, CALENDAR, ECONOMY, EXPANSION, TIERS } from './tiers.config';
import type { Club, ExpansionQuote, ExpansionSize, Game, Work } from './types';
import { baseCapacity, clubDebtCap, consumptionPerHead, debit, infraWeekly, leagueDemand, stdCapacity, ticketPrice, venueFactor } from './economy';
import { roundMoney } from './valuation';
import { addNews, fmtExact } from './util';

export const EXPANSION_SIZES: readonly ExpansionSize[] = ['chica', 'mediana', 'grande', 'temporal'];

export const EXPANSION_NAMES: Record<ExpansionSize, string> = {
  chica: 'ampliación chica de tribunas',
  mediana: 'ampliación mediana de tribunas',
  grande: 'ampliación grande de tribunas',
  temporal: 'tribuna temporal',
};

/** ¿Hay una ampliación en obra (cualquier tamaño, también las de partidas viejas sin tamaño)? */
export const expansionBusy = (club: Club): boolean => club.stadium.works.some((w) => w.kind === 'capacity');

/** Partidos de local de liga que le quedan al club en la temporada (desde la semana en curso). */
export function homeGamesLeft(g: Game, club: Club): number {
  if (g.closing) return 0;
  const from = Math.max(0, g.week - CALENDAR.leagueStart);
  const fx = g.fixtures[club.tier] ?? [];
  let n = 0;
  for (let md = from; md < fx.length; md++) if ((fx[md] ?? []).some(([h]) => h === club.id)) n++;
  return n;
}

/** Ingreso por butaca llena en un partido de local: entrada suelta + consumo (con el comfort y la gastronomía). */
function perSeatMatch(club: Club): number {
  return ticketPrice(club) + consumptionPerHead(club.tier, club.stadium.comfort) * (1 + (club.consumptionBoost ?? 0)) * venueFactor(club, 'catering');
}

/** Cotización exacta de una ampliación para un club (el usuario o la IA). */
export function expansionQuoteFor(g: Game, club: Club, size: ExpansionSize): ExpansionQuote {
  const E = EXPANSION[size];
  const base = baseCapacity(club);
  const seats = Math.max(Math.round(base * E.share), Math.round(stdCapacity(club.tier) * EXPANSION.minShare));
  const closedSeats = Math.round(base * E.closed);
  const left = homeGamesLeft(g, club);
  const ref = TIERS[club.tier].refTicket;
  const temporal = size === 'temporal';
  const cost = temporal
    ? roundMoney(seats * ref * EXPANSION.temporal.rentPerHomeGame * left)
    : roundMoney(seats * ref * ECONOMY.capacityCostGames * ECONOMY.works.capacity.costPerSeatFactor * (EXPANSION[size as 'chica'].costFactor));
  const bigger: Club = { ...club, stadium: { ...club.stadium, capacity: club.stadium.capacity + seats } };
  const upkeepWeekly = temporal ? 0 : Math.max(0, infraWeekly(bigger) - infraWeekly(club));
  const turnedAwaySeason = club.isUser ? (g.gateLog ?? []).reduce((s, l) => s + l.turnedAway, 0) : 0;
  // Hinchas que quedan afuera por partido: lo observado esta temporada o, sin muestra, la demanda del modelo contra la capacidad.
  const games = (g.gateLog ?? []).filter((l) => l.comp === 'Liga').length;
  const perMatch =
    club.isUser && games >= EXPANSION.minSampleGames
      ? (g.gateLog ?? []).filter((l) => l.comp === 'Liga').reduce((s, l) => s + l.turnedAway, 0) / games
      : Math.max(0, leagueDemand(club) - club.stadium.capacity);
  const filled = Math.min(seats, perMatch);
  const season = filled * perSeatMatch(club) * (temporal ? left : CALENDAR.homeGames) - upkeepWeekly * CALENDAR.weeks;
  const payback = season > 0 ? cost / season : null;

  let reason: string | undefined;
  if (g.closing) reason = 'Esperá a que termine el cierre de temporada.';
  else if (expansionBusy(club)) reason = 'Ya hay una ampliación en obra: una a la vez.';
  else if (temporal && (club.stadium.tempSeats ?? 0) > 0) reason = 'Ya alquilaste la tribuna temporal esta temporada.';
  else if (temporal && left <= 0) reason = 'No quedan partidos de local esta temporada.';
  else if (club.balance - cost < -clubDebtCap(club) * ECONOMY.spendFloorShare) reason = 'No alcanza la caja para esta obra.';
  return {
    size,
    seats,
    weeks: E.weeks,
    cost,
    closedSeats,
    upkeepWeekly,
    turnedAwaySeason,
    paybackSeasons: payback !== null && payback <= EXPANSION.maxPaybackSeasons ? Math.round(payback * 10) / 10 : null,
    available: reason === undefined,
    ...(reason ? { reason } : {}),
  };
}

/** Inicia la obra: paga, cierra las butacas y la registra. Devuelve la cotización o el motivo del rechazo. */
export function startExpansionFor(g: Game, club: Club, size: ExpansionSize): { ok: true; quote: ExpansionQuote } | { ok: false; message: string } {
  const q = expansionQuoteFor(g, club, size);
  if (!q.available) return { ok: false, message: q.reason ?? 'Ampliación no disponible.' };
  debit(club, 'works', q.cost);
  club.stadium.capacity -= q.closedSeats;
  const w: Work = { kind: 'capacity', weeksLeft: q.weeks, cost: q.cost, amount: q.seats, size, closed: q.closedSeats };
  club.stadium.works.push(w);
  return { ok: true, quote: q };
}

/** Texto de la acción del presidente al confirmar. */
export function expansionStartedMessage(q: ExpansionQuote): string {
  const closed = q.closedSeats > 0 ? ` Se cierran ${q.closedSeats.toLocaleString('es-AR')} butacas hasta que termine.` : '';
  return `Obra iniciada: ${EXPANSION_NAMES[q.size]} (+${q.seats.toLocaleString('es-AR')} butacas, ${q.weeks} semanas, ${fmtExact(q.cost)}).${closed}`;
}

/** Al terminar una obra de tribunas: devuelve las butacas cerradas y suma las nuevas (la temporal queda alquilada). */
export function finishCapacityWork(club: Club, w: Work): void {
  club.stadium.capacity += (w.closed ?? 0) + w.amount;
  if (w.size === 'temporal') club.stadium.tempSeats = (club.stadium.tempSeats ?? 0) + w.amount;
}

/** Cierre de temporada: la tribuna temporal se desarma sin reintegro y el alquiler pendiente se pierde. */
export function disarmTemporaryStands(g: Game, club: Club): void {
  const seats = club.stadium.tempSeats ?? 0;
  const pending = club.stadium.works.filter((w) => w.kind === 'capacity' && w.size === 'temporal');
  if (seats <= 0 && pending.length === 0) return;
  club.stadium.capacity -= seats;
  delete club.stadium.tempSeats;
  club.stadium.works = club.stadium.works.filter((w) => !(w.kind === 'capacity' && w.size === 'temporal'));
  if (club.isUser) addNews(g, 'Se desarmó la tribuna temporal: el alquiler terminó con la temporada.');
}

/** IA: si le sobra demanda y tiene caja, amplía con la misma lógica y los mismos precios que el usuario. */
export function aiExpansion(g: Game, club: Club): void {
  if (club.isUser || expansionBusy(club)) return;
  const ratio = club.fanbase / Math.max(1, baseCapacity(club));
  if (ratio <= AI.expandAt) return;
  const size: ExpansionSize = ratio > EXPANSION.ai.grande ? 'grande' : ratio > EXPANSION.ai.mediana ? 'mediana' : 'chica';
  const q = expansionQuoteFor(g, club, size);
  if (q.available && club.balance > q.cost * AI.expandCash) startExpansionFor(g, club, size);
}
