/**
 * Bloque 5 · Fase 1: aviso previo de quiebra y medidas de rescate del club del usuario.
 *
 * - `computeSolvencyForecast`: proyección semana a semana (pura) hasta el cierre más el receso.
 * - `computeRescueOptions`: qué medidas se ofrecen hoy y con qué cláusulas (pura).
 * - `applyRescueMeasure`: aplica una medida (una por temporada).
 *
 * Todo el azar sale de `soulRng` (sub-semillas); nunca se consume `g.rng`. Las constantes viven en `tiers.config.ts`.
 */
import { chance, pick } from './rng';
import { CALENDAR, ECONOMY, MATCH, PLAYERS, RESCUE, SOLVENCY, SOUL, TIERS, type Tier } from './tiers.config';
import type { Club, Game, Player, RescueKind, RescueMood, RescueOption, RescueState, SolvencyForecast } from './types';
import {
  clubDebtCap,
  credit,
  infraWeekly,
  leagueAttendance,
  matchIncome,
  merchAnnual,
  seasonTicketHolders,
  ticketPrice,
  tvFixedPerMatchday,
  tvMerit,
  wageCutWeekly,
  weeklyCommercial,
} from './economy';
import { usualXI, weeklyWages } from './players';
import { dilemmaMood } from './dilemmas';
import { inWindow, sellPlayer, valueOf } from './transfers';
import { idolExitPenalty, markLegendExit } from './soul';
import { usualStarters } from './loans';
import { soulRng } from './soulRng';
import { applyManagerConfidence, addNews, clamp, club as getClub, fmtDecimal, fmtExact, standings, userClub } from './util';
import { roundMoney } from './valuation';

type ActionResult = { ok: boolean; message: string };

/* ------------------------------------------------------------------ */
/* Aviso previo de quiebra                                             */
/* ------------------------------------------------------------------ */
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function weeksPhrase(n: number): string {
  return plural(n, 'semana', 'semanas');
}

/** Puesto del club del usuario y partidos jugados (antes de la primera fecha todavía no hay tabla). */
function tablePosition(g: Game, u: Club): { position: number; played: number; size: number } {
  const table = standings(g, u.tier);
  const i = table.findIndex((r) => r.id === u.id);
  return { position: i + 1, played: table[i]?.p ?? 0, size: table.length };
}

/**
 * Proyecta la caja semana a semana desde la semana actual (todavía sin jugar) hasta el cierre de la temporada y
 * las 8 semanas de receso. Ingresos: TV fija por fecha, sponsor, naming y camisetas prorrateados, taquilla y consumo
 * esperados de los partidos de local que quedan, abonos de la Sem 1 si aún no se vendieron y TV por mérito con el puesto
 * actual. Egresos: sueldos (con la rebaja en curso), infraestructura, cuotas de préstamos e interés sobre el saldo negativo.
 * Pura: no muta `g` ni usa `g.rng`.
 */
export function computeSolvencyForecast(g: Game): SolvencyForecast {
  const u = userClub(g);
  const capBalance = -clubDebtCap(u);
  const adminWeeksLeft = u.adminWeeksLeft;
  let bal = u.balance;
  let minBalance = bal;
  let weeksToCap: number | null = bal < capBalance ? 0 : null;
  let crossesInRecess = false;

  if (!g.closing) {
    const unsold = !g.preseason.pricingDone;
    const probe: Club = unsold ? { ...u, seasonTickets: seasonTicketHolders(u) } : u;
    const inc = matchIncome(probe, leagueAttendance(probe));
    const perHome = inc.gate + inc.hospitality;
    const commercial = weeklyCommercial(u);
    const wages = weeklyWages(u);
    const infra = infraWeekly(u);
    const tvFixed = tvFixedPerMatchday(u.tier);
    const loans = u.loans.map((l) => ({ weekly: l.weekly, left: l.weeksLeft }));
    let cutLeft = u.wageCut?.weeksLeft ?? 0;
    const cutWeekly = wageCutWeekly(u);
    const fixtures = g.fixtures[u.tier];
    let simulated = 0;

    const step = (tv: number, gate: number): void => {
      let loanPay = 0;
      for (const l of loans) {
        if (l.left > 0) {
          loanPay += l.weekly;
          l.left--;
        }
      }
      const save = cutLeft > 0 ? cutWeekly : 0;
      if (cutLeft > 0) cutLeft--;
      bal += tv + gate + commercial - (wages - save) - infra - loanPay;
      if (bal < 0) bal -= -bal * ECONOMY.weeklyInterest;
      simulated++;
      minBalance = Math.min(minBalance, bal);
    };
    const check = (inRecess: boolean): void => {
      if (weeksToCap === null && bal < capBalance) {
        weeksToCap = simulated;
        crossesInRecess = inRecess;
      }
    };

    for (let w = g.week; w <= CALENDAR.playoffFinal; w++) {
      if (w === 1 && unsold) bal += probe.seasonTickets * ticketPrice(probe) * (1 - probe.pricing.d) * CALENDAR.homeGames;
      const league = w >= CALENDAR.leagueStart && w <= CALENDAR.leagueEnd;
      const md = w - CALENDAR.leagueStart;
      const home = league && (fixtures[md] ?? []).some(([h]) => h === u.id);
      step(league ? tvFixed : 0, home ? perHome : 0);
      check(false);
    }
    // TV por mérito al cierre, con el puesto de hoy (sin partidos jugados: la media de la división).
    const { position, played, size } = tablePosition(g, u);
    bal += tvMerit(u.tier, played > 0 ? position : (size + 1) / 2, size);
    minBalance = Math.min(minBalance, bal);
    // Receso: costos recurrentes sin taquilla ni TV fija.
    for (let k = 0; k < CALENDAR.recessWeeks; k++) {
      step(0, 0);
      check(true);
    }
  }

  const level =
    adminWeeksLeft !== null || (weeksToCap !== null && weeksToCap <= SOLVENCY.redWeeks)
      ? 'rojo'
      : weeksToCap !== null && weeksToCap <= SOLVENCY.yellowWeeks
        ? 'amarillo'
        : 'ok';

  let summary: string;
  if (adminWeeksLeft !== null) summary = `En alerta: quedan ${weeksPhrase(adminWeeksLeft)} para salir de la zona de administración.`;
  else if (weeksToCap === 0) summary = 'Ya estás por debajo del tope de deuda.';
  else if (weeksToCap !== null)
    summary = `Al ritmo actual cruzás el tope de deuda en ${weeksPhrase(weeksToCap)}${crossesInRecess ? ', en pleno receso' : ''}.`;
  else summary = 'La caja se sostiene sobre el tope de deuda hasta el final de la temporada y el receso.';

  return { level, weeksToCap, minBalance, capBalance, crossesInRecess, adminWeeksLeft, summary };
}

/* ------------------------------------------------------------------ */
/* Ánimo del club                                                      */
/* ------------------------------------------------------------------ */
/** Buena racha / normal / mala racha: sale del ánimo de los dilemas; el último de la tabla siempre es 'mala'. */
export function rescueMood(g: Game): RescueMood {
  const u = userClub(g);
  const { position, played, size } = tablePosition(g, u);
  if (played > 0 && position === size) return 'mala';
  const m = dilemmaMood(g);
  return m === 'exito' ? 'buena' : m === 'crisis' ? 'mala' : 'normal';
}

/* ------------------------------------------------------------------ */
/* Cálculo de cada medida                                              */
/* ------------------------------------------------------------------ */
const revenue = (u: Club): number => TIERS[u.tier].annualRevenue;
const numEs = (x: number): string => String(x).replace('.', ',');
const signed = (x: number): string => fmtDecimal(x, 0);
/** Efecto en el rendimiento del partido de un cambio de moral del XI: ΔR ≈ Δmoral / 12 (MATCH.moral.div). */
const ratingText = (moraleDelta: number): string => `≈ ${fmtDecimal(moraleDelta / MATCH.moral.div, 1)} de rendimiento`;

interface Reject {
  reason: string;
}

function loanPlan(u: Club, mood: RescueMood): { principal: number; weekly: number; total: number; rate: number } | Reject {
  if (!TIERS[u.tier].bankLoans) return { reason: `Desde la ${TIERS[4 as Tier].name}` };
  const outstanding = u.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
  const room = revenue(u) * ECONOMY.loanMaxRatio - outstanding;
  const principal = Math.round(Math.min(revenue(u) * RESCUE.prestamo.principal[mood], room));
  if (principal <= 0) return { reason: 'El banco no presta más' };
  const rate = RESCUE.prestamo.rate[mood];
  const total = principal * (1 + rate);
  return { principal, weekly: total / RESCUE.prestamo.weeks, total, rate };
}

function fundPlan(u: Club, mood: RescueMood): { cash: number; pressure: number; morale: number } | Reject {
  if (u.approval < RESCUE.colecta.minApproval[mood]) return { reason: 'La hinchada no está para colectas' };
  return { cash: Math.round(revenue(u) * RESCUE.colecta.cash[mood]), pressure: RESCUE.colecta.pressure[mood], morale: RESCUE.colecta.morale[mood] };
}

function cutPlan(u: Club, mood: RescueMood) {
  const pct = RESCUE.rebaja.pct[mood];
  const accepting: readonly string[] = RESCUE.rebaja.accepts[mood];
  const squad = u.squad.filter((p) => !p.loanFrom);
  const acceptors = squad.filter((p) => accepting.includes(p.personality));
  const refusers = squad.filter((p) => !accepting.includes(p.personality));
  const savings = Math.round(acceptors.reduce((s, p) => s + p.wage * pct, 0) * RESCUE.rebaja.weeks);
  const xi = usualXI(u).flatMap((s) => (s.player ? [s.player] : []));
  const xiShare = xi.length ? xi.filter((p) => accepting.includes(p.personality) && !p.loanFrom).length / xi.length : 0;
  return { pct, acceptors, refusers, squadSize: squad.length, savings, moraleHit: RESCUE.rebaja.morale[mood], xiShare };
}

/** Comprador IA elegido con una sub-semilla fija: la misma respuesta en la vista previa y al vender. */
function ventaBuyer(g: Game, u: Club, p: Player, amount: number): Club | null {
  const buyers: Club[] = [];
  for (let t = u.tier; t >= 1; t--) {
    for (const id of g.divisions[t as Tier]) {
      const c = getClub(g, id);
      if (!c.isUser && c.balance - amount >= 0) buyers.push(c);
    }
  }
  if (buyers.length === 0) return null;
  return pick(soulRng(g, `rescate-venta-${p.id}`), buyers);
}

function ventaCandidates(g: Game, u: Club, mood: RescueMood): { player: Player; amount: number }[] {
  const own = u.squad.filter((p) => !p.loanFrom);
  if (u.squad.length - 1 < PLAYERS.minSquad) return [];
  const keepers = own.filter((p) => p.pos === 'POR').length;
  return own
    .filter((p) => p.pos !== 'POR' || keepers > 1)
    .sort((a, b) => valueOf(b, u) - valueOf(a, u) || a.id - b.id)
    .flatMap((p) => {
      const amount = roundMoney(valueOf(p, u) * RESCUE.venta.valueShare[mood]);
      return ventaBuyer(g, u, p, amount) ? [{ player: p, amount }] : [];
    })
    .slice(0, RESCUE.venta.maxPlayers);
}

function sponsorPlan(g: Game, u: Club, mood: RescueMood): { cash: number; merchLoss: number } | Reject {
  if (mood === 'mala') return { reason: 'Ningún sponsor se suma en mala racha' };
  if (mood === 'normal') {
    const { position, played, size } = tablePosition(g, u);
    const pos = played > 0 ? position : u.expectedRank;
    if (pos > size / 2) return { reason: 'Solo en la mitad de arriba de la tabla' };
  }
  const weeksLeft = CALENDAR.weeks - g.week + 1;
  return {
    cash: Math.round(revenue(u) * RESCUE.sponsor.cash[mood]),
    merchLoss: Math.round(((merchAnnual(u) * RESCUE.sponsor.merchCut) / CALENDAR.weeks) * weeksLeft),
  };
}

const isReject = (x: object): x is Reject => 'reason' in x;

/* ------------------------------------------------------------------ */
/* Opciones                                                            */
/* ------------------------------------------------------------------ */
export const RESCUE_TITLES: Record<RescueKind, string> = {
  prestamo: 'Préstamo de emergencia',
  colecta: 'Colecta de la afición',
  rebaja: 'Rebaja de sueldos',
  venta: 'Venta de urgencia',
  sponsor: 'Sponsor auxiliar',
};
const KINDS: readonly RescueKind[] = ['prestamo', 'colecta', 'rebaja', 'venta', 'sponsor'];

/** Medidas de rescate según la situación del club. Pura: no muta `g` ni consume `g.rng`. */
export function computeRescueOptions(g: Game): RescueState {
  const u = userClub(g);
  const mood = rescueMood(g);
  const f = computeSolvencyForecast(g);
  const open = f.level !== 'ok';
  const used = new Set(u.rescueUsed ?? []);
  const blockedAll = !open ? 'Solo con riesgo de quiebra' : g.closing ? 'Terminá el cierre de temporada' : null;

  const options = KINDS.map((kind): RescueOption => {
    const base: RescueOption = { kind, title: RESCUE_TITLES[kind], available: false, cash: 0, clauses: [] };
    const off = (reason: string): RescueOption => ({ ...base, reason });
    const gate = blockedAll ?? (used.has(kind) ? 'Ya usada esta temporada' : null);
    switch (kind) {
      case 'prestamo': {
        const plan = loanPlan(u, mood);
        if (gate) return off(gate);
        if (isReject(plan)) return off(plan.reason);
        const { principal, weekly, total, rate } = plan;
        return {
          ...base,
          available: true,
          cash: principal,
          clauses: [
            `Devolvés ${fmtExact(total)} en ${RESCUE.prestamo.weeks} cuotas de ${fmtExact(weekly)} (${Math.round(rate * 100)} % anual).`,
            `Los intereses cuestan ${fmtExact(total - principal)} más de lo que recibís.`,
          ],
        };
      }
      case 'colecta': {
        const plan = fundPlan(u, mood);
        if (gate) return off(gate);
        if (isReject(plan)) return off(plan.reason);
        return {
          ...base,
          available: true,
          cash: plan.cash,
          clauses: [
            `Presión de la hinchada: las caídas de aprobación por derrota ×${numEs(plan.pressure)} hasta el cierre.`,
            `Plantel presionado: moral ${signed(plan.morale)} a todos (${ratingText(plan.morale)}).`,
          ],
        };
      }
      case 'rebaja': {
        if (gate) return off(gate);
        const plan = cutPlan(u, mood);
        if (plan.acceptors.length === 0) return off('Nadie acepta la rebaja');
        const clauses = [
          `Recorte del ${Math.round(plan.pct * 100)} % por ${RESCUE.rebaja.weeks} semanas; después el sueldo vuelve solo.`,
          `Aceptan ${plan.acceptors.length} de ${plan.squadSize}: ahorro de ${fmtExact(plan.savings)}.`,
          `Moral ${signed(plan.moraleHit)} a los que aceptan (${ratingText(plan.moraleHit * plan.xiShare)} del XI).`,
        ];
        const ambitious = plan.refusers.filter((p) => p.personality === 'Ambicioso').length;
        if (mood === 'mala' && ambitious > 0)
          clauses.push(`${plural(ambitious, 'ambicioso se niega', 'ambiciosos se niegan')}: ${Math.round(RESCUE.rebaja.wantsOutChance * 100)} % de pedir irse cada uno.`);
        return { ...base, available: true, cash: plan.savings, clauses };
      }
      case 'venta': {
        if (gate) return off(gate);
        if (!TIERS[u.tier].paidTransfers) return off(`Desde la ${TIERS[4 as Tier].name}`);
        if (!inWindow(g.week)) return off('Mercado cerrado');
        const cands = ventaCandidates(g, u, mood);
        if (cands.length === 0) return off('Sin jugadores que se puedan vender');
        const best = cands[0] as { player: Player; amount: number };
        const [lo, hi] = SOUL.idols.exitApproval;
        return {
          ...base,
          available: true,
          cash: best.amount,
          players: cands.map((c) => ({ id: c.player.id, name: c.player.name, amount: c.amount })),
          clauses: [
            `Se cobra el ${Math.round(RESCUE.venta.valueShare[mood] * 100)} % del valor: ${fmtExact(valueOf(best.player, u) - best.amount)} menos en el mejor.`,
            `Si era titular habitual, la confianza del DT baja ${RESCUE.venta.starterConfidenceHit}.`,
            `Si es ídolo, la hinchada se enoja (aprobación −${lo} a −${hi}).`,
          ],
        };
      }
      case 'sponsor': {
        const plan = sponsorPlan(g, u, mood);
        if (gate) return off(gate);
        if (isReject(plan)) return off(plan.reason);
        return {
          ...base,
          available: true,
          cash: plan.cash,
          clauses: [
            `Marca mal vista: aprobación −${RESCUE.sponsor.approvalHit} ahora.`,
            `Camisetas −${Math.round(RESCUE.sponsor.merchCut * 100)} % hasta el cierre (≈ ${fmtExact(plan.merchLoss)} menos de caja).`,
          ],
        };
      }
    }
  });
  return { mood, open, options };
}

/* ------------------------------------------------------------------ */
/* Aplicar                                                             */
/* ------------------------------------------------------------------ */
/** Aplica una medida de rescate del club del usuario. Una vez por temporada y solo con aviso amarillo o rojo. */
export function applyRescueMeasure(g: Game, kind: RescueKind, playerId?: number): ActionResult {
  if (g.gameOver) return { ok: false, message: 'La partida terminó.' };
  const u = userClub(g);
  const state = computeRescueOptions(g);
  const opt = state.options.find((o) => o.kind === kind);
  if (!opt) return { ok: false, message: 'Medida no disponible.' };
  if (!opt.available) return { ok: false, message: `${opt.title}: ${opt.reason ?? 'no disponible'}.` };
  const mood = state.mood;
  const done = (message: string): ActionResult => {
    u.rescueUsed = [...(u.rescueUsed ?? []), kind];
    addNews(g, message);
    return { ok: true, message };
  };

  switch (kind) {
    case 'prestamo': {
      const plan = loanPlan(u, mood);
      if (isReject(plan)) return { ok: false, message: plan.reason };
      u.loans.push({ principal: plan.principal, weekly: plan.weekly, weeksLeft: RESCUE.prestamo.weeks, weeks: RESCUE.prestamo.weeks });
      // Igual que el préstamo bancario: el capital recibido es financiación (caja), no ingreso ni FFP.
      credit(u, 'loanIn', plan.principal);
      return done(`Préstamo de emergencia: entran ${fmtExact(plan.principal)} y devolvés ${fmtExact(plan.total)} en ${RESCUE.prestamo.weeks} cuotas.`);
    }
    case 'colecta': {
      const plan = fundPlan(u, mood);
      if (isReject(plan)) return { ok: false, message: plan.reason };
      credit(u, 'fanFund', plan.cash);
      u.fanPressure = plan.pressure;
      for (const p of u.squad) p.morale = clamp(p.morale + plan.morale, 0, 100);
      return done(`Colecta de la afición: ${fmtExact(plan.cash)} en caja. La hinchada exige más y el plantel siente la presión.`);
    }
    case 'rebaja': {
      const plan = cutPlan(u, mood);
      u.wageCut = { pct: plan.pct, weeksLeft: RESCUE.rebaja.weeks, ids: plan.acceptors.map((p) => p.id) };
      for (const p of plan.acceptors) p.morale = clamp(p.morale + plan.moraleHit, 0, 100);
      let leaving = 0;
      if (mood === 'mala') {
        for (const p of plan.refusers) {
          if (p.personality === 'Ambicioso' && chance(soulRng(g, `rescate-rebaja-${p.id}`), RESCUE.rebaja.wantsOutChance)) {
            p.wantsOut = true;
            leaving++;
          }
        }
      }
      return done(
        `Rebaja de sueldos: aceptan ${plan.acceptors.length} de ${plan.squadSize} y se ahorran ${fmtExact(plan.savings)} en ${RESCUE.rebaja.weeks} semanas.${leaving > 0 ? ` ${plural(leaving, 'jugador pide', 'jugadores piden')} irse.` : ''}`,
      );
    }
    case 'venta': {
      const cand = ventaCandidates(g, u, mood).find((c) => c.player.id === playerId);
      if (!cand) return { ok: false, message: 'Elegí uno de los jugadores que se pueden vender.' };
      const { player, amount } = cand;
      const buyer = ventaBuyer(g, u, player, amount);
      if (!buyer) return { ok: false, message: 'Ningún club puede pagarlo hoy.' };
      const starter = usualStarters(u).has(player.id);
      if (player.transferListed) markLegendExit(g, player, 'venta');
      else idolExitPenalty(g, player, 'venta');
      sellPlayer(u, player, buyer, amount, g.season);
      player.transferListed = false;
      if (starter) applyManagerConfidence(u.manager, -RESCUE.venta.starterConfidenceHit);
      g.decisions = g.decisions.filter((d) => !(d.kind === 'bid' && d.bid.playerId === player.id));
      return done(`Venta de urgencia: ${player.name} se va a ${buyer.name} por ${fmtExact(amount)}.`);
    }
    case 'sponsor': {
      const plan = sponsorPlan(g, u, mood);
      if (isReject(plan)) return { ok: false, message: plan.reason };
      credit(u, 'sponsor', plan.cash);
      u.approval = clamp(u.approval - RESCUE.sponsor.approvalHit, 0, 100);
      u.merchCut = RESCUE.sponsor.merchCut;
      return done(`Sponsor auxiliar: ${fmtExact(plan.cash)} en caja, a costa de aprobación y camisetas.`);
    }
  }
}
