/**
 * Cesiones salientes a toda edad, con demanda real y reparto del sueldo.
 * La respuesta del mercado se decide una sola vez por ventana: la semilla sale de la partida, la temporada,
 * la ventana y el jugador, así que mirar la ficha varias veces nunca la cambia. No consume `g.rng`.
 */
import { bestXI, loansOut } from './players';
import { createRng, hashSeed, next, range } from './rng';
import { idolWantsToStay } from './soul';
import { CALENDAR, LOANS, LOWEST_TIER, PLAYERS, TIERS, type Tier } from './tiers.config';
import type { Club, Game, Player } from './types';
import { dropPlayerDecisions, userClub } from './util';
import { wRef } from './valuation';

/** Perfil del jugador para el club que lo recibe. */
export type LoanProfile = 'juvenil' | 'adulto' | 'carga';

/** Motivo corto por el que hoy no se puede ceder. */
export type LoanBlock = 'Ya cedido' | 'Mercado cerrado' | `Cupo ${number}/${number}` | 'Plantel mínimo' | 'Último arquero' | 'Sin interesados';

export interface LoanOffer {
  playerId: number;
  destId: string;
  destTier: Tier;
  profile: LoanProfile;
  /** Parte del sueldo que cubre el destino (0–1, en centésimos). */
  share: number;
  /** £/sem que paga el destino. */
  coverWeekly: number;
  /** £/sem que sigue pagando el club. */
  userWeekly: number;
  /** Titular habitual: molesta al DT. */
  starter: boolean;
  /** Mayor de 22: baja su moral. */
  moraleDrop: boolean;
  /** Ídolo que quiere quedarse: golpea a la hinchada (la mitad que venderlo). */
  idol: boolean;
  /** Le queda la última temporada de contrato: vence al cierre de la cesión. */
  contractEnds: boolean;
}

/** Índice de la ventana de mercado en curso (−1 si está cerrada). */
export function loanWindow(week: number): number {
  return CALENDAR.windows.findIndex(([a, b]) => week >= a && week <= b);
}

/** Titulares habituales: el mejor XI sin contar lesiones. */
export function usualStarters(c: Club): Set<number> {
  const healthy = { ...c, squad: c.squad.map((p) => ({ ...p, injury: 0 })) };
  return new Set(bestXI(healthy).flatMap((s) => (s.player ? [s.player.id] : [])));
}

/** Perfil y si hay interés posible (false = nadie lo pide, sin tirar el dado). */
export function loanProfile(p: Player): { profile: LoanProfile; possible: boolean } {
  const ratio = p.wage / wRef(p.ovr);
  if (p.age >= LOANS.strongDeclineAge) return { profile: 'carga', possible: false };
  if (p.age >= LOANS.declineAge && ratio > LOANS.veteranToxicRatio) return { profile: 'carga', possible: false };
  if (ratio > LOANS.overpaidRatio || p.age >= LOANS.declineAge) return { profile: 'carga', possible: true };
  if (p.age <= PLAYERS.loanOutMaxAge) return { profile: 'juvenil', possible: true };
  return { profile: 'adulto', possible: true };
}

/** División del club destino: la más alta (desde la propia hacia abajo) donde el jugador tiene nivel; null si no tiene nivel en ninguna. */
function destinationTier(u: Club, p: Player, profile: LoanProfile): Tier | null {
  const margin = profile === 'juvenil' ? 0 : LOANS.weakMargin;
  for (let t = u.tier; t <= LOWEST_TIER; t++) {
    if (p.ovr >= TIERS[t as Tier].ovrMin - margin) return t as Tier;
  }
  return profile === 'juvenil' ? LOWEST_TIER : null;
}

/** Bien cedible del club del usuario: en el plantel propio y no cedido por otro club. */
function ownPlayer(g: Game, playerId: number): Player | null {
  const p = userClub(g).squad.find((x) => x.id === playerId);
  return p && !p.loanFrom ? p : null;
}

/**
 * Oferta de cesión de la ventana en curso, o null si no hay interesados (o la ventana está cerrada).
 * Pura: no modifica el estado y da siempre la misma respuesta dentro de la misma ventana.
 */
export function getLoanOfferPreview(g: Game, playerId: number): LoanOffer | null {
  const w = loanWindow(g.week);
  const p = ownPlayer(g, playerId);
  if (w < 0 || !p) return null;
  const u = userClub(g);
  const { profile, possible } = loanProfile(p);
  if (!possible) return null;
  const tier = destinationTier(u, p, profile);
  if (tier === null) return null;
  const rng = createRng(hashSeed(g.seed, g.season, w, 'cesion', playerId));
  if (next(rng) >= LOANS.interest[profile]) return null;
  const clubs = g.divisions[tier].filter((id) => id !== u.id);
  if (clubs.length === 0) return null;
  const destId = clubs[Math.floor(next(rng) * clubs.length)] as string;
  const [lo, hi] = LOANS.cover[profile];
  const share = Math.round(range(rng, lo, hi) * 100) / 100;
  const coverWeekly = p.wage * share;
  return {
    playerId,
    destId,
    destTier: tier,
    profile,
    share,
    coverWeekly,
    userWeekly: p.wage - coverWeekly,
    starter: usualStarters(u).has(p.id),
    moraleDrop: p.age > PLAYERS.loanOutMaxAge,
    idol: idolWantsToStay(p),
    contractEnds: p.years <= 1,
  };
}

/** Estado del botón Ceder: motivo corto si está bloqueado y la oferta si hay interesado. */
export function getLoanOutStatus(g: Game, playerId: number): { block: LoanBlock | null; offer: LoanOffer | null } {
  const u = userClub(g);
  if (!ownPlayer(g, playerId)) return { block: 'Ya cedido', offer: null };
  if (loanWindow(g.week) < 0) return { block: 'Mercado cerrado', offer: null };
  if (loansOut(u).length >= PLAYERS.maxLoansOut) return { block: `Cupo ${PLAYERS.maxLoansOut}/${PLAYERS.maxLoansOut}`, offer: null };
  if (u.squad.length <= PLAYERS.minSquad) return { block: 'Plantel mínimo', offer: null };
  const p = u.squad.find((x) => x.id === playerId) as Player;
  if (p.pos === 'POR' && !u.squad.some((x) => x.id !== playerId && x.pos === 'POR')) return { block: 'Último arquero', offer: null };
  const offer = getLoanOfferPreview(g, playerId);
  return offer ? { block: null, offer } : { block: 'Sin interesados', offer: null };
}

/** Texto completo de cada motivo (mensajes del motor). */
export function loanBlockMessage(b: LoanBlock): string {
  if (b === 'Ya cedido') return 'Ya está cedido: no se puede ceder.';
  if (b === 'Mercado cerrado') return 'Mercado cerrado: las cesiones se acuerdan en las ventanas (semanas 1–4 y 24–27).';
  if (b === 'Plantel mínimo') return `El plantel no puede bajar de ${PLAYERS.minSquad}.`;
  if (b === 'Último arquero') return 'Es tu único arquero: no se puede ceder.';
  if (b === 'Sin interesados') return 'Sin interesados en esta ventana.';
  return `Cupo lleno: ya tenés ${PLAYERS.maxLoansOut} jugadores cedidos.`;
}
