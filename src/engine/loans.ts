/**
 * Cesiones salientes a toda edad, con demanda real y reparto del sueldo.
 * La respuesta del mercado se decide una sola vez por ventana: la semilla sale de la partida, la temporada,
 * la ventana y el jugador, así que mirar la ficha varias veces nunca la cambia. No consume `g.rng`.
 */
import { usualXI, loansOut } from './players';
import { createRng, hashSeed, next, range } from './rng';
import { idolLoanPenalty, idolWantsToStay } from './soul';
import { CALENDAR, LOANS, LOWEST_TIER, PLAYERS, TIERS, type Tier } from './tiers.config';
import type { Club, Game, Player } from './types';
import { applyManagerConfidence, clamp, club as getClub, dropPlayerDecisions, userClub } from './util';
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
  return new Set(usualXI(healthy).flatMap((s) => (s.player ? [s.player.id] : [])));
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

/**
 * Más opciones · «Cederlo a ese club» (oferta por un jugador): la cesión al club que ofertó, con las mismas reglas
 * (ventana abierta, cupo, plantel mínimo, último arquero). El comprador ya lo quiere, así que no hay tirada de interés:
 * cubre la mitad del rango de su perfil. Puro y determinístico.
 */
export function getBidLoanStatus(g: Game, playerId: number, buyerId: string): { block: LoanBlock | null; offer: LoanOffer | null } {
  const u = userClub(g);
  const p = ownPlayer(g, playerId);
  if (!p) return { block: 'Ya cedido', offer: null };
  if (loanWindow(g.week) < 0) return { block: 'Mercado cerrado', offer: null };
  if (loansOut(u).length >= PLAYERS.maxLoansOut) return { block: `Cupo ${PLAYERS.maxLoansOut}/${PLAYERS.maxLoansOut}`, offer: null };
  if (u.squad.length <= PLAYERS.minSquad) return { block: 'Plantel mínimo', offer: null };
  if (p.pos === 'POR' && !u.squad.some((x) => x.id !== playerId && x.pos === 'POR' && !x.loanFrom)) return { block: 'Último arquero', offer: null };
  const buyer = g.clubs[buyerId];
  if (!buyer || buyer.isUser) return { block: 'Sin interesados', offer: null };
  const { profile } = loanProfile(p);
  const [lo, hi] = LOANS.cover[profile];
  const share = Math.round(((lo + hi) / 2) * 100) / 100;
  const coverWeekly = p.wage * share;
  return {
    block: null,
    offer: {
      playerId,
      destId: buyer.id,
      destTier: buyer.tier,
      profile,
      share,
      coverWeekly,
      userWeekly: p.wage - coverWeekly,
      starter: usualStarters(u).has(p.id),
      moraleDrop: p.age > PLAYERS.loanOutMaxAge,
      idol: idolWantsToStay(p),
      contractEnds: p.years <= 1,
    },
  };
}

/** Ejecuta la cesión de una oferta (de `getLoanOfferPreview` o de `getBidLoanStatus`): costos de confianza, moral e ídolo. Devuelve el mensaje. */
export function applyLoanOut(g: Game, offer: LoanOffer): string {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === offer.playerId) as Player;
  u.squad.splice(u.squad.indexOf(p), 1);
  p.loanTo = offer.destId;
  p.loanCover = offer.share;
  p.transferListed = false;
  delete p.loanListed;
  u.loanedOut = [...loansOut(u), p];
  dropPlayerDecisions(g, p.id);
  if (offer.starter) applyManagerConfidence(u.manager, -LOANS.starterConfidenceHit);
  if (offer.moraleDrop) p.morale = clamp(p.morale - LOANS.adultMoraleHit, 0, 100);
  if (offer.idol) idolLoanPenalty(g, p);
  const dest = getClub(g, offer.destId).name;
  return `${p.name} sale cedido a ${dest} hasta fin de temporada: cubren el ${Math.round(offer.share * 100)} % del sueldo.`;
}
