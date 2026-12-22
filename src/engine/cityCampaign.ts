/**
 * Campaña en la ciudad (solo el usuario): un gasto de entrada (renglón `campaign`, operativo y dentro del FFP), una por
 * temporada entre la Sem `fromWeek` y la `toWeek`, con tres tipos:
 * - `barrios` («Sumar hinchas»): durante 8 semanas acerca la hinchada al techo, sin superarlo. Sirve lejos del techo.
 * - `cancha` («Llenar la cancha»): 8 semanas de gente extra de entrada suelta. Sirve con lugares vacíos.
 * - `marca` («Vender la marca»): camisetas hasta el cierre y mejor próxima tanda de sponsor. Sirve en buen momento.
 * Nada consume `g.rng`. Las constantes viven en `CITY_CAMPAIGN` (`tiers.config.ts`); la UI lee solo las cotizaciones.
 */
import { CALENDAR, CITY_CAMPAIGN, ECONOMY, TIERS } from './tiers.config';
import { approvalBand, clubFanCeiling, debit, leagueAttendance, leagueDemand, matchIncome, merchAnnual, repFactor, sponsorBase } from './economy';
import { canSpend } from './transfers';
import { addNews, fmtExact, positionOf, userClub, winStreak } from './util';
import type { CampaignKind, Club, Game } from './types';
import type { ActionResult } from './seasonActions';
import { remember } from './press';

export const CAMPAIGN_KINDS: readonly CampaignKind[] = ['barrios', 'cancha', 'marca'];

export interface CityCampaignQuote {
  kind: CampaignKind;
  /** Nombre del tipo y qué hace, en una línea. */
  label: string;
  effect: string;
  /** ¿Se puede lanzar hoy? Si no, `reason` dice por qué. */
  available: boolean;
  reason: string | null;
  /** Costo de entrada exacto (parte del ingreso anual de la división). */
  cost: number;
  weeks: number;
  fanbase: number;
  ceiling: number;
  /** Hinchada sobre el techo (0–1+). */
  fill: number;
  /** `barrios`: hinchas que suma la campaña completa (estimación de las 8 semanas, sin contar los partidos). */
  extraFans: number;
  /** Lugares vacíos por partido de liga hoy. */
  emptySeats: number;
  /** `cancha`: partidos de liga de local dentro de las 8 semanas. */
  homeMatches: number;
  /** `marca`: empuje de camisetas hasta el cierre y de la próxima tanda de sponsor (fracción; 0 en los otros tipos). */
  merchPct: number;
  sponsorPct: number;
  /**
   * Ingreso extra estimado con el estadio y el momento de hoy. `barrios`: por temporada; `cancha`: en sus 8 semanas;
   * `marca`: camisetas hasta el cierre más la mejora de un año de sponsor.
   */
  extraIncomePerSeason: number;
  /**
   * Temporadas que tarda en pagarse; null si nunca. `barrios` cuenta que la ventaja se desgasta con la convergencia anual
   * de la hinchada; `cancha` se paga en la temporada (1) o nunca; `marca` cobra el sponsor cuando vence el contrato.
   */
  paybackSeasons: number | null;
}

/** Costo de la campaña: `costShare` del tipo y la división, sobre su ingreso anual. */
export function cityCampaignCost(club: Club, kind: CampaignKind = 'barrios'): number {
  const share = kind === 'barrios' ? CITY_CAMPAIGN.costShare : CITY_CAMPAIGN[kind].costShare;
  return Math.round(TIERS[club.tier].annualRevenue * share[club.tier]);
}

/** Hinchas que suma `barrios` completa: cada semana cierra `pull` de la distancia al techo. */
export function cityCampaignGain(club: Club): number {
  const gap = Math.max(0, clubFanCeiling(club) - club.fanbase);
  return gap * (1 - Math.pow(1 - CITY_CAMPAIGN.pull, CITY_CAMPAIGN.weeks));
}

const gateAt = (club: Club, live = 1): number => {
  const m = matchIncome(club, leagueAttendance(club, live));
  return m.gate + m.hospitality;
};

/**
 * Taquilla y consumo de un partido promediando cómo varía la demanda fecha a fecha (tabla, rachas, recta final y
 * clásicos): con la cancha llena hoy, los hinchas nuevos igual pagan en las fechas flojas.
 */
const seasonGate = (club: Club): number => {
  const swing = CITY_CAMPAIGN.demandSwing;
  return swing.reduce((s, f) => s + gateAt(club, f), 0) / swing.length;
};

/** Ingreso anual extra de tener `extra` hinchas más: 19 partidos de liga de local (con el tope del estadio) más camisetas. */
function extraIncome(club: Club, extra: number): number {
  // Las ampliaciones en obra ya cuentan: esas butacas van a estar cuando los hinchas nuevos lleguen.
  const pending = club.stadium.works.reduce((s, w) => s + (w.kind === 'capacity' ? w.amount + (w.closed ?? 0) : 0), 0);
  const base: Club = { ...club, stadium: { ...club.stadium, capacity: club.stadium.capacity + pending } };
  const more: Club = { ...base, fanbase: club.fanbase + extra };
  return (seasonGate(more) - seasonGate(base)) * CALENDAR.homeGames + merchAnnual(more) - merchAnnual(base);
}

/**
 * Temporadas para recuperar `cost` con `extra` por temporada: la ventaja de hinchas se achica cada cierre (la hinchada
 * converge al techo con o sin campaña), así que el total posible es `extra / convergencia`. Null si nunca alcanza.
 */
export function paybackSeasons(cost: number, extra: number): number | null {
  const conv = ECONOMY.fanConvergence;
  if (!(extra > 0) || (cost * conv) / extra >= 1) return null;
  return Math.log(1 - (cost * conv) / extra) / Math.log(1 - conv);
}

/** Partidos de liga de local del usuario en las semanas que cubriría una campaña lanzada hoy. */
function homeMatchesAhead(g: Game): number {
  let n = 0;
  for (let w = g.week; w < g.week + CITY_CAMPAIGN.weeks; w++) {
    if (w < CALENDAR.leagueStart || w > CALENDAR.leagueEnd) continue;
    const u = userClub(g);
    if ((g.fixtures[u.tier][w - CALENDAR.leagueStart] ?? []).some(([h]) => h === u.id)) n++;
  }
  return n;
}

/** Momento deportivo (0–1) para «Vender la marca»: puesto (o cómo terminó la temporada pasada), ascenso y racha. */
function brandMood(g: Game, u: Club): number {
  const M = CITY_CAMPAIGN.marca;
  const byPosition = (pos: number): number => M.mood.find(([max]) => pos <= max)?.[1] ?? 0;
  const played = g.tables[u.tier]?.[u.id]?.p ?? 0;
  const last = u.lastSeason;
  let mood = played >= M.minPlayed ? byPosition(positionOf(g, u.id)) : last ? byPosition(last.position) : M.newMood;
  if (last?.promoted) mood = Math.max(mood, M.promotedMood);
  if (played >= M.streak && winStreak(u) >= M.streak) mood += M.streakMood;
  return Math.min(1, mood);
}

/** Fuerza (0–1) de «Vender la marca» hoy: buen momento y cancha llena. */
export function brandStrength(g: Game): number {
  const M = CITY_CAMPAIGN.marca;
  const u = userClub(g);
  const occupancy = Math.min(1, leagueDemand(u) / Math.max(1, u.stadium.capacity));
  const full = Math.max(0, Math.min(1, (occupancy - M.fillFrom) / M.fillSpan));
  return Math.max(0, Math.min(1, M.moodWeight * brandMood(g, u) + M.fillWeight * full));
}

function blocker(g: Game, u: Club, kind: CampaignKind): string | null {
  if (g.gameOver) return 'La partida terminó.';
  if (g.closing) return 'La temporada está cerrando.';
  if (u.campaign && u.campaign.season === g.season) return u.campaign.weeksLeft > 0 ? 'Ya hay una campaña en curso.' : 'Ya hiciste una campaña esta temporada.';
  if (g.week < CITY_CAMPAIGN.fromWeek || g.week > CITY_CAMPAIGN.toWeek) return `Solo entre la semana ${CITY_CAMPAIGN.fromWeek} y la ${CITY_CAMPAIGN.toWeek}.`;
  if (kind === 'barrios' && u.fanbase >= clubFanCeiling(u) * CITY_CAMPAIGN.maxFill) return 'La hinchada ya está cerca de su techo: no hay a quién convencer.';
  if (kind === 'cancha' && leagueAttendance(u).attendance >= u.stadium.capacity) return 'La cancha ya se llena: no hay dónde sentar a más gente.';
  if (kind === 'cancha' && homeMatchesAhead(g) === 0) return 'No hay partidos de liga en casa en las próximas semanas.';
  if (kind === 'marca' && !u.sponsor) return 'Primero elegí el sponsor principal.';
  if (!canSpend(u, cityCampaignCost(u, kind))) return 'No hay caja para la campaña: superaría el piso de gasto.';
  return null;
}

const TEXTS: Record<CampaignKind, { label: string; effect: string }> = {
  barrios: { label: 'Sumar hinchas', effect: 'El club sale a los barrios y acerca la hinchada a su techo.' },
  cancha: { label: 'Llenar la cancha', effect: 'Más gente de entrada suelta durante las próximas semanas.' },
  marca: { label: 'Vender la marca', effect: 'Más camisetas hasta el cierre y mejores ofertas del próximo sponsor.' },
};

/** Cotización de un tipo de campaña: disponibilidad y motivo, costo exacto, efecto, ingreso extra estimado y recupero. */
export function getCampaignQuoteOf(g: Game, kind: CampaignKind): CityCampaignQuote {
  const u = userClub(g);
  const ceiling = clubFanCeiling(u);
  const cost = cityCampaignCost(u, kind);
  const reason = blocker(g, u, kind);
  const q: CityCampaignQuote = {
    kind,
    ...TEXTS[kind],
    available: reason === null,
    reason,
    cost,
    weeks: CITY_CAMPAIGN.weeks,
    fanbase: u.fanbase,
    ceiling,
    fill: ceiling > 0 ? u.fanbase / ceiling : 0,
    extraFans: 0,
    emptySeats: Math.max(0, u.stadium.capacity - leagueAttendance(u).attendance),
    homeMatches: 0,
    merchPct: 0,
    sponsorPct: 0,
    extraIncomePerSeason: 0,
    paybackSeasons: null,
  };
  if (kind === 'barrios') {
    q.extraFans = cityCampaignGain(u);
    q.extraIncomePerSeason = extraIncome(u, q.extraFans);
    q.paybackSeasons = paybackSeasons(cost, q.extraIncomePerSeason);
  } else if (kind === 'cancha') {
    const without: Club = { ...u, campaign: undefined };
    const withIt: Club = { ...u, campaign: { season: g.season, weeksLeft: CITY_CAMPAIGN.weeks, kind } };
    q.homeMatches = homeMatchesAhead(g);
    q.extraIncomePerSeason = (gateAt(withIt) - gateAt(without)) * q.homeMatches;
    q.paybackSeasons = q.extraIncomePerSeason >= cost ? 1 : null;
  } else {
    const M = CITY_CAMPAIGN.marca;
    const strength = brandStrength(g);
    q.merchPct = M.merch * strength;
    q.sponsorPct = M.sponsor * strength;
    // Camisetas: las semanas que quedan de temporada, receso incluido.
    const weeksLeft = Math.max(0, CALENDAR.weeks + 1 - g.week);
    const base: Club = { ...u, campaign: undefined };
    const merch = (merchAnnual(base) * q.merchPct * weeksLeft) / CALENDAR.weeks;
    const sponsor = sponsorBase(u.tier) * repFactor(u.reputation) * approvalBand(u.approval).sponsors * q.sponsorPct;
    q.extraIncomePerSeason = merch + sponsor;
    const wait = Math.max(1, u.sponsor?.yearsLeft ?? 1);
    q.paybackSeasons = merch >= cost ? 1 : merch + sponsor >= cost ? wait + (cost - merch) / sponsor : null;
  }
  return q;
}

/** Las tres cotizaciones, en orden: barrios, cancha y marca. */
export const getCityCampaignQuotes = (g: Game): CityCampaignQuote[] => CAMPAIGN_KINDS.map((k) => getCampaignQuoteOf(g, k));

/** La cotización de `barrios` (la campaña de siempre). */
export const getCityCampaignQuote = (g: Game): CityCampaignQuote => getCampaignQuoteOf(g, 'barrios');

const NEWS: Record<CampaignKind, (cost: string) => string> = {
  barrios: (cost) => `Campaña en la ciudad: ${cost} para acercar a la gente al club durante ${CITY_CAMPAIGN.weeks} semanas.`,
  cancha: (cost) => `Campaña para llenar la cancha: ${cost} en entradas y promoción durante ${CITY_CAMPAIGN.weeks} semanas.`,
  marca: (cost) => `Campaña de marca: ${cost} para vender más camisetas y seducir al próximo sponsor.`,
};

const MEMOS: Record<CampaignKind, string> = {
  barrios: 'el presidente lanzó una campaña en la ciudad para sumar hinchas',
  cancha: 'el presidente lanzó una campaña para llenar la cancha',
  marca: 'el presidente invirtió en la marca del club',
};

/** Lanza la campaña: paga la entrada ahora. Una por temporada, de cualquier tipo. */
export function startCityCampaign(g: Game, kind: CampaignKind = 'barrios'): ActionResult {
  const u = userClub(g);
  const why = blocker(g, u, kind);
  if (why) return { ok: false, message: why };
  const q = getCampaignQuoteOf(g, kind);
  debit(u, 'campaign', q.cost);
  u.campaign = { season: g.season, weeksLeft: CITY_CAMPAIGN.weeks, kind };
  if (kind === 'marca') {
    if (q.merchPct > 0) u.campaign.merch = q.merchPct;
    if (q.sponsorPct > 0) u.brandPull = q.sponsorPct;
  }
  addNews(g, NEWS[kind](fmtExact(q.cost)));
  remember(g, 'campana', MEMOS[kind]);
  return { ok: true, message: `Campaña en marcha: ${fmtExact(q.cost)}, ${CITY_CAMPAIGN.weeks} semanas.` };
}

/** Una semana de campaña (la llama `advanceWeek` solo para el usuario). `barrios` acerca la hinchada al techo. */
export function cityCampaignWeek(c: Club): void {
  const k = c.campaign;
  if (!k || k.weeksLeft <= 0) return;
  if ((k.kind ?? 'barrios') === 'barrios') {
    const gap = clubFanCeiling(c) - c.fanbase;
    if (gap > 0) c.fanbase += gap * CITY_CAMPAIGN.pull;
  }
  k.weeksLeft--;
}
