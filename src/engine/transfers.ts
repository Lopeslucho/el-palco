import { chance, int, pick, range, shuffle } from './rng';
import { CALENDAR, ECONOMY, MANAGER, PLAYERS, TIERS, TRANSFERS, tierMid, type Tier } from './tiers.config';
import type { Bid, Club, Decision, DecisionOption, Directive, Game, Player, Pos, TransferProposal } from './types';
import { approvalBand, clubDebtCap, credit, debit } from './economy';
import { bestXI, makePlayer, neededPosition, weeklyWages } from './players';
import { playerValue, roundMoney, wRef } from './valuation';
import { addDecision, addNews, club as getClub, fmtMoney, fmtWeekly } from './util';
import { noteTransferRecord, resetCareer } from './timeline';
import { ffpTransferRoom } from './ffp';
import { idolExitPenalty, markLegendExit, noteProposalForPromise } from './soul';
import { soulRng } from './soulRng';

export { wRef, playerValue } from './valuation';

/* ------------------------------------------------------------------ */
/* Salarios y aceptación                                               */
/* ------------------------------------------------------------------ */
export function demandedWage(p: Player, club: Club): number {
  return wRef(p.ovr) * approvalBand(club.approval).wages * PLAYERS.personalityWage[p.personality];
}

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
  const xi = bestXI(club);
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

function ageWindow(d: Directive): [number, number] {
  if (d === 'Formar y Vender') return [17, 22];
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

function freeAgentProposal(g: Game, club: Club, pos: Pos, weakest: number): TransferProposal | null {
  const paid = TIERS[club.tier].paidTransfers;
  const [amin, amax] = paid ? [27, 33] : ageWindow(club.directive);
  const perPlayer = Math.min(wageRoom(club), club.wageBudget * TRANSFERS.maxWageShare);
  const xiAvg = bestXI(club).reduce((s2, x) => s2 + x.eff, 0) / 11;
  // El scouting (S) mejora el techo de lo que encuentra el DT.
  // La red de scouting conoce el nivel de la división: un recién ascendido apunta al nivel medio de su nueva liga.
  const reach = Math.max(xiAvg + TRANSFERS.freeAgentReach, tierMid(club.tier) + TRANSFERS.freeAgentTierReach);
  const cap = Math.min(tierMid(club.tier) + TRANSFERS.freeAgentCeiling, reach + club.manager.S / 25);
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
    const p = makePlayer(g, { pos, ovr: target, age, tier: club.tier });
    p.personality = probe.personality;
    const [ymin, ymax] = TIERS[club.tier].contractYears;
    return { kind: 'free', player: p, fromClub: null, fee: 0, wage, years: paid ? int(g.rng, 1, 2) : int(g.rng, ymin, ymax), signingBonus, round: 0 };
  }
  return null;
}

function marketProposals(g: Game, club: Club, pos: Pos, weakest: number, kind: 'transfer' | 'loan', taken: Set<number>): TransferProposal | null {
  // Si el puesto está por debajo de la banda de la división, el DT busca primero candidatos dentro de la banda.
  const band = TIERS[club.tier].ovrMin;
  if (kind === 'transfer' && weakest < band - 1) {
    const inBand = marketSearch(g, club, pos, weakest, kind, taken, band);
    if (inBand) return inBand;
  }
  return marketSearch(g, club, pos, weakest, kind, taken, weakest + 1);
}

function marketSearch(g: Game, club: Club, pos: Pos, weakest: number, kind: 'transfer' | 'loan', taken: Set<number>, minOvr: number): TransferProposal | null {
  const tiers: Tier[] =
    kind === 'loan'
      ? ([club.tier - 1, club.tier - 2].filter((t) => t >= 1) as Tier[])
      : ([club.tier + 1, club.tier, club.tier - 1].filter((t) => t >= 1 && t <= 6) as Tier[]);
  const pool = shuffle(g.rng, tiers.flatMap((t) => g.divisions[t]).filter((id) => id !== club.id && !getClub(g, id).isUser)).slice(
    0,
    8 + Math.round(club.manager.S / 12),
  );
  const [amin, amax] = kind === 'loan' ? [17, 25] : ageWindow(club.directive);
  const room = Math.min(wageRoom(club), club.wageBudget * TRANSFERS.maxWageShare);
  const scale = Math.max(club.transferBudget, 1);
  let best: { prop: TransferProposal; s: number } | null = null;
  for (const id of pool) {
    const seller = getClub(g, id);
    const xiIds = kind === 'loan' ? new Set(bestXI(seller).map((x) => x.player?.id)) : new Set<number | undefined>();
    for (const p of seller.squad) {
      if (p.pos !== pos || p.loanFrom || p.injury > 0 || taken.has(p.id)) continue;
      if (p.age < amin || p.age > amax || p.ovr < minOvr) continue;
      if (kind === 'loan' && xiIds.has(p.id)) continue;
      const gain = p.ovr - weakest;
      if (kind === 'loan') {
        const wage = Math.round(p.wage * PLAYERS.loanWageShare);
        if (wage > room) continue;
        const s = score(club.directive, p, gain, 0, scale);
        if (!best || s > best.s) best = { prop: { kind, player: p, fromClub: id, fee: 0, wage, years: 1, signingBonus: 0, round: 0 }, s };
        continue;
      }
      const fee = roundMoney(playerValue(p, seller.tier) * range(g.rng, TRANSFERS.askMin, TRANSFERS.askMax));
      const wage = Math.round(Math.max(demandedWage(p, club), p.wage));
      if (fee > club.transferBudget || !canSpend(club, fee) || wage > room) continue;
      const s = score(club.directive, p, gain, fee, scale);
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

export function buildProposal(g: Game, club: Club, taken: Set<number>, slot: WeakSlot = weakestStarter(club)): TransferProposal | null {
  const { pos, ovr } = slot;
  const paid = TIERS[club.tier].paidTransfers;
  let prop: TransferProposal | null = null;
  if (paid) {
    // El DT compara mercado y agentes libres y pide la mejora más grande para el puesto (a igual OVR, la más barata).
    const market = marketProposals(g, club, pos, ovr, 'transfer', taken);
    const free = club.directive !== 'Formar y Vender' ? freeAgentProposal(g, club, pos, ovr) : null;
    const cost = (x: TransferProposal): number => x.fee + x.signingBonus;
    prop = !market ? free : !free ? market : free.player.ovr > market.player.ovr || (free.player.ovr === market.player.ovr && cost(free) < cost(market)) ? free : market;
  } else {
    prop = loansInCount(g, club) < PLAYERS.maxLoansIn && chance(g.rng, TRANSFERS.loanProposalChance) ? marketProposals(g, club, pos, ovr, 'loan', taken) : null;
    if (!prop) prop = freeAgentProposal(g, club, pos, ovr);
  }
  if (prop) taken.add(prop.player.id);
  return prop;
}

export function proposalOptions(g: Game, club: Club, prop: TransferProposal): DecisionOption[] {
  const cost = prop.fee + prop.signingBonus;
  const opts: DecisionOption[] = [
    {
      id: 'approve',
      label: 'Aprobar',
      consequence: `Caja ${fmtMoney(club.balance)} → ${fmtMoney(club.balance - cost)}. Masa salarial +${fmtWeekly(prop.wage)}.`,
    },
  ];
  if (prop.round < TRANSFERS.maxCounterRounds)
    opts.push({
      id: 'counter',
      label: 'Contraofertar',
      consequence:
        prop.kind === 'transfer'
          ? `Ofrecer ${fmtMoney(prop.fee * TRANSFERS.counterFee)} y ${fmtWeekly(prop.wage * TRANSFERS.counterWage)}. Pueden rechazarlo (ronda ${prop.round + 1} de ${TRANSFERS.maxCounterRounds}).`
          : `Ofrecer ${fmtWeekly(prop.wage * TRANSFERS.counterWage)}. Puede rechazarlo (ronda ${prop.round + 1} de ${TRANSFERS.maxCounterRounds}).`,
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
        : `desde ${from} por ${fmtMoney(prop.fee)}`;
  const bonus = prop.signingBonus > 0 ? ` Prima de firma ${fmtMoney(prop.signingBonus)}.` : '';
  return `${club.manager.name} pide a ${p.name} (${p.pos}, ${p.age} años, OVR ${p.ovr}, POT ${p.pot}) ${what}. Sueldo ${fmtWeekly(prop.wage)} por ${prop.years} ${prop.years === 1 ? 'año' : 'años'}.${bonus}`;
}

export function windowEnd(week: number): number {
  for (const [a, b] of CALENDAR.windows) if (week >= a && week <= b) return b;
  return week;
}

export function inWindow(week: number): boolean {
  return CALENDAR.windows.some(([a, b]) => week >= a && week <= b);
}

/** Genera 1–3 pedidos del DT para el club del usuario. */
export function generateProposals(g: Game, club: Club): number {
  const [a, b] = TRANSFERS.proposalsPerWindow;
  // Más pedidos cuantos más titulares estén por debajo del piso de la división.
  const floor = TIERS[club.tier].ovrMin + 1;
  const weak = bestXI(club).filter((x) => x.eff < floor).length;
  // El DT respeta el tope de plantel: cada pedido pendiente ocupa un lugar.
  const pending = g.decisions.filter((d) => d.kind === 'proposal').length;
  const slots = PLAYERS.maxSquad - club.squad.length - pending;
  if (slots <= 0) {
    addNews(g, `El DT no pide refuerzos: el plantel está completo (${PLAYERS.maxSquad}). Liberá lugares para recibir pedidos.`);
    return 0;
  }
  const n = Math.min(slots, weak >= 3 ? b : Math.min(b, Math.max(a, int(g.rng, a, b - 1))));
  const taken = new Set<number>();
  // Cada pedido reserva su parte del presupuesto: la suma de la ventana no puede excederlo.
  const budgets = { transfer: club.transferBudget, wage: club.wageBudget };
  club.transferBudget = Math.min(budgets.transfer, ffpTransferRoom(g, club));
  // Un pedido por puesto flojo del XI, del peor al mejor (si para uno no hay candidato, pasa al siguiente).
  const targets = weakSlots(club).slice(0, n + 2);
  let made = 0;
  for (const slot of targets) {
    if (made >= n) break;
    const prop = buildProposal(g, club, taken, slot);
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
      expires: windowEnd(g.week),
    });
    made++;
  }
  club.transferBudget = budgets.transfer;
  club.wageBudget = budgets.wage;
  return made;
}

/** Ejecuta el fichaje (traspaso, libre o cesión). */
export function executeSigning(g: Game, buyer: Club, prop: TransferProposal): boolean {
  const cost = prop.fee + prop.signingBonus;
  if (!canSpend(buyer, cost) || buyer.squad.length >= PLAYERS.maxSquad) return false;
  // Sanción FFP grave: el gasto neto en traspasos y primas de la temporada no puede pasar de £0.
  if (cost > ffpTransferRoom(g, buyer)) return false;
  if (prop.kind === 'loan' && buyer.squad.filter((p) => p.loanFrom).length >= PLAYERS.maxLoansIn) return false;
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
    player.loanShare = PLAYERS.loanWageShare;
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
    player.adaptDelta = Math.round(range(g.rng, -A.range, A.range) * (1 - buyer.manager.S / 150));
    player.adaptLeft = A.matches;
  }
  buyer.squad.push(player);
  return true;
}

export function resolveProposal(g: Game, d: Extract<Decision, { kind: 'proposal' }>, option: string): string {
  const club = getClub(g, g.userId);
  const prop = d.proposal;
  const m = club.manager;
  if (option === 'veto') {
    m.confidence = Math.max(0, m.confidence + MANAGER.vetoConfidence);
    const doubled = noteProposalForPromise(g, false) !== 0;
    return `Vetaste el pedido de ${prop.player.name}.${doubled ? ' Rompe la promesa del blindaje: el DT lo siente el doble.' : ''}`;
  }
  if (option === 'expire') return `Venció el pedido de ${prop.player.name}.`;
  if (option === 'counter') {
    const newFee = roundMoney(prop.fee * TRANSFERS.counterFee);
    const newWage = Math.round(prop.wage * TRANSFERS.counterWage);
    const sellerOk = prop.kind === 'transfer' ? chance(g.rng, TRANSFERS.counterSellerAccept) : true;
    const playerOk = acceptsWage(g, prop.player, newWage, prop.wage);
    if (sellerOk && playerOk) {
      const ok = executeSigning(g, club, { ...prop, fee: newFee, wage: newWage });
      if (ok) {
        m.confidence = Math.min(100, m.confidence + MANAGER.approveConfidence);
        noteProposalForPromise(g, true);
        return `Contraoferta aceptada: ${prop.player.name} firma por ${fmtWeekly(newWage)}.`;
      }
      return `No alcanza la caja para cerrar a ${prop.player.name}.`;
    }
    prop.round++;
    if (prop.round >= TRANSFERS.maxCounterRounds) return `Se rompió la negociación por ${prop.player.name}.`;
    g.decisions.push({ ...d, proposal: prop, options: proposalOptions(g, club, prop), body: `${d.body} Rechazaron tu contraoferta.` });
    return `Rechazaron la contraoferta por ${prop.player.name}.`;
  }
  const ok = executeSigning(g, club, prop);
  if (!ok) {
    if (club.squad.length >= PLAYERS.maxSquad) return `No hay lugar para ${prop.player.name}: el plantel está completo (${PLAYERS.maxSquad}).`;
    if (prop.kind === 'loan' && club.squad.filter((p) => p.loanFrom).length >= PLAYERS.maxLoansIn)
      return `No entra otra cesión: ya hay ${PLAYERS.maxLoansIn} cedidos en el plantel.`;
    if (prop.fee + prop.signingBonus > ffpTransferRoom(g, club))
      return `Sanción FFP: el gasto neto en traspasos de esta temporada no puede superar £0. Vendé antes de cerrar a ${prop.player.name}.`;
    return `No alcanza la caja para cerrar a ${prop.player.name}.`;
  }
  m.confidence = Math.min(100, m.confidence + MANAGER.approveConfidence);
  noteProposalForPromise(g, true);
  return `${prop.player.name} es nuevo jugador de ${club.name}.`;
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
  player.morale = 65;
  player.underpaid = false;
  player.noRenew = false;
  noteTransferRecord(seller, 'recordSale', player, amount, season);
  resetCareer(player);
  buyer.squad.push(player);
}

export function generateBid(g: Game, club: Club): Decision | null {
  if (!TIERS[club.tier].paidTransfers) return null;
  // Los jugadores que superan el nivel de la división (típico tras descender) atraen más ofertas.
  const above = club.squad.filter((p) => !p.loanFrom && p.ovr > TIERS[club.tier].ovrMax);
  const odds = Math.min(TRANSFERS.bidChanceMax, TRANSFERS.bidChance * (1 + above.length * TRANSFERS.bidChanceAbove));
  if (!chance(g.rng, odds)) return null;
  const cands = club.squad.filter((p) => !p.loanFrom && p.ovr >= tierMid(club.tier) - 3);
  if (cands.length === 0) return null;
  const sorted = cands.sort((a, b) => valueOf(b, club) - valueOf(a, club)).slice(0, 6);
  // Un premiado de la temporada (Goleador o Mejor Jugador) despierta el interés de los clubes de arriba.
  const awarded = club.isUser ? sorted.find((p) => (p.valueBoost ?? 1) > 1 && chance(soulRng(g, `award-bid-${p.id}`), 0.5)) : undefined;
  const player = sorted.find((p) => p.wantsOut) ?? sorted.find((p) => p.transferListed) ?? awarded ?? (above.length > 0 && chance(g.rng, 0.5) ? pick(g.rng, above) : pick(g.rng, sorted));
  const buyerTiers = (player === awarded && club.tier > 1 ? [club.tier - 1] : [club.tier, club.tier - 1].filter((t) => t >= 1)) as Tier[];
  const buyers = buyerTiers
    .flatMap((t) => g.divisions[t])
    .map((id) => getClub(g, id))
    .filter((c) => !c.isUser && c.balance > 0);
  if (buyers.length === 0) return null;
  const buyer = pick(g.rng, buyers);
  const amount = roundMoney(
    valueOf(player, club) * range(g.rng, TRANSFERS.bidMin, TRANSFERS.bidMax) * approvalBand(club.approval).offers,
  );
  if (buyer.balance < amount * TRANSFERS.bidBuyerCash) return null;
  if (player.clause !== null && amount >= player.clause) {
    if (club.isUser) markLegendExit(g, player, 'venta');
    sellPlayer(club, player, buyer, player.clause, g.season);
    addNews(g, `${buyer.name} pagó la cláusula de ${player.name}: ${fmtMoney(player.clause)}.`);
    return null;
  }
  const bid: Bid = { clubId: buyer.id, playerId: player.id, amount };
  return addDecision(g, {
    kind: 'bid',
    bid,
    title: `Oferta por ${player.name}`,
    body: `${buyer.name} ofrece ${fmtMoney(amount)} por ${player.name} (${player.pos}, OVR ${player.ovr}, valor ${fmtMoney(valueOf(player, club))}).`,
    options: [
      { id: 'accept', label: 'Aceptar', consequence: `Caja +${fmtMoney(amount)}. Masa salarial −${fmtWeekly(player.wage)}.` },
      {
        id: 'reject',
        label: 'Rechazar',
        consequence: player.wantsOut || player.personality === 'Ambicioso' ? 'El jugador se enoja: moral −10.' : 'Sigue en el club.',
      },
    ],
    defaultOption: 'reject',
    expires: windowEnd(g.week),
  });
}

/** Pone (o saca) en venta a un jugador del plantel del usuario. */
export function setTransferListed(g: Game, playerId: number, listed: boolean): { ok: boolean; message: string } {
  const club = getClub(g, g.userId);
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'El jugador no está en el plantel.' };
  if (p.loanFrom) return { ok: false, message: 'Es un cedido: no se puede vender.' };
  const wasListed = p.transferListed === true;
  p.transferListed = listed;
  if (listed && !wasListed) idolExitPenalty(g, p, 'activo');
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
  const pending = new Set(g.decisions.filter((d) => d.kind === 'bid').map((d) => (d as Extract<Decision, { kind: 'bid' }>).bid.playerId));
  let made = 0;
  for (const p of club.squad) {
    if (!p.transferListed || p.loanFrom || pending.has(p.id) || !isOversized(club, p)) continue;
    const { buyerTier } = liquidationRange(club, p);
    const pool = g.divisions[buyerTier].map((id) => getClub(g, id)).filter((c) => !c.isUser);
    if (pool.length === 0) continue;
    // Garantizada: compra el club de arriba con más caja.
    const buyer = [...pool].sort((a, b) => b.balance - a.balance)[0] as Club;
    const amount = roundMoney(playerValue(p, buyerTier) * range(g.rng, TRANSFERS.liquidationMin, TRANSFERS.liquidationMax) * approvalBand(club.approval).offers);
    addDecision(g, {
      kind: 'bid',
      bid: { clubId: buyer.id, playerId: p.id, amount },
      title: `Liquidación: oferta por ${p.name}`,
      body: `${buyer.name} (${TIERS[buyerTier].name}) ofrece ${fmtMoney(amount)} por ${p.name} (${p.pos}, OVR ${p.ovr}), que supera el nivel de la ${TIERS[club.tier].name}.`,
      options: [
        { id: 'accept', label: 'Aceptar', consequence: `Caja +${fmtMoney(amount)}. Masa salarial −${fmtWeekly(p.wage)}.` },
        { id: 'reject', label: 'Rechazar', consequence: 'Sigue en el club. Si sigue en venta, la semana próxima llega otra oferta.' },
      ],
      defaultOption: 'reject',
      // Se genera al avanzar la semana: queda visible toda la semana siguiente.
      expires: g.week + 1,
    });
    made++;
  }
  return made;
}

export function resolveBid(g: Game, d: Extract<Decision, { kind: 'bid' }>, option: string): string {
  const club = getClub(g, g.userId);
  const player = club.squad.find((p) => p.id === d.bid.playerId);
  if (!player) return 'El jugador ya no está en el club.';
  if (option === 'accept') {
    if (player.transferListed) markLegendExit(g, player, 'venta');
    else idolExitPenalty(g, player, 'venta');
    sellPlayer(club, player, getClub(g, d.bid.clubId), d.bid.amount, g.season);
    player.transferListed = false;
    return `Vendiste a ${player.name} por ${fmtMoney(d.bid.amount)}.`;
  }
  if (player.wantsOut || player.personality === 'Ambicioso') player.morale = Math.max(0, player.morale + PLAYERS.morale.wantsOut);
  return `Rechazaste la oferta por ${player.name}.`;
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
  const demanded = demandedWage(player, club) * (terms.bonuses ? 1 : 1.085) * (terms.relegationCut ? 1 + PLAYERS.relegationCutRaise : 1);
  if (!acceptsWage(g, player, terms.wage, demanded)) return false;
  player.underpaid = false;
  player.noRenew = false;
  player.wage = Math.round(terms.wage);
  // El contrato nuevo empieza la próxima temporada: se suma al año en curso.
  player.years = Math.max(0, player.years) + terms.years;
  player.bonuses = terms.bonuses;
  player.clause = terms.clause;
  player.relegationCut = terms.relegationCut;
  return true;
}

export function renewalTerms(g: Game, club: Club, player: Player, option: string): ContractTerms | null {
  const ask = demandedWage(player, club);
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
    const ask = Math.round(demandedWage(p, club));
    const options: DecisionOption[] = p.noRenew && !p.underpaid
      ? [{ id: 'release', label: 'Dejar ir', consequence: 'No quiere renovar: se va libre al final de la temporada.' }]
      : [
          { id: 'renew', label: 'Renovar', consequence: `Pide ${fmtWeekly(ask)} con bonos por triunfo.` },
          { id: 'renewNoBonus', label: 'Renovar sin bonos', consequence: `Sueldo fijo ${fmtWeekly(ask * (1 + (PLAYERS.noBonusesRaise[0] + PLAYERS.noBonusesRaise[1]) / 2))}, sin bonos.` },
          ...(TIERS[club.tier].paidTransfers
            ? [{ id: 'renewCut', label: 'Con rebaja por descenso', consequence: `${fmtWeekly(ask * (1 + PLAYERS.relegationCutRaise))}; cobra ${Math.round(PLAYERS.relegationCut * 100)} % menos si descendemos.` }]
            : []),
          {
            id: 'lowball',
            label: 'Ofrecer 65 %',
            consequence: `${fmtWeekly(wRef(p.ovr) * PLAYERS.lowballShare)}. Si acepta y es titular, su moral queda topeada en 45 y no vuelve a renovar.`,
          },
          { id: 'release', label: 'Dejar ir', consequence: 'Se va libre al final de la temporada.' },
        ];
    addDecision(g, {
      kind: 'renewal',
      playerId: p.id,
      ask,
      years: 1,
      title: `Renovación: ${p.name}`,
      body: `${p.name} (${p.pos}, ${p.age} años, OVR ${p.ovr}) termina contrato. Cobra ${fmtWeekly(p.wage)}.`,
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
  const terms = renewalTerms(g, club, p, option);
  if (!terms) {
    idolExitPenalty(g, p, 'libre');
    p.noRenew = true;
    return `${p.name} se irá libre al final de la temporada.`;
  }
  if (offerRenewal(g, club, p, terms)) return `${p.name} renovó por ${terms.years} años a ${fmtWeekly(terms.wage)}.`;
  p.noRenew = true;
  return `${p.name} rechazó la oferta y se irá libre.`;
}
