/**
 * Acciones del presidente durante el cierre de temporada (Paso 2: contratos vencidos y DT; Paso 3: cantera).
 * Cada acción valida el paso y el jugador: repetirla no cambia nada.
 */
import { MANAGER, PLAYERS } from './tiers.config';
import type { ClosingState, ClosingStep, Game, Player } from './types';
import { offerRenewal, renewalTerms } from './transfers';
import { applyNewRenewal, isNewRenewalOption } from './renewalOptions';
import { replaceManager, type ActionResult } from './season';
import { repriceManagerWage } from './economy';
import { addNews, fmtExactWeekly, userClub } from './util';
import { idolExitPenalty, markLegendExit } from './soul';

function at(g: Game, step: ClosingStep): ClosingState | null {
  return g.closing && g.closing.step === step && !g.gameOver ? g.closing : null;
}

const STEP2 = 'Esto se decide en el Paso 2 del cierre de temporada.';
const STEP3 = 'Esto se decide en el Paso 3 del cierre de temporada.';

function take(list: Player[], id: number): Player | null {
  const i = list.findIndex((p) => p.id === id);
  return i < 0 ? null : (list.splice(i, 1)[0] as Player);
}

/**
 * Ofrece renovar a un jugador con el contrato vencido (opciones: renew1, renew2, renew3, renewDiscount; y las de siempre:
 * renew, renewNoBonus, renewCut, lowball).
 * Si rechaza, se va libre: no hay segunda vuelta.
 */
export function renewExpired(g: Game, playerId: number, option = 'renew'): ActionResult & { accepted?: boolean } {
  const cl = at(g, 'STEP_2_SQUAD');
  if (!cl) return { ok: false, message: STEP2 };
  const u = userClub(g);
  const p = cl.expired.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'Ese jugador no tiene una renovación pendiente.' };
  if (u.squad.length >= PLAYERS.maxSquad) return { ok: false, message: `El plantel llegó al máximo técnico (${PLAYERS.maxSquad}).` };
  // Más opciones: renovar 1, 2 o 3 años y «con rebaja» (sin `g.rng`; los ids de siempre siguen valiendo).
  const fresh = isNewRenewalOption(option) ? applyNewRenewal(g, u, p, option) : null;
  const terms = fresh ? fresh.terms : renewalTerms(g, u, p, option);
  if (!terms) return { ok: false, message: 'Opción de renovación inválida.' };
  take(cl.expired, playerId);
  if (fresh ? !fresh.accepted : !offerRenewal(g, u, p, terms)) {
    markLegendExit(g, p, 'libre');
    addNews(g, `${p.name} rechazó la oferta y se fue libre.`);
    return { ok: true, accepted: false, message: `${p.name} rechazó la oferta y se fue libre.` };
  }
  p.seasonsAtClub++;
  u.squad.push(p);
  const msg = `${p.name} renovó por ${terms.years} años a ${fmtExactWeekly(terms.wage)}.`;
  addNews(g, msg);
  return { ok: true, accepted: true, message: msg };
}

export function releaseExpired(g: Game, playerId: number): ActionResult {
  const cl = at(g, 'STEP_2_SQUAD');
  if (!cl) return { ok: false, message: STEP2 };
  const p = take(cl.expired, playerId);
  if (!p) return { ok: false, message: 'Ese jugador no tiene una renovación pendiente.' };
  idolExitPenalty(g, p, 'libre');
  addNews(g, `${p.name} se fue libre.`);
  return { ok: true, message: `${p.name} se fue libre.` };
}

/** Deja libres a todos los vencidos que quedan sin decidir. */
export function releaseRemainingExpired(g: Game): ActionResult {
  const cl = at(g, 'STEP_2_SQUAD');
  if (!cl) return { ok: false, message: STEP2 };
  const n = cl.expired.length;
  for (const p of [...cl.expired]) releaseExpired(g, p.id);
  return { ok: true, message: n === 0 ? 'No quedaban vencidos.' : `Se fueron libres ${n} jugadores.` };
}

export function renewManager(g: Game): ActionResult {
  const cl = at(g, 'STEP_2_SQUAD');
  if (!cl) return { ok: false, message: STEP2 };
  if (!cl.managerExpired) return { ok: false, message: 'El contrato del DT no venció.' };
  const m = userClub(g).manager;
  if (g.soul.managerRenewBlocked) return { ok: false, message: `${m.name} no quiere renovar: la relación quedó rota desde que le negaste la salida.` };
  m.years = MANAGER.renewYears;
  const u = userClub(g);
  repriceManagerWage(u, g.closing?.movements[u.id]?.next ?? u.tier);
  cl.managerExpired = false;
  addNews(g, `${m.name} renovó como DT por ${MANAGER.renewYears} años.`);
  return { ok: true, message: `${m.name} renovó por ${MANAGER.renewYears} años.` };
}

export function releaseManager(g: Game): ActionResult {
  const cl = at(g, 'STEP_2_SQUAD');
  if (!cl) return { ok: false, message: STEP2 };
  if (!cl.managerExpired) return { ok: false, message: 'El contrato del DT no venció.' };
  const u = userClub(g);
  replaceManager(g, u, 'terminó su contrato y no siguió');
  cl.managerExpired = false;
  return { ok: true, message: `Asume como interino ${u.manager.name}: elegís DT en el mercado en la pretemporada.` };
}

export function promoteYouth(g: Game, playerId: number): ActionResult {
  const cl = at(g, 'STEP_3_YOUTH');
  if (!cl) return { ok: false, message: STEP3 };
  const u = userClub(g);
  if (!cl.youth.some((p) => p.id === playerId)) return { ok: false, message: 'Ese juvenil no está a la espera.' };
  // Los canteranos siempre pueden subir: cobran sueldo de juvenil y, si no juegan, pierden moral más despacio (`SQUAD.idle`).
  const p = take(cl.youth, playerId) as Player;
  u.squad.push(p);
  return { ok: true, message: `${p.name} (${p.pos}, ${p.age} años, OVR ${p.ovr}) sube al primer equipo.` };
}

export function dismissYouth(g: Game, playerId: number): ActionResult {
  const cl = at(g, 'STEP_3_YOUTH');
  if (!cl) return { ok: false, message: STEP3 };
  const p = take(cl.youth, playerId);
  if (!p) return { ok: false, message: 'Ese juvenil no está a la espera.' };
  return { ok: true, message: `${p.name} vuelve a las inferiores.` };
}
