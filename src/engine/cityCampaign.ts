/**
 * Campaña en la ciudad (solo el usuario): gasto de entrada (renglón `campaign`, operativo y dentro del FFP) que durante
 * `CITY_CAMPAIGN.weeks` semanas acerca la hinchada al techo un `pull` de la distancia, sin superarlo nunca. Una por
 * temporada, entre la Sem `fromWeek` y la `toWeek`, y no disponible con la hinchada ya cerca del techo. Nada consume
 * `g.rng`. Las constantes viven en `CITY_CAMPAIGN` (`tiers.config.ts`); la UI lee solo `getCityCampaignQuote`.
 */
import { CALENDAR, CITY_CAMPAIGN, ECONOMY, TIERS } from './tiers.config';
import { clubFanCeiling, debit, leagueAttendance, matchIncome, merchAnnual } from './economy';
import { canSpend } from './transfers';
import { addNews, fmtExact, userClub } from './util';
import type { Club, Game } from './types';
import type { ActionResult } from './seasonActions';
import { remember } from './press';

export interface CityCampaignQuote {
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
  /** Hinchas que suma la campaña completa (estimación exacta de las 8 semanas, sin contar los partidos). */
  extraFans: number;
  /** Ingreso extra estimado por temporada (taquilla, consumo y camisetas) con esos hinchas, con el estadio de hoy. */
  extraIncomePerSeason: number;
  /**
   * Temporadas que tarda en pagarse con ese ingreso, contando que la ventaja se desgasta con la convergencia anual de la
   * hinchada (`ECONOMY.fanConvergence`); null si nunca se paga.
   */
  paybackSeasons: number | null;
}

/** Costo de la campaña: `costShare` de la división, sobre su ingreso anual. */
export const cityCampaignCost = (club: Club): number => Math.round(TIERS[club.tier].annualRevenue * CITY_CAMPAIGN.costShare[club.tier]);

/** Hinchas que suma la campaña completa: cada semana cierra `pull` de la distancia al techo. */
export function cityCampaignGain(club: Club): number {
  const gap = Math.max(0, clubFanCeiling(club) - club.fanbase);
  return gap * (1 - Math.pow(1 - CITY_CAMPAIGN.pull, CITY_CAMPAIGN.weeks));
}

const gateAt = (club: Club, fanbase: number): number => {
  const k: Club = { ...club, fanbase };
  const m = matchIncome(k, leagueAttendance(k));
  return m.gate + m.hospitality;
};

/** Ingreso anual extra de tener `extra` hinchas más: 19 partidos de liga de local (con el tope del estadio) más camisetas. */
function extraIncome(club: Club, extra: number): number {
  const more = club.fanbase + extra;
  return (gateAt(club, more) - gateAt(club, club.fanbase)) * CALENDAR.homeGames + merchAnnual({ ...club, fanbase: more }) - merchAnnual(club);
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

function blocker(g: Game, u: Club): string | null {
  if (g.gameOver) return 'La partida terminó.';
  if (g.closing) return 'La temporada está cerrando.';
  if (u.campaign && u.campaign.season === g.season) return u.campaign.weeksLeft > 0 ? 'Ya hay una campaña en curso.' : 'Ya hiciste una campaña esta temporada.';
  if (g.week < CITY_CAMPAIGN.fromWeek || g.week > CITY_CAMPAIGN.toWeek) return `Solo entre la semana ${CITY_CAMPAIGN.fromWeek} y la ${CITY_CAMPAIGN.toWeek}.`;
  if (u.fanbase >= clubFanCeiling(u) * CITY_CAMPAIGN.maxFill) return 'La hinchada ya está cerca de su techo: no hay a quién convencer.';
  if (!canSpend(u, cityCampaignCost(u))) return 'No hay caja para la campaña: superaría el piso de gasto.';
  return null;
}

/** Selector de la campaña: disponibilidad y motivo, costo exacto, hinchas e ingreso extra estimados y recupero. */
export function getCityCampaignQuote(g: Game): CityCampaignQuote {
  const u = userClub(g);
  const ceiling = clubFanCeiling(u);
  const cost = cityCampaignCost(u);
  const extraFans = cityCampaignGain(u);
  const extra = extraIncome(u, extraFans);
  const reason = blocker(g, u);
  return {
    available: reason === null,
    reason,
    cost,
    weeks: CITY_CAMPAIGN.weeks,
    fanbase: u.fanbase,
    ceiling,
    fill: ceiling > 0 ? u.fanbase / ceiling : 0,
    extraFans,
    extraIncomePerSeason: extra,
    paybackSeasons: paybackSeasons(cost, extra),
  };
}

/** Lanza la campaña: paga la entrada ahora y arranca las 8 semanas. Una por temporada. */
export function startCityCampaign(g: Game): ActionResult {
  const u = userClub(g);
  const why = blocker(g, u);
  if (why) return { ok: false, message: why };
  const cost = cityCampaignCost(u);
  debit(u, 'campaign', cost);
  u.campaign = { season: g.season, weeksLeft: CITY_CAMPAIGN.weeks };
  addNews(g, `Campaña en la ciudad: ${fmtExact(cost)} para acercar a la gente al club durante ${CITY_CAMPAIGN.weeks} semanas.`);
  remember(g, 'campana', 'el presidente lanzó una campaña en la ciudad para sumar hinchas');
  return { ok: true, message: `Campaña en marcha: ${fmtExact(cost)}, ${CITY_CAMPAIGN.weeks} semanas.` };
}

/** Una semana de campaña (la llama `advanceWeek` solo para el usuario): acerca la hinchada al techo, sin superarlo. */
export function cityCampaignWeek(c: Club): void {
  const k = c.campaign;
  if (!k || k.weeksLeft <= 0) return;
  const gap = clubFanCeiling(c) - c.fanbase;
  if (gap > 0) c.fanbase += gap * CITY_CAMPAIGN.pull;
  k.weeksLeft--;
}
