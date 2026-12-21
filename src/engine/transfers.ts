import { chance, int, range, shuffle } from './rng';
import { promotionWageFactor } from './promotion';
import { newcomerDemandText, newcomerRaise } from './exigencias';
import { lateRaise } from './lateGame';
import { CALENDAR, ECONOMY, MANAGER, MERCADO_VIVO, NO_BONUSES_FACTOR, PLAYERS, SCOUTING_DIV, SQUAD, TIERS, TRANSFERS, WINDOW_BUDGET, tierMid, type BudgetTier, type Tier } from './tiers.config';
import type { Club, Decision, DecisionOption, Directive, Game, Player, Pos, TransferProposal, WindowBudget } from './types';
import { approvalBand, clubDebtCap, credit, debit } from './economy';
import { plannedXI, makePlayer, neededPosition, weeklyWages } from './players';
import { playerValue, roundMoney, wRef } from './valuation';
import { addDecision, addNews, applyManagerConfidence, club as getClub, fmtExact, fmtExactWeekly, userClub } from './util';
import { noteTransferRecord, resetCareer } from './timeline';
import { ffpTransferRoom } from './ffp';
import { applyNewRenewal, getRenewalOptions, isNewRenewalOption } from './renewalOptions';
import { resaleTerms, startResale } from './reventa';
import { applyLoanOut, getBidLoanStatus, loanBlockMessage } from './loans';
import { idolExitPenalty, markLegendExit, noteProposalExpiredForPromise, noteProposalForPromise } from './soul';
import { afterStarterSold, bidBlock, bidOptions, counterBid, freedPositions, generateMarketBids, noteBatch, mercadoRng, noteBidSale, noteVeto, planBatch } from './mercadoVivo';

export { wRef, playerValue } from './valuation';

/* ------------------------------------------------------------------ */
/* Salarios y aceptación                                               */
/* ------------------------------------------------------------------ */
export function demandedWage(p: Player, club: Club): number {
  // Un club recién ascendido convence más barato (beneficio del ascenso, `promotionWageFactor`).
  return wRef(p.ovr) * approvalBand(club.approval).wages * PLAYERS.personalityWage[p.personality] * promotionWageFactor(club);
}

/** Lo que pide para renovar: el sueldo justo y, si el club acaba de ascender, el aumento de los titulares (`exigencias.ts`). */
export const renewalWage = (p: Player, club: Club): number => demandedWage(p, club) * newcomerRaise(p, club) * lateRaise(club);

/** El jugador no negocia: quiere irse, o no renueva y no es un mal pago al que le ofrecen un sueldo justo (`ratio` ≥ 1). */
export const blocksRenewal = (p: Player, ratio: number): boolean => p.wantsOut || (p.noRenew && !(p.underpaid && ratio >= 1));

export function acceptsWage(g: Game, p: Player, offered: number, demanded: number): boolean {
  const ratio = offered / demanded;
  if (p.wantsOut) return false;
  // Un mal pago vuelve a negociar solo si le ofrecen un sueldo justo.
  if (p.noRenew && !(p.underpaid && ratio >= 1)) return false;
  if (ratio >= PLAYERS.acceptRatio[p.personality]) return true;
  if (p.personality === 'Profesional' && ratio >= PLAYERS.acceptRatio.Leal) return chance(g.rng, PLAYERS.reluctantAccept);
  return false;
}

/** Valor de mercado (Fase 3: un premio de fin de temporada lo sube un 15 % durante la temporada siguiente). */
export const valueOf = (p: Player, club: Club): number => playerValue(p, club.tier) * (p.valueBoost ?? 1);
export const squadValue = (club: Club): number =>
  club.squad.filter((p) => !p.loanFrom).reduce((s, p) => s + valueOf(p, club), 0);

export function canSpend(club: Club, amount: number): boolean {
  return club.balance - amount >= -clubDebtCap(club) * ECONOMY.spendFloorShare;
}

/* ------------------------------------------------------------------ */
/* Propuestas del DT                                                   */
/* ------------------------------------------------------------------ */
export interface WeakSlot {
  pos: Pos;
  ovr: number;
}

/**
 * Puestos más flojos del XI titular, del peor al mejor (primero, una posición sin cobertura mínima).
 * El DT reparte sus pedidos de la ventana entre puestos distintos.
 */
export function weakSlots(club: Club): WeakSlot[] {
  const xi = plannedXI(club);
  const slots: WeakSlot[] = [...xi].sort((a, b) => a.eff - b.eff).map((x) => ({ pos: x.pos, ovr: x.eff }));
  const need = neededPosition(club);
  const minimum: Record<Pos, number> = { POR: 2, DEF: 6, MED: 6, DEL: 4 };
  if (club.squad.filter((p) => p.pos === need).length < minimum[need]) {
    const slot = xi.filter((x) => x.pos === need).sort((a, b) => a.eff - b.eff)[0];
    slots.unshift({ pos: need, ovr: slot ? slot.eff : tierMid(club.tier) - 5 });
  }
  return slots.length ? slots : [{ pos: 'MED', ovr: tierMid(club.tier) - 5 }];
}

export function weakestStarter(club: Club): WeakSlot {
  return weakSlots(club)[0] as WeakSlot;
}

/**
 * Perfil de búsqueda del DT: el del club (Equilibrado por defecto; ya no se elige en la interfaz). Al reponer a un
 * titular vendido (`replacing`), un club de «Formar y Vender» busca igual que uno Equilibrado: el reemplazo tiene que
 * poder jugar ya, no una promesa de 17–22 años que casi nunca alcanza el nivel del que se fue.
 */
export function searchProfile(club: Club, replacing = false): Directive {
  return replacing && club.directive === 'Formar y Vender' ? 'Equilibrado' : club.directive;
}

function ageWindow(d: Directive): [number, number] {
  if (d === 'Formar y Vender') return [17, TRANSFERS.formarVenderMaxAge];
  if (d === 'Ganar Ya') return [24, 33];
  return [20, 29];
}

function score(d: Directive, p: Player, gain: number, cost: number, scale: number): number {
  const c = scale > 0 ? cost / scale : 0;
  if (d === 'Ganar Ya') return gain * 3 - c * 0.5;
  if (d === 'Formar y Vender') return (p.pot - p.ovr) * 0.6 + gain * 0.6 + (23 - p.age) * 0.3 - c;
  return gain * 1.5 + (p.pot - p.ovr) * 0.3 - c;
}

export function wageRoom(club: Club): number {
  return club.wageBudget - weeklyWages(club);
}

function freeAgentProposal(g: Game, club: Club, pos: Pos, weakest: number, replacing = false): TransferProposal | null {
  const paid = TIERS[club.tier].paidTransfers;
  const [amin, amax] = paid ? [27, 33] : ageWindow(searchProfile(club, replacing));
  const perPlayer = Math.min(wageRoom(club), club.wageBudget * TRANSFERS.maxWageShare);
  const xiAvg = plannedXI(club).reduce((s2, x) => s2 + x.eff, 0) / 11;
  // El scouting (S) mejora el techo de lo que encuentra el DT.
  // La red de scouting conoce el nivel de la división: un recién ascendido apunta al nivel medio de su nueva liga.
  const reach = Math.max(xiAvg + TRANSFERS.freeAgentReach, tierMid(club.tier) + TRANSFERS.freeAgentTierReach);
  const cap = Math.min(tierMid(club.tier) + TRANSFERS.freeAgentCeiling, reach + club.manager.S / SCOUTING_DIV.freeAgentReach);
  const age = int(g.rng, amin, amax);
  const P = PLAYERS.freeAgent;
  const raise = paid ? 1 + range(g.rng, P.wageMin, P.wageMax) : 1;
  const personality = int(g.rng, 0, 99);
  for (let target = Math.round(cap); target >= weakest + 2; target--) {
    const probe = { ovr: target, personality: personality < 25 ? 'Leal' : personality < 75 ? 'Profesional' : 'Ambicioso' } as const;
    const wage = Math.round(wRef(probe.ovr) * approvalBand(club.approval).wages * PLAYERS.personalityWage[probe.personality] * raise);
    if (wage > perPlayer) continue;
    const signingBonus = paid ? roundMoney(wage * CALENDAR.weeks * range(g.rng, P.bonusMin, P.bonusMax)) : 0;
    if (paid && (signingBonus > club.transferBudget || !canSpend(club, signingBonus))) continue;
    const p = makePlayer(g, { pos, ovr: target, age, tier: club.tier, squad: club.squad });
    p.personality = probe.personality;
    const [ymin, ymax] = TIERS[club.tier].contractYears;
    return { kind: 'free', player: p, fromClub: null, fee: 0, wage, years: paid ? int(g.rng, 1, 2) : int(g.rng, ymin, ymax), signingBonus, round: 0 };
  }
  return null;
}

function marketProposals(g: Game, club: Club, pos: Pos, weakest: number, kind: 'transfer' | 'loan', taken: Set<number>, replacing = false): TransferProposal | null {
  // Si el puesto está por debajo de la banda de la división, el DT busca primero candidatos dentro de la banda.
  const band = TIERS[club.tier].ovrMin;
  if (kind === 'transfer' && weakest < band - 1) {
    const inBand = marketSearch(g, club, pos, weakest, kind, taken, band, replacing);
    if (inBand) return inBand;
  }
  return marketSearch(g, club, pos, weakest, kind, taken, weakest + 1, replacing);
}

/** Divisiones donde el DT busca cesiones: las de arriba; en N1 no hay (ni se cede para abajo), así que mira su propia división. */
function loanSourceTiers(tier: Tier): Tier[] {
  const above = [tier - 1, tier - 2].filter((t) => t >= 1) as Tier[];
  return above.length > 0 ? above : [tier];
}

function marketSearch(g: Game, club: Club, pos: Pos, weakest: number, kind: 'transfer' | 'loan', taken: Set<number>, minOvr: number, replacing = false): TransferProposal | null {
  const tiers: Tier[] =
    kind === 'loan'
      ? loanSourceTiers(club.tier)
      : ([club.tier + 1, club.tier, club.tier - 1].filter((t) => t >= 1 && t <= 6) as Tier[]);
  const pool = shuffle(g.rng, tiers.flatMap((t) => g.divisions[t]).filter((id) => id !== club.id && !getClub(g, id).isUser)).slice(
    0,
    8 + Math.round(club.manager.S / SCOUTING_DIV.proposals),
  );
  const [amin, amax] = kind === 'loan' ? [17, 25] : ageWindow(searchProfile(club, replacing));
  const room = Math.min(wageRoom(club), club.wageBudget * TRANSFERS.maxWageShare);
  const scale = Math.max(club.transferBudget, 1);
  let best: { prop: TransferProposal; s: number } | null = null;
  for (const id of pool) {
    const seller = getClub(g, id);
    const xiIds = kind === 'loan' ? new Set(plannedXI(seller).map((x) => x.player?.id)) : new Set<number | undefined>();
    for (const p of seller.squad) {
      if (p.pos !== pos || p.loanFrom || p.injury > 0 || taken.has(p.id)) continue;
      if (p.age < amin || p.age > amax || p.ovr < minOvr) continue;
      if (kind === 'loan' && xiIds.has(p.id)) continue;
      const gain = p.ovr - weakest;
      if (kind === 'loan') {
        const wage = Math.round(p.wage * PLAYERS.loanWageShare);
        if (wage > room) continue;
        const s = score(searchProfile(club, replacing), p, gain, 0, scale);
        if (!best || s > best.s) best = { prop: { kind, player: p, fromClub: id, fee: 0, wage, years: 1, signingBonus: 0, round: 0 }, s };
        continue;
      }
      const fee = roundMoney(playerValue(p, seller.tier) * range(g.rng, TRANSFERS.askMin, TRANSFERS.askMax));
      const wage = Math.round(Math.max(demandedWage(p, club), p.wage));
      if (fee > club.transferBudget || !canSpend(club, fee) || wage > room) continue;
      const s = score(searchProfile(club, replacing), p, gain, fee, scale);
      const [ymin, ymax] = TIERS[club.tier].contractYears;
      if (!best || s > best.s) best = { prop: { kind, player: p, fromClub: id, fee, wage, years: int(g.rng, ymin, ymax), signingBonus: 0, round: 0 }, s };
    }
  }
  return best ? best.prop : null;
}

/** Cesiones entrantes en el plantel más los pedidos de cesión pendientes. */
export function loansInCount(g: Game, club: Club): number {
  const pending = g.decisions.filter((d) => d.kind === 'proposal' && d.proposal.kind === 'loan').length;
  return club.squad.filter((p) => p.loanFrom).length + pending;
}

export function buildProposal(g: Game, club: Club, taken: Set<number>, slot: WeakSlot = weakestStarter(club), replacing = false): TransferProposal | null {
  const { pos, ovr } = slot;
  const paid = TIERS[club.tier].paidTransfers;
  let prop: TransferProposal | null = null;
  if (club.windowBudget?.tier === 'Austeridad') {
    // Austeridad (£0): solo cedidos o libres sin costo de traspaso ni prima.
    if (loansInCount(g, club) < PLAYERS.maxLoansIn) prop = marketProposals(g, club, pos, ovr, 'loan', taken, replacing);
    if (!prop) prop = freeAgentProposal(g, club, pos, ovr, replacing);
  } else if (paid) {
    // El DT compara mercado y agentes libres y pide la mejora más grande para el puesto (a igual OVR, la más barata).
    const market = marketProposals(g, club, pos, ovr, 'transfer', taken, replacing);
    const free = searchProfile(club, replacing) !== 'Formar y Vender' ? freeAgentProposal(g, club, pos, ovr, replacing) : null;
    const cost = (x: TransferProposal): number => x.fee + x.signingBonus;
    prop = !market ? free : !free ? market : free.player.ovr > market.player.ovr || (free.player.ovr === market.player.ovr && cost(free) < cost(market)) ? free : market;
  } else {
    prop = loansInCount(g, club) < PLAYERS.maxLoansIn && chance(g.rng, TRANSFERS.loanProposalChance) ? marketProposals(g, club, pos, ovr, 'loan', taken, replacing) : null;
    if (!prop) prop = freeAgentProposal(g, club, pos, ovr, replacing);
  }
  if (prop) taken.add(prop.player.id);
  return prop;
}

/** Condiciones de la contraoferta según la ronda: la segunda (tras un rechazo) ofrece más y se acepta con más probabilidad. */
export function counterTermsFor(prop: TransferProposal): { fee: number; wage: number; sellerAccept: number } {
  const r2 = prop.round >= 1;
  return {
    fee: r2 ? TRANSFERS.counterRound2.fee : TRANSFERS.counterFee,
    wage: r2 ? TRANSFERS.counterRound2.wage : TRANSFERS.counterWage,
    sellerAccept: r2 ? TRANSFERS.counterRound2.sellerAccept : TRANSFERS.counterSellerAccept,
  };
}

export function proposalOptions(g: Game, club: Club, prop: TransferProposal): DecisionOption[] {
  const cost = prop.fee + prop.signingBonus;
  const opts: DecisionOption[] = [
    {
      id: 'approve',
      label: 'Aprobar',
      consequence: `Caja ${fmtExact(club.balance)} → ${fmtExact(club.balance - cost)}. Masa salarial +${fmtExactWeekly(prop.wage)}.`,
    },
  ];
  if (prop.round < TRANSFERS.maxCounterRounds)
    opts.push({
      id: 'counter',
      label: 'Contraofertar',
      consequence:
        prop.kind === 'transfer'
          ? `Ofrecer ${fmtExact(roundMoney(prop.fee * counterTermsFor(prop).fee))} y ${fmtExactWeekly(Math.round(prop.wage * counterTermsFor(prop).wage))}.`
          : `Ofrecer ${fmtExactWeekly(Math.round(prop.wage * counterTermsFor(prop).wage))}.`,
    });
  opts.push({ id: 'veto', label: 'Vetar', consequence: `El DT pierde ${-MANAGER.vetoConfidence} de confianza.` });
  void g;
  return opts;
}

function proposalBody(g: Game, club: Club, prop: TransferProposal): string {
  const p = prop.player;
  const from = prop.fromClub ? getClub(g, prop.fromClub).name : 'libre';
  const what =
    prop.kind === 'loan'
      ? `a préstamo desde ${from}, pagando el ${Math.round(PLAYERS.loanWageShare * 100)} % del sueldo`
      : prop.kind === 'free'
        ? 'como agente libre'
        : `desde ${from} por ${fmtExact(prop.fee)}`;
  const bonus = prop.signingBonus > 0 ? ` Prima de firma ${fmtExact(prop.signingBonus)}.` : '';
  return `${club.manager.name} pide a ${p.name} (${p.pos}, ${p.age} años, OVR ${p.ovr}, POT ${p.pot}) ${what}. Sueldo ${fmtExactWeekly(prop.wage)} por ${prop.years} ${prop.years === 1 ? 'año' : 'años'}.${bonus}`;
}

export function windowEnd(week: number): number {
  for (const [a, b] of CALENDAR.windows) if (week >= a && week <= b) return b;
  return week;
}

export function inWindow(week: number): boolean {
  return CALENDAR.windows.some(([a, b]) => week >= a && week <= b);
}

/** Cantidad de pedidos de la ventana: la del escalón de presupuesto (o 1–3 en partidas viejas). */
function proposalCount(g: Game, club: Club, weak: number, a: number, b: number): number {
  const wb = club.windowBudget;
  if (!wb) return weak >= 3 ? b : Math.min(b, Math.max(a, int(g.rng, a, b - 1)));
  const [lo, hi] = WINDOW_BUDGET.proposals[wb.tier];
  // Austeridad: un refuerzo solo si hay necesidad (titulares bajo el piso de la división o plantel corto).
  if (wb.tier === 'Austeridad') return weak > 0 || club.squad.length < PLAYERS.minSquad ? hi : lo;
  return weak >= 3 ? hi : int(g.rng, lo, hi);
}

/** Opciones de una tanda del DT (Bloque 5 · Fase 3). */
export interface BatchOptions {
  /** Primera tanda de la ventana (la del presupuesto): lleva ~la mitad del techo. */
  first?: boolean;
  /** Semana en que el presidente ve la tanda (por defecto, la actual). */
  visible?: number;
  /** Solo repone los puestos de titulares vendidos. */
  replaceOnly?: boolean;
}

/** Costo en caja y sueldo semanal de lo que el DT ya pidió y sigue pendiente (cuenta contra el techo). */
function pendingCommitment(g: Game): { cost: number; wage: number; ids: number[]; pos: Pos[] } {
  const props = g.decisions.flatMap((d) => (d.kind === 'proposal' ? [d.proposal] : []));
  return {
    cost: props.reduce((a, x) => a + x.fee + x.signingBonus, 0),
    wage: props.reduce((a, x) => a + x.wage, 0),
    ids: props.map((x) => x.player.id),
    pos: props.map((x) => x.player.pos),
  };
}

/**
 * Genera una tanda de pedidos del DT para el club del usuario. El presupuesto de la ventana es el techo TOTAL: cada
 * tanda usa una parte de lo que queda sin comprometer (la primera, la mitad). La cantidad sale de `planBatch`: depende
 * del DT (scouting, confianza, perfil) y del escalón. Sin presupuesto de ventana (partidas viejas): 1–3 como antes.
 */
export function generateProposals(g: Game, club: Club, opts: BatchOptions = {}): number {
  const first = opts.first ?? true;
  const visible = opts.visible ?? g.week;
  const [a, b] = TRANSFERS.proposalsPerWindow;
  // Más pedidos cuantos más titulares estén por debajo del piso de la división.
  const floor = TIERS[club.tier].ovrMin + 1;
  const weak = plannedXI(club).filter((x) => x.eff < floor).length;
  // Sin tope de plantel: el DT no pide refuerzos si el plantel (con los pedidos pendientes) ya es largo. Es un umbral;
  // lo que frena un plantel grande es la plata (sueldos) y la moral de los que no juegan.
  const pend = pendingCommitment(g);
  const pending = pend.pos.length;
  const occupancy = club.squad.length + pending;
  const slots = PLAYERS.maxSquad - occupancy;
  const fair = club.windowBudget !== undefined;
  if (slots <= 0 || occupancy >= SQUAD.longFrom) {
    if (first) addNews(g, `El DT no pide refuerzos: el plantel ya es largo (${occupancy} contando pedidos). Liberá lugares para recibir pedidos.`);
    if (fair) noteBatch(g, visible, [], !opts.replaceOnly);
    return 0;
  }
  const plan = fair ? planBatch(g, club, { first, visible, replaceOnly: opts.replaceOnly }) : null;
  const n = Math.min(slots, plan ? plan.count : proposalCount(g, club, weak, a, b));
  const taken = new Set<number>(pend.ids);
  // Cada pedido reserva su parte del presupuesto: la suma de la ventana no puede excederlo.
  const budgets = { transfer: club.transferBudget, wage: club.wageBudget };
  const share = plan ? plan.share : 1;
  const free = Math.max(0, club.transferBudget - pend.cost);
  club.transferBudget = Math.min(free * share, ffpTransferRoom(g, club));
  const wageNow = weeklyWages(club);
  // El margen salarial es un límite real: la primera tanda usa buena parte y las siguientes, lo que quede (menos lo ya pedido).
  const wageShare = first && fair ? MERCADO_VIVO.firstBatchWageShare : 1;
  club.wageBudget = wageNow + Math.max(0, budgets.wage - pend.wage - wageNow) * wageShare;
  // Un pedido por puesto flojo del XI, del peor al mejor (si para uno no hay candidato, pasa al siguiente).
  let slotsList = weakSlots(club);
  const freed = fair ? freedPositions(g) : [];
  // Un pedido pendiente ya cubre su puesto; un veto libera el puesto una semana.
  for (const pos of pend.pos) {
    const k = slotsList.findIndex((x) => x.pos === pos);
    if (k >= 0 && slotsList.length > 1) slotsList.splice(k, 1);
  }
  slotsList = slotsList.filter((x) => !freed.includes(x.pos));
  if (plan) {
    const first2: WeakSlot[] = [];
    for (const pos of plan.replace) {
      const k = slotsList.findIndex((x) => x.pos === pos);
      if (k >= 0) first2.push(...slotsList.splice(k, 1));
    }
    slotsList = [...first2, ...slotsList];
  }
  const targets = slotsList.slice(0, n + 2);
  let made = 0;
  const replaced: Pos[] = [];
  for (const slot of targets) {
    if (made >= n) break;
    // Con presupuesto de ventana, cada pedido usa su parte del techo (caja y margen salarial) para que entren todos.
    const pool = { transfer: club.transferBudget, wage: club.wageBudget };
    if (fair) {
      // Como mucho la mitad del techo restante por pedido: pedir más no estrecha al DT (si no entra, prueba con todo lo que queda).
      const left = Math.min(n - made, 2);
      club.transferBudget = pool.transfer / left;
      club.wageBudget = weeklyWages(club) + Math.max(0, pool.wage - weeklyWages(club)) / left;
    }
    const replacing = plan?.replace.includes(slot.pos) ?? false;
    let prop = buildProposal(g, club, taken, slot, replacing);
    club.transferBudget = pool.transfer;
    club.wageBudget = pool.wage;
    // Si con su parte no aparece nadie, prueba con todo lo que queda del techo.
    if (!prop && fair && n - made > 0) prop = buildProposal(g, club, taken, slot, replacing);
    if (!prop) continue;
    club.transferBudget -= prop.fee + prop.signingBonus;
    club.wageBudget -= prop.wage;
    addDecision(g, {
      kind: 'proposal',
      proposal: prop,
      title: `Pedido del DT: ${prop.player.name}`,
      body: proposalBody(g, club, prop),
      options: proposalOptions(g, club, prop),
      defaultOption: 'expire',
      expires: plan ? plan.expiresFor(made) : windowEnd(g.week),
    });
    if (replacing) replaced.push(slot.pos);
    made++;
  }
  club.transferBudget = budgets.transfer;
  club.wageBudget = budgets.wage;
  if (fair) noteBatch(g, visible, replaced, !opts.replaceOnly);
  return made;
}

/**
 * Parte del sueldo del jugador que paga el club en una cesión entrante. Un pedido aprobado tal cual cobra siempre
 * `PLAYERS.loanWageShare`; una contraoferta fija el sueldo acordado (`prop.wage`, lo que paga el club por semana)
 * y la parte sale de dividirlo por el sueldo completo del jugador, acotada a (0, 1].
 */
export function loanShareFor(prop: TransferProposal, player: Player): number {
  if (player.wage <= 0 || prop.wage === Math.round(player.wage * PLAYERS.loanWageShare)) return PLAYERS.loanWageShare;
  return Math.min(1, Math.max(prop.wage, 1) / player.wage);
}

/** Por qué un fichaje no se concreta hoy. `fatal`: no se va a poder cerrar nunca (el jugador ya no está). */
export interface SigningBlock {
  message: string;
  fatal: boolean;
}

/**
 * Condiciones de `executeSigning`, con el motivo en castellano. Devuelve `null` si el fichaje entra.
 * Con `wageCap`, además exige que la masa salarial más el sueldo del pedido no pase el tope de sueldos
 * (`wageBudget`): rige solo al club del usuario al aprobar o contraofertar un pedido del DT (la IA ficha por
 * otros caminos y los llamados directos al motor, como los tests de contabilidad, no lo piden).
 */
export function signingBlock(g: Game, buyer: Club, prop: TransferProposal, wageCap = false): SigningBlock | null {
  const name = prop.player.name;
  if (prop.fromClub) {
    const seller = getClub(g, prop.fromClub);
    if (!seller.squad.some((p) => p.id === prop.player.id))
      return { message: `${name} ya no está disponible: ${seller.name} lo dio de baja del plantel.`, fatal: true };
  }
  const cost = prop.fee + prop.signingBonus;
  if (buyer.squad.length >= PLAYERS.maxSquad)
    return { message: `No hay lugar para ${name}: el plantel llegó al máximo técnico (${PLAYERS.maxSquad}). Liberá un lugar.`, fatal: false };
  if (prop.kind === 'loan' && buyer.squad.filter((p) => p.loanFrom).length >= PLAYERS.maxLoansIn)
    return { message: `No entra otra cesión: ya hay ${PLAYERS.maxLoansIn} cedidos en el plantel.`, fatal: false };
  const room = ffpTransferRoom(g, buyer);
  if (cost > room)
    return { message: `Sanción FFP: el gasto neto en traspasos no puede superar £0. Vendé antes de cerrar a ${name}.`, fatal: false };
  if (!canSpend(buyer, cost))
    return { message: `No alcanza la caja para cerrar a ${name}: ${fmtExact(cost)} pasarían el tope de deuda.`, fatal: false };
  if (wageCap && buyer.isUser) {
    const now = weeklyWages(buyer);
    // `prop.wage` ya es lo que paga el club por semana (en una cesión, su parte del sueldo).
    const after = now + prop.wage;
    if (after > buyer.wageBudget + TRANSFERS.wageBudgetSlack)
      return {
        message: `Supera el tope de sueldos: ${fmtExactWeekly(now)} → ${fmtExactWeekly(after)}, tope ${fmtExactWeekly(buyer.wageBudget)}.`,
        fatal: false,
      };
  }
  return null;
}

/** Ejecuta el fichaje (traspaso, libre o cesión). `wageCap`: respetar el tope de sueldos (ver `signingBlock`). */
export function executeSigning(g: Game, buyer: Club, prop: TransferProposal, wageCap = false): boolean {
  const cost = prop.fee + prop.signingBonus;
  if (signingBlock(g, buyer, prop, wageCap)) return false;
  let player = prop.player;
  if (prop.fromClub) {
    const seller = getClub(g, prop.fromClub);
    const idx = seller.squad.findIndex((p) => p.id === prop.player.id);
    if (idx < 0) return false;
    player = seller.squad[idx] as Player;
    if (prop.kind === 'loan') {
      seller.squad.splice(idx, 1);
    } else {
      seller.squad.splice(idx, 1);
      credit(seller, 'transfersIn', prop.fee);
    }
  }
  debit(buyer, 'transfersOut', prop.fee);
  debit(buyer, 'signing', prop.signingBonus);
  buyer.transferBudget = Math.max(0, buyer.transferBudget - cost);
  if (prop.kind === 'loan') {
    player.loanFrom = prop.fromClub;
    player.loanShare = loanShareFor(prop, player);
  } else {
    player.wage = prop.wage;
    player.years = prop.years;
    player.paid = prop.fee;
    player.loanFrom = null;
    player.loanShare = 1;
  }
  player.morale = Math.max(player.morale, 65);
  player.underpaid = false;
  player.noRenew = false;
  player.wantsOut = false;
  resetCareer(player);
  noteTransferRecord(buyer, 'recordSigning', player, prop.fee, g.season);
  if (prop.kind === 'free' && TIERS[buyer.tier].paidTransfers) {
    const A = PLAYERS.adaptation;
    player.adaptDelta = Math.round(range(g.rng, -A.range, A.range) * (1 - buyer.manager.S / SCOUTING_DIV.adaptation));
    player.adaptLeft = A.matches;
  }
  buyer.squad.push(player);
  return true;
}

/**
 * Qué pasó con el pedido tras decidir:
 * - `closed`: ya no está en `g.decisions` (se concretó, se vetó, venció o se rompió la negociación).
 * - `blocked`: falló por una restricción recuperable (plantel lleno, caja, techo de la ventana, cupo de cesiones,
 *   FFP, tope de sueldos). El pedido SIGUE en `g.decisions`, idéntico (mismo id, ronda y opciones).
 * - `renegotiating`: rechazaron la contraoferta; el pedido sigue con la ronda siguiente y las opciones nuevas.
 */
export type ProposalStatus = 'closed' | 'blocked' | 'renegotiating';
export interface ProposalOutcome {
  message: string;
  status: ProposalStatus;
}

function dropDecision(g: Game, id: number): void {
  const i = g.decisions.findIndex((x) => x.id === id);
  if (i >= 0) g.decisions.splice(i, 1);
}

export function resolveProposal(g: Game, d: Extract<Decision, { kind: 'proposal' }>, option: string): ProposalOutcome {
  const club = getClub(g, g.userId);
  const prop = d.proposal;
  const m = club.manager;
  const closed = (message: string): ProposalOutcome => {
    dropDecision(g, d.id);
    return { message, status: 'closed' };
  };
  const blocked = (message: string): ProposalOutcome => ({ message, status: 'blocked' });
  // Falla recuperable: el pedido queda; si el jugador ya no está disponible, no hay nada que esperar y se cierra.
  const fail = (b: SigningBlock): ProposalOutcome => (b.fatal ? closed(b.message) : blocked(b.message));
  if (option === 'veto') {
    applyManagerConfidence(m, MANAGER.vetoConfidence);
    noteVeto(g, prop.player.pos);
    const doubled = noteProposalForPromise(g, false) !== 0;
    return closed(`Vetaste el pedido de ${prop.player.name}.${doubled ? ' Rompe la promesa del blindaje: el DT lo siente el doble.' : ''}`);
  }
  if (option === 'expire') {
    noteProposalExpiredForPromise(g);
    return closed(`Venció el pedido de ${prop.player.name}.`);
  }
  if (option !== 'approve' && option !== 'counter') return blocked('Opción desconocida: el pedido sigue pendiente.');
  const terms = counterTermsFor(prop);
  const cost = option === 'counter' ? roundMoney(prop.fee * terms.fee) + prop.signingBonus : prop.fee + prop.signingBonus;
  if (club.windowBudget && cost > club.transferBudget + 0.5)
    return blocked(`Supera el presupuesto restante de la ventana (${fmtExact(club.transferBudget)}): no se puede cerrar a ${prop.player.name}.`);
  if (option === 'counter') {
    const newFee = roundMoney(prop.fee * terms.fee);
    const newWage = Math.round(prop.wage * terms.wage);
    const sellerOk = prop.kind === 'transfer' ? chance(g.rng, terms.sellerAccept) : true;
    const playerOk = acceptsWage(g, prop.player, newWage, prop.wage);
    if (sellerOk && playerOk) {
      // Aceptada por las dos partes pero imposible de cerrar hoy: se conserva el pedido ORIGINAL (misma ronda).
      const deal = { ...prop, fee: newFee, wage: newWage };
      const why = signingBlock(g, club, deal, true);
      if (why) return fail(why);
      if (!executeSigning(g, club, deal, true)) return blocked(`No se pudo cerrar a ${prop.player.name}: el pedido sigue pendiente.`);
      dropDecision(g, d.id);
      m.confidence = Math.min(100, m.confidence + MANAGER.approveConfidence);
      noteProposalForPromise(g, true);
      return { message: `Contraoferta aceptada: ${prop.player.name} firma por ${fmtExactWeekly(newWage)}.`, status: 'closed' };
    }
    dropDecision(g, d.id);
    prop.round++;
    if (prop.round >= TRANSFERS.maxCounterRounds) return { message: `Se rompió la negociación por ${prop.player.name}.`, status: 'closed' };
    g.decisions.push({ ...d, proposal: prop, options: proposalOptions(g, club, prop), body: `${d.body} Rechazaron tu contraoferta.` });
    return { message: `Rechazaron la contraoferta por ${prop.player.name}.`, status: 'renegotiating' };
  }
  const why = signingBlock(g, club, prop, true);
  if (why) return fail(why);
  if (!executeSigning(g, club, prop, true)) return blocked(`No se pudo cerrar a ${prop.player.name}: el pedido sigue pendiente.`);
  dropDecision(g, d.id);
  m.confidence = Math.min(100, m.confidence + MANAGER.approveConfidence);
  noteProposalForPromise(g, true);
  return closed(`${prop.player.name} es nuevo jugador de ${club.name}.`);
}

/* ------------------------------------------------------------------ */
/* Ofertas entrantes                                                   */
/* ------------------------------------------------------------------ */
export function sellPlayer(seller: Club, player: Player, buyer: Club, amount: number, season = 0): void {
  const idx = seller.squad.findIndex((p) => p.id === player.id);
  if (idx < 0) return;
  seller.squad.splice(idx, 1);
  credit(seller, 'transfersIn', amount);
  debit(buyer, 'transfersOut', amount);
  player.wage = Math.round(Math.max(player.wage, wRef(player.ovr)));
  player.paid = amount;
  player.wantsOut = false;
  delete player.loanListed;
  player.morale = 65;
  player.underpaid = false;
  player.noRenew = false;
  noteTransferRecord(seller, 'recordSale', player, amount, season);
  resetCareer(player);
  buyer.squad.push(player);
}

/** Vender a `player` deja al club con al menos `minSquad` jugadores y con otro arquero propio si él es arquero. */
export function canSellWithoutBreakingSquad(club: Club, player: Player): boolean {
  return squadSaleBlock(club, player) === null;
}

/** Motivo (en castellano) por el que vender a `player` rompería el plantel; `null` si se puede. */
export function squadSaleBlock(club: Club, player: Player): string | null {
  if (club.squad.length - 1 < PLAYERS.minSquad)
    return `No se puede vender a ${player.name}: el plantel quedaría con menos de ${PLAYERS.minSquad} jugadores.`;
  if (player.pos === 'POR' && !club.squad.some((x) => x.id !== player.id && x.pos === 'POR' && !x.loanFrom))
    return `No se puede vender a ${player.name}: es el último arquero del plantel.`;
  return null;
}

/**
 * Primera oferta nueva de la semana por un jugador del club (Bloque 5 · Fase 3: según la necesidad de los compradores,
 * ver `generateMarketBids`, que puede generar varias). Nunca en la última semana de la ventana (vencería sin verse).
 */
export function generateBid(g: Game, club: Club): Decision | null {
  return generateMarketBids(g, club)[0] ?? null;
}

/** Pone (o saca) en venta a un jugador del plantel del usuario. */
export function setTransferListed(g: Game, playerId: number, listed: boolean): { ok: boolean; message: string } {
  const club = getClub(g, g.userId);
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'El jugador no está en el plantel.' };
  if (p.loanFrom) return { ok: false, message: 'Es un cedido: no se puede vender.' };
  const wasListed = p.transferListed === true;
  p.transferListed = listed;
  // Un ídolo que quiere quedarse: el castigo por ponerlo en venta se aplica una sola vez por temporada (no al listar/deslistar).
  if (listed && !wasListed && p.idolListedSeason !== g.season && idolExitPenalty(g, p, 'activo') > 0) p.idolListedSeason = g.season;
  if (!listed) return { ok: true, message: `${p.name} sale de la lista de transferibles.` };
  const over = isOversized(club, p);
  return {
    ok: true,
    message: over
      ? `${p.name} está en venta. Supera el nivel de la división: en la ventana de verano (semanas 1–4) llega una oferta garantizada de un club de arriba.`
      : `${p.name} está en venta: es candidato preferido para las ofertas que lleguen.`,
  };
}

/** Sobredimensionado: su OVR supera el máximo de la división actual del club. */
export function isOversized(club: Club, p: Player): boolean {
  return p.ovr > TIERS[club.tier].ovrMax && club.tier > 1;
}

/** Valor y rango de la liquidación garantizada de un jugador sobredimensionado (en el mercado del comprador). */
export function liquidationRange(club: Club, p: Player): { buyerTier: Tier; min: number; max: number } {
  const buyerTier = Math.max(1, club.tier - 1) as Tier;
  const v = playerValue(p, buyerTier) * approvalBand(club.approval).offers;
  return { buyerTier, min: roundMoney(v * TRANSFERS.liquidationMin), max: roundMoney(v * TRANSFERS.liquidationMax) };
}

/**
 * Liquidación justa en la ventana de verano: cada jugador en venta y sobredimensionado recibe una oferta
 * garantizada de un club de una división superior (una por semana mientras no haya otra pendiente por él).
 */
export function generateLiquidationBids(g: Game, club: Club): number {
  const [w0, w1] = CALENDAR.windows[0];
  // También desde N5: el comprador es de una división con traspasos pagos (igual que la IA descendida).
  if (g.week < w0 || g.week > w1 || !TIERS[Math.max(1, club.tier - 1) as Tier].paidTransfers) return 0;
  const pending = new Set(g.decisions.filter((d) => d.kind === 'bid' && d.title.startsWith('Liquidación')).map((d) => (d as Extract<Decision, { kind: 'bid' }>).bid.playerId));
  let made = 0;
  for (const p of club.squad) {
    if (!p.transferListed || p.loanFrom || pending.has(p.id) || !isOversized(club, p)) continue;
    const { buyerTier } = liquidationRange(club, p);
    // La liquidación garantizada reemplaza a una oferta común pendiente por el mismo jugador.
    g.decisions = g.decisions.filter((d) => !(d.kind === 'bid' && d.bid.playerId === p.id));
    const pool = g.divisions[buyerTier].map((id) => getClub(g, id)).filter((c) => !c.isUser);
    if (pool.length === 0) continue;
    const amount = roundMoney(playerValue(p, buyerTier) * range(g.rng, TRANSFERS.liquidationMin, TRANSFERS.liquidationMax) * approvalBand(club.approval).offers);
    // Garantizada: compra uno de los clubes de arriba con más caja, que pueda pagarla y no tenga el plantel desbordado
    // (auditoría A6: antes siempre el de más caja, que acumulaba jugadores). Sub-semilla: no mueve `g.rng`.
    const able = pool.filter((c) => c.balance >= amount && c.squad.length < SQUAD.aiBuyMax);
    const top = [...(able.length > 0 ? able : pool)].sort((a, b) => b.balance - a.balance || (a.id < b.id ? -1 : 1)).slice(0, 5);
    const buyer = top[int(mercadoRng(g, 'liquidacion', p.id), 0, top.length - 1)] as Club;
    addDecision(g, {
      kind: 'bid',
      bid: { clubId: buyer.id, playerId: p.id, amount },
      title: `Liquidación: oferta por ${p.name}`,
      body: `${buyer.name} (${TIERS[buyerTier].name}) ofrece ${fmtExact(amount)} por ${p.name} (${p.pos}, OVR ${p.ovr}), que supera el nivel de la ${TIERS[club.tier].name}.`,
      // Más opciones: aceptar, reventa, cesión a ese club (si se puede) y rechazar; sin contraoferta (es una oferta garantizada).
      options: bidOptions(p, amount, true, { g, buyerId: buyer.id, liquidation: true }),
      defaultOption: 'reject',
      // Se genera al avanzar la semana: queda visible toda la semana siguiente.
      expires: g.week + 1,
    });
    made++;
  }
  return made;
}

/**
 * Golpe a la confianza del DT por aceptar la oferta por un titular que no quería irse y que el presidente no había
 * puesto en venta (0 si no corresponde). Lo usan el motor (`resolveBid`) y el texto de consecuencias.
 */
export function starterSaleHit(g: Game, player: Player): number {
  if (player.wantsOut || player.transferListed) return 0;
  return plannedXI(userClub(g)).some((x) => x.player?.id === player.id) ? TRANSFERS.starterSaleConfidenceHit : 0;
}

/**
 * Una venta del club del usuario durante la ventana devuelve una parte de lo cobrado al techo de traspasos de la
 * ventana (`MERCADO_VIVO.saleToCeilingShare`): el DT repone con ese dinero y no con el techo anterior a la venta.
 */
export function returnSaleToCeiling(g: Game, club: Club, amount: number): void {
  if (!club.isUser || !activeWindowBudget(g, club) || !TIERS[club.tier].paidTransfers) return;
  club.transferBudget += roundMoney(amount * MERCADO_VIVO.saleToCeilingShare);
}

/** Cierra la venta de `player` al comprador de la oferta por `amount` (confianza, ídolo, clásico, titular vendido y reemplazo). */
export function completeBidSale(g: Game, player: Player, buyerId: string, amount: number): string {
  const club = getClub(g, g.userId);
  const buyer = getClub(g, buyerId);
  const hit = starterSaleHit(g, player);
  if (hit > 0) applyManagerConfidence(club.manager, -hit);
  if (player.transferListed) markLegendExit(g, player, 'venta');
  else idolExitPenalty(g, player, 'venta');
  const { starter, classic } = noteBidSale(g, club, player, buyer);
  sellPlayer(club, player, buyer, amount, g.season);
  returnSaleToCeiling(g, club, amount);
  player.transferListed = false;
  if (starter) afterStarterSold(g, club, player.pos);
  const tail = classic ? ` Le vendiste a tu clásico: la hinchada no lo perdona (aprobación −${MERCADO_VIVO.bids.classicSaleApprovalHit}).` : '';
  return `Vendiste a ${player.name} por ${fmtExact(amount)}.${tail}`;
}

export function resolveBid(g: Game, d: Extract<Decision, { kind: 'bid' }>, option: string): string {
  const club = getClub(g, g.userId);
  const player = club.squad.find((p) => p.id === d.bid.playerId);
  if (!player) return 'El jugador ya no está en el club.';
  if (option === 'accept') return completeBidSale(g, player, d.bid.clubId, d.bid.amount);
  // Más opciones: «Vender con % de reventa» (cobra menos hoy y un % de la ganancia si ese club lo revende) y «Cederlo a ese club».
  if (option === 'resale') {
    const t = resaleTerms(d.bid.amount);
    const msg = completeBidSale(g, player, d.bid.clubId, t.now);
    startResale(g, club, player, t.now);
    return `${msg} Cobrás ${Math.round(t.share * 100)} % de la ganancia si lo revenden en ${t.seasons} temporadas (hasta ${fmtExact(t.cap)}).`;
  }
  if (option === 'loan') {
    const { block, offer } = getBidLoanStatus(g, player.id, d.bid.clubId);
    if (block || !offer) return loanBlockMessage(block ?? 'Sin interesados');
    return applyLoanOut(g, offer);
  }
  if (player.wantsOut || player.personality === 'Ambicioso') player.morale = Math.max(0, player.morale + PLAYERS.morale.wantsOut);
  return `Rechazaste la oferta por ${player.name}.`;
}

/**
 * Oferta con tope de titulares o contraoferta (Fase 3): devuelve el resultado si esta opción se resuelve acá
 * (la decisión puede seguir pendiente), o `null` si va por `resolveBid`.
 */
export function resolveBidSpecial(g: Game, d: Extract<Decision, { kind: 'bid' }>, option: string): ProposalOutcome | null {
  const club = getClub(g, g.userId);
  const player = club.squad.find((p) => p.id === d.bid.playerId);
  if (!player) return null;
  const block = bidBlock(g, club, d, option);
  if (block) return { message: block, status: 'blocked' };
  if (option !== 'counter') return null;
  if (d.bid.countered) return { message: 'Ya contraofertaste: solo se puede una vez.', status: 'blocked' };
  const r = counterBid(g, d);
  if (!r) return null;
  if (r.outcome === 'accepted') {
    dropDecision(g, d.id);
    return { message: `${r.message} ${completeBidSale(g, player, d.bid.clubId, r.amount)}`, status: 'closed' };
  }
  if (r.outcome === 'left') {
    dropDecision(g, d.id);
    return { message: r.message, status: 'closed' };
  }
  // Rebaja: la oferta sigue con el nuevo monto, sin otra contraoferta, y con un día más para pensarla.
  d.bid.amount = r.amount;
  d.options = bidOptions(player, r.amount, true, { g, buyerId: d.bid.clubId });
  d.body = `${d.body} ${r.message}`;
  d.expires = Math.max(d.expires, g.week + 1);
  return { message: r.message, status: 'renegotiating' };
}

/* ------------------------------------------------------------------ */
/* Renovaciones                                                        */
/* ------------------------------------------------------------------ */
export interface ContractTerms {
  wage: number;
  years: number;
  bonuses: boolean;
  clause: number | null;
  relegationCut: boolean;
}

/** Mejora el contrato vigente de un jugador (sueldo justo). Quita la marca de mal pago. */
export function improveContract(g: Game, club: Club, player: Player): boolean {
  const ask = demandedWage(player, club);
  if (player.wage >= ask) return false;
  if (!acceptsWage(g, player, ask, ask)) return false;
  player.wage = Math.round(ask);
  player.underpaid = false;
  player.noRenew = false;
  player.morale = Math.min(100, player.morale + 10);
  return true;
}

/** Ofrece renovar: devuelve true si el jugador acepta. */
export function offerRenewal(g: Game, club: Club, player: Player, terms: ContractTerms): boolean {
  const demanded = renewalWage(player, club) * (terms.bonuses ? 1 : NO_BONUSES_FACTOR) * (terms.relegationCut ? 1 + PLAYERS.relegationCutRaise : 1);
  if (!acceptsWage(g, player, terms.wage, demanded)) return false;
  applyRenewalTerms(g, player, terms);
  return true;
}

/** Firma el contrato nuevo (el jugador ya aceptó): sueldo (desde la próxima temporada si es en plena temporada), años, bonos y cláusula. */
export function applyRenewalTerms(g: Game, player: Player, terms: ContractTerms): void {
  player.underpaid = false;
  player.noRenew = false;
  // El contrato nuevo empieza la próxima temporada: se suma al año en curso. El sueldo nuevo también rige desde
  // entonces (se aplica en la transición); en el cierre, el jugador vencido ya entra con el sueldo de la temporada que viene.
  if (g.closing) {
    player.wage = Math.round(terms.wage);
    delete player.pendingWage;
  } else if (Math.round(terms.wage) !== player.wage) player.pendingWage = Math.round(terms.wage);
  else delete player.pendingWage;
  player.years = Math.max(0, player.years) + terms.years;
  player.bonuses = terms.bonuses;
  player.clause = terms.clause;
  player.relegationCut = terms.relegationCut;
}

export function renewalTerms(g: Game, club: Club, player: Player, option: string): ContractTerms | null {
  const ask = renewalWage(player, club);
  const [ymin, ymax] = TIERS[club.tier].contractYears;
  const years = int(g.rng, ymin, ymax);
  const clause = TIERS[club.tier].paidTransfers ? roundMoney(valueOf(player, club) * PLAYERS.clauseFactor) : null;
  const [r0, r1] = PLAYERS.noBonusesRaise;
  switch (option) {
    case 'renew':
      return { wage: ask, years, bonuses: true, clause, relegationCut: false };
    case 'renewNoBonus':
      return { wage: ask * (1 + (r0 + r1) / 2), years, bonuses: false, clause, relegationCut: false };
    case 'renewCut':
      return { wage: ask * (1 + PLAYERS.relegationCutRaise), years, bonuses: true, clause, relegationCut: true };
    case 'lowball':
      return { wage: wRef(player.ovr) * PLAYERS.lowballShare, years, bonuses: true, clause, relegationCut: false };
    default:
      return null;
  }
}

export function createRenewals(g: Game, club: Club): void {
  for (const p of club.squad) {
    if (p.loanFrom || p.years > 1) continue;
    if (g.decisions.some((d) => d.kind === 'renewal' && d.playerId === p.id)) continue;
    const ask = Math.round(renewalWage(p, club));
    const demand = newcomerDemandText(p, club);
    // Más opciones: 5 (1, 2 o 3 años, con rebaja y dejar libre) con las consecuencias exactas de `getRenewalOptions`.
    const prev = getRenewalOptions(g, p.id);
    const options: DecisionOption[] = (prev?.options ?? []).map((o) => ({
      id: o.id,
      label: o.label,
      consequence: o.id === 'renew2' && demand ? `${o.consequence} ${demand}` : o.consequence,
    }));
    addDecision(g, {
      kind: 'renewal',
      playerId: p.id,
      ask,
      years: 1,
      title: `Renovación: ${p.name}`,
      body: `${p.name} (${p.pos}, ${p.age} años, OVR ${p.ovr}) termina contrato. Cobra ${fmtExactWeekly(p.wage)}.`,
      options,
      defaultOption: 'release',
      expires: CALENDAR.playoffFinal,
    });
  }
}

export function resolveRenewal(g: Game, d: Extract<Decision, { kind: 'renewal' }>, option: string): string {
  const club = getClub(g, g.userId);
  const p = club.squad.find((x) => x.id === d.playerId);
  if (!p) return 'El jugador ya no está.';
  if (isNewRenewalOption(option)) {
    const r = applyNewRenewal(g, club, p, option);
    return r.accepted && !g.closing ? `${r.message.replace(/\.$/, '')} desde la próxima temporada.` : r.message;
  }
  const terms = renewalTerms(g, club, p, option);
  if (!terms) {
    idolExitPenalty(g, p, 'libre');
    p.noRenew = true;
    return `${p.name} se irá libre al final de la temporada.`;
  }
  if (offerRenewal(g, club, p, terms))
    return `${p.name} renovó por ${terms.years} años a ${fmtExactWeekly(terms.wage)}${g.closing ? '' : ' desde la próxima temporada'}.`;
  p.noRenew = true;
  return `${p.name} rechazó la oferta y se irá libre.`;
}

/* ------------------------------------------------------------------ */
/* Presupuesto de la ventana del DT (4 escalones)                      */
/* ------------------------------------------------------------------ */
/** Índice de la ventana que abre en esta semana (0 verano, 1 invierno), o null. */
export function windowOpening(week: number): 0 | 1 | null {
  const i = CALENDAR.windows.findIndex(([a]) => a === week);
  return i === 0 || i === 1 ? i : null;
}

/** Índice de la ventana en curso, o null fuera de ventana. */
export function currentWindow(week: number): 0 | 1 | null {
  const i = CALENDAR.windows.findIndex(([a, b]) => week >= a && week <= b);
  return i === 0 || i === 1 ? i : null;
}

/** Techo de gasto en traspasos y primas de un escalón: proporcional al ingreso anual de la división (N6–N5: £0, sin traspasos pagos). */
export function windowBudgetAmount(tier: Tier, b: BudgetTier): number {
  return TIERS[tier].paidTransfers ? roundMoney(TIERS[tier].annualRevenue * WINDOW_BUDGET.share[b] * (WINDOW_BUDGET.divisionScale[tier] ?? 1)) : 0;
}

/**
 * Tope de masa salarial semanal que habilita un escalón: tope vigente (como mucho la masa de referencia de la
 * división) + margen × masa de referencia. Así elegir escalones altos ventana tras ventana no infla los sueldos sin freno (un
 * club que ya gasta por encima de la referencia no suma más que el margen) y Austeridad nunca sube el tope.
 */
export function windowWageCap(club: Club, b: BudgetTier): number {
  const ref = TIERS[club.tier].weeklyWageBill;
  // Margen sobre el tope de sueldos vigente, con la referencia como base máxima: no se compone ventana tras ventana,
  // Austeridad nunca sube el tope y un recién ascendido no hereda de golpe la masa de su nueva división.
  return Math.round(Math.min(ref, club.wageBudget) + ref * WINDOW_BUDGET.wageRoom[b]);
}

/** Presupuesto vigente del usuario si corresponde a la ventana en curso. */
export function activeWindowBudget(g: Game, club: Club): WindowBudget | null {
  const w = currentWindow(g.week);
  const wb = club.windowBudget;
  return wb && w !== null && wb.season === g.season && wb.window === w ? wb : null;
}

export interface BudgetTierOption {
  tier: BudgetTier;
  amount: number;
  proposals: readonly [number, number];
  /** Tope de masa salarial semanal con este escalón. */
  wageCap: number;
  /** Bloque 5 · Fase 2: costo anual estimado del margen de sueldos que habilita (52 semanas). Ausente = sin calcular. */
  wageMarginAnnual?: number;
  available: boolean;
  /** Motivo del bloqueo, o null. */
  reason: string | null;
  standard: boolean;
}

/** En la Sem 1 el presupuesto del DT va después de vender los abonos, para que la caja ya los refleje. */
function pricingFirst(g: Game): boolean {
  return g.week === CALENDAR.windows[0][0] && !g.preseason.pricingDone;
}

/** Los 4 escalones con su monto exacto y si la caja (y la confianza del DT o el FFP) los permite. */
export function getWindowBudgetOptions(g: Game): BudgetTierOption[] {
  const club = getClub(g, g.userId);
  const cash = Math.max(0, club.balance);
  const ffp = ffpTransferRoom(g, club);
  const opts = WINDOW_BUDGET.tiers.map((b) => {
    const amount = windowBudgetAmount(club.tier, b);
    let reason: string | null = null;
    if (pricingFirst(g)) reason = 'Primero fijá los precios';
    else if (amount > cash) reason = 'No alcanza la caja';
    else if (amount > ffp) reason = 'Sanción FFP: gasto neto £0';
    else if (b === 'Alto' && club.manager.confidence < MANAGER.ganarYaMin) reason = 'Falta confianza del DT';
    const wageCap = Math.max(club.wageBudget, windowWageCap(club, b));
    // Fase 2: costo anual del margen de sueldos que habilita (lo que el tope sube sobre la masa actual, 52 semanas).
    const wageMarginAnnual = Math.max(0, wageCap - weeklyWages(club)) * CALENDAR.weeks;
    return { tier: b, amount, proposals: WINDOW_BUDGET.proposals[b], wageCap, wageMarginAnnual, available: reason === null, reason, standard: false };
  });
  const std = standardBudgetTierOf(opts);
  return opts.map((o) => ({ ...o, standard: o.tier === std }));
}

function standardBudgetTierOf(opts: { tier: BudgetTier; available: boolean }[]): BudgetTier {
  const max = WINDOW_BUDGET.tiers.indexOf(WINDOW_BUDGET.standard);
  for (let i = max; i >= 0; i--) if (opts[i]?.available) return WINDOW_BUDGET.tiers[i] as BudgetTier;
  return 'Austeridad';
}

/** Escalón estándar: el más alto que permite la caja, sin pasar de «Medio». */
export function standardBudgetTier(g: Game): BudgetTier {
  return standardBudgetTierOf(getWindowBudgetOptions(g));
}

/** El presidente todavía puede fijar el presupuesto: semana de apertura de ventana y aún sin escalón. */
export function windowBudgetPending(g: Game): boolean {
  if (g.closing || g.gameOver) return false;
  return windowOpening(g.week) !== null && activeWindowBudget(g, getClub(g, g.userId)) === null;
}

/** Fija el escalón de la ventana en curso y el DT arma sus pedidos en el momento. Devuelve la cantidad de pedidos. */
export function applyWindowBudget(g: Game, club: Club, b: BudgetTier, chosen: boolean): number {
  const w = currentWindow(g.week) ?? 0;
  const total = windowBudgetAmount(club.tier, b);
  club.windowBudget = { season: g.season, window: w, tier: b, total, chosen };
  club.transferBudget = total;
  // Si el presidente elige el escalón, el DT gana ese margen de masa salarial; el estándar automático respeta el tope vigente.
  if (chosen) club.wageBudget = Math.max(club.wageBudget, windowWageCap(club, b));
  // Elegido hoy: se ve hoy. Estándar automático: se genera al avanzar y se ve la semana siguiente.
  return generateProposals(g, club, { first: true, visible: chosen ? g.week : g.week + 1 });
}

/** Acción del presidente: elige el escalón al abrir la ventana (Sem 1 o 24). */
export function setWindowBudget(g: Game, b: BudgetTier): { ok: boolean; message: string } {
  const club = getClub(g, g.userId);
  if (!windowBudgetPending(g)) return { ok: false, message: 'El presupuesto se fija al abrir la ventana (semanas 1 y 24).' };
  if (pricingFirst(g)) return { ok: false, message: 'Primero fijá los precios y vendé los abonos: así la caja ya tiene lo cobrado.' };
  const opt = getWindowBudgetOptions(g).find((o) => o.tier === b);
  if (!opt || !opt.available) return { ok: false, message: `${b}: ${opt?.reason ?? 'no disponible'}.` };
  const n = applyWindowBudget(g, club, b, true);
  const money = TIERS[club.tier].paidTransfers ? ` con ${fmtExact(opt.amount)} de techo` : '';
  return { ok: true, message: n > 0 ? `Presupuesto ${b}${money}: el DT pidió ${n} ${n === 1 ? 'refuerzo' : 'refuerzos'}.` : `Presupuesto ${b}${money}: el DT no pide refuerzos esta ventana.` };
}

