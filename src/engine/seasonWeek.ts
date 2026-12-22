import { shuffle } from './rng';
import { APPROVAL, ATTENDANCE_LIVE, CALENDAR, ECONOMY, MANAGER, PLAYERS, SQUAD, TIERS, TIER_LIST, FORM_MORALE, type Tier } from './tiers.config';
import { euphoriaMoraleLift } from './promotion';
import { lateMoraleDrag, newcomerMoraleDrag } from './exigencias';
import { type Club, type Decision, type Game, type MatchResult, type WeekReport, type WorkKind } from './types';
import { credit, classicAttendance, cupAttendance, debit, clubDebtCap, leagueAttendance, ledgerExpense, ledgerIncome, matchIncome, weeklyRecurring, pitchRecover, pitchWear, liveDemandFactor, positionDemand, venueOf, facilityOf, isFacilityKind, applyFanMatch } from './economy';
import { cityCampaignWeek } from './cityCampaign';
import { agendaMatch, agendaOffer } from './agenda';
import { shopMoment, stretchStatuses } from './furor';
import { aftermath, simulateMatch } from './match';
import { bestXI, makeManager, usualXI } from './players';
import { loadRetention, recoverLoad } from './load';
import { afterCupMatch, CUP_ROUNDS, offerCupLineup } from './rotation';
import { playContinentalRound } from './continental';
import { ensureMinimumSquad } from './ai';
import { mercadoWeek } from './mercadoVivo';
import { canSpend, createRenewals, generateBid, generateLiquidationBids, activeWindowBudget, windowBudgetPending, applyWindowBudget, standardBudgetTier, inWindow } from './transfers';
import { applyManagerConfidence, addNews, addResult, clamp, club as getClub, fmtMoney, standings, userClub } from './util';
import { managerSearchBlocker, managerWeekEnd, syncManagerSearch, vacateUserManager } from './managerMarket';
import { finishUserMatch, injurySnapshot, liveFixture, startLiveMatchday, timelineSide } from './timeline';
import { wRef } from './valuation';
import { maybeDilemma } from './dilemmas';
import { suggestExit } from './pedidoDt';
import { afterClassic, checkGiantKilling, classicKind, classicMultiplier, idolMoraleDamping, maybePoaching, offerClassicBonus, soulWeekEnd } from './soul';
import { maybeSponsorPoach } from './sponsorPoach';
import { EXPANSION_NAMES, finishCapacityWork } from './expansion';
import { expectedPoints } from './seasonSetup';
import { sellSeasonTickets, emergencySquad, beginClosing, runClosingAuto } from './seasonClosing';
import { resolveDecision, pitchUpkeep } from './seasonActions';
import { storyWeek } from './story';
import { pressWeek } from './press';

function recordTable(g: Game, tier: Tier, h: string, a: string, hg: number, ag: number): void {
  const T = g.tables[tier];
  const H = T[h];
  const A = T[a];
  if (!H || !A) return;
  addResult(H, A, hg, ag);
}

function payWinBonus(c: Club): void {
  const amt = c.squad.filter((p) => p.bonuses && !p.loanFrom).reduce((s, p) => s + p.wage * PLAYERS.winBonusShare, 0);
  debit(c, 'bonuses', amt);
}

function leagueEffects(g: Game, c: Club, gf: number, ga: number, home: boolean, opponentId: string): void {
  const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
  const exp = expectedPoints(c.expectedRank, home);
  // Clásico del usuario: el resultado pesa el doble en la tribuna.
  let delta = APPROVAL.resultK * (pts - exp) * classicMultiplier(g, c, opponentId, gf, ga);
  // Bloque 5: la colecta de la afición deja a la hinchada más exigente: las caídas por resultado pesan más hasta el cierre.
  if (delta < 0 && c.fanPressure) delta *= c.fanPressure;
  if (home) {
    const p = c.pricing.p;
    delta += p > 1 ? -(p - 1) * APPROVAL.priceAboveK : (1 - p) * APPROVAL.priceBelowK;
  }
  c.approval = clamp(c.approval + delta, 0, 100);
  const dConf = MANAGER.confidenceK * 0.5 * (pts - exp);
  applyManagerConfidence(c.manager, dConf);
  if (pts === 3) payWinBonus(c);
  c.boycottStreak = c.approval < APPROVAL.boycottLimit ? c.boycottStreak + 1 : 0;
  // La alerta de la Bandeja también queda en el historial de noticias (campana), al entrar en boicot.
  if (c.isUser && c.boycottStreak === 1)
    addNews(g, `Boicot: la hinchada le da la espalda al club. Si siguen ${APPROVAL.boycottMatches - 1} fechas así, el DT renuncia y los 2 mejores piden irse.`);
  if (c.boycottStreak >= APPROVAL.boycottMatches) {
    c.boycottStreak = 0;
    replaceManager(g, c, 'renunció por el boicot de la hinchada', true);
    const best = [...c.squad].filter((p) => !p.loanFrom).sort((a, b) => b.ovr - a.ovr).slice(0, 2);
    for (const p of best) p.wantsOut = true;
    if (c.isUser) addNews(g, `Boicot: ${best.map((p) => p.name).join(' y ')} piden el traspaso.`);
  }
}

/** Fase 2: guarda la taquilla de un partido de local del usuario para la pestaña Caja (`getGateLines`). */
function logGate(g: Game, r: MatchResult, rivalId: string): void {
  if (r.attendance === null || r.capacity === undefined || r.gate === undefined) return;
  (g.gateLog ??= []).push({
    week: g.week,
    rivalId,
    comp: r.comp,
    attendance: r.attendance,
    capacity: r.capacity,
    turnedAway: Math.max(0, Math.round((r.demand ?? r.attendance) - r.capacity)),
    gate: r.gate,
  });
}

function playLeague(g: Game, report: WeekReport): void {
  const md = g.week - CALENDAR.leagueStart;
  const live = startLiveMatchday(g, md + 1);
  for (const t of TIER_LIST) {
    const pairs = g.fixtures[t][md] ?? [];
    // Bloque 4: la recta final se lee de la tabla ANTES de jugar la fecha (igual para todos los partidos de la división).
    const stretch = stretchStatuses(g, t, md + 1);
    // Fase 2 · Cancha llena: posición en la tabla ANTES de la fecha (desde la fecha 6) mueve la demanda de liga de todos.
    const order = md + 1 >= ATTENDANCE_LIVE.position.fromMatchday ? standings(g, t).map((r) => r.id) : null;
    for (const [h, a] of pairs) {
      const home = getClub(g, h);
      const away = getClub(g, a);
      // Furor de la tribuna con la racha previa al partido (mismas reglas para la IA y el usuario).
      const furor = liveDemandFactor(home, stretch?.[h] ?? null);
      const league = furor * positionDemand(order ? order.indexOf(h) + 1 : null, md + 1, order?.length ?? 20);
      const { result, homeXI, awayXI } = simulateMatch(g, home, away, { comp: 'Liga', round: `Fecha ${md + 1}`, neutral: false, knockout: false });
      const classic = classicKind(g, h, a);
      const inc = matchIncome(home, classic ? classicAttendance(home, false, furor) : leagueAttendance(home, league));
      credit(home, 'gate', inc.gate);
      credit(home, 'hospitality', inc.hospitality);
      result.attendance = inc.attendance;
      result.capacity = home.stadium.capacity;
      result.demand = inc.demand;
      result.gate = inc.gate + inc.hospitality;
      if (home.isUser) logGate(g, result, a);
      recordTable(g, t, h, a, result.hg, result.ag);
      const before = home.isUser || away.isUser ? injurySnapshot(homeXI, awayXI) : null;
      const homeScorers = aftermath(g, home, homeXI, result.hg, result.ag, 'Liga', home);
      const awayScorers = aftermath(g, away, awayXI, result.ag, result.hg, 'Liga', home);
      pitchWear(home);
      if (before) result.events = finishUserMatch(g, result, timelineSide(home, homeXI, homeScorers, before, 'Liga'), timelineSide(away, awayXI, awayScorers, before, 'Liga'));
      leagueEffects(g, home, result.hg, result.ag, true, a);
      leagueEffects(g, away, result.ag, result.hg, false, h);
      // Hinchas por partido (todos los clubes): victoria suma, derrota resta, dentro de la banda del techo.
      result.fanDelta = { home: applyFanMatch(home, result.hg > result.ag ? 3 : result.hg === result.ag ? 1 : 0), away: applyFanMatch(away, result.ag > result.hg ? 3 : result.hg === result.ag ? 1 : 0) };
      if (classic) {
        const userHome = home.isUser;
        const gf = userHome ? result.hg : result.ag;
        const ga = userHome ? result.ag : result.hg;
        afterClassic(g, userHome ? a : h, gf > ga, gf === ga, false);
      }
      if (live && t === live.tier) live.fixtures.push(liveFixture(g, result));
      if (home.isUser || away.isUser) report.matches.push(result);
    }
  }
  if (live) report.live = live;
}

function knockout(g: Game, h: Club, a: Club, comp: 'Copa' | 'Playoff', round: string, neutral: boolean): MatchResult {
  const { result, homeXI, awayXI } = simulateMatch(g, h, a, { comp, round, neutral, knockout: true });
  if (!neutral) {
    const inc = matchIncome(h, comp === 'Copa' && classicKind(g, h.id, a.id) ? classicAttendance(h, true) : cupAttendance(h));
    credit(h, comp === 'Copa' ? 'cup' : 'gate', inc.gate);
    credit(h, 'hospitality', inc.hospitality);
    result.attendance = inc.attendance;
    result.capacity = h.stadium.capacity;
    result.demand = inc.demand;
    result.gate = inc.gate + inc.hospitality;
    if (h.isUser) logGate(g, result, a.id);
  }
  const before = h.isUser || a.isUser ? injurySnapshot(homeXI, awayXI) : null;
  const venue = neutral ? null : h;
  if (comp === 'Copa' && (h.isUser || a.isUser)) afterCupMatch(g, h.isUser ? homeXI : awayXI, result.winner === g.userId);
  const homeScorers = aftermath(g, h, homeXI, result.hg, result.ag, comp, venue);
  const awayScorers = aftermath(g, a, awayXI, result.ag, result.hg, comp, venue);
  if (venue) pitchWear(venue);
  if (before) result.events = finishUserMatch(g, result, timelineSide(h, homeXI, homeScorers, before, comp), timelineSide(a, awayXI, awayScorers, before, comp));
  if (h.isUser || a.isUser) {
    const pens = result.pens ? ` (penales ${result.pens.home}–${result.pens.away})` : '';
    const won = result.winner === g.userId;
    const outcome = won ? (round.startsWith('Final') ? 'Ganamos la final.' : 'Avanzamos.') : 'Quedamos eliminados.';
    addNews(g, `${comp === 'Copa' ? 'Copa Nacional · ' : ''}${round}: ${h.name} ${result.hg}–${result.ag} ${a.name}${pens}. ${outcome}`);
    if (comp === 'Copa' && classicKind(g, h.id, a.id)) afterClassic(g, h.isUser ? a.id : h.id, won, false, true);
  }
  return result;
}

function playCupRound(g: Game, report: WeekReport): void {
  const cup = g.cup;
  if (cup.winner || cup.alive.length < 2) return;
  const r = cup.round;
  const prize = (id: string, i: number): void => credit(getClub(g, id), 'cup', ECONOMY.cupPrizes[i] ?? 0);
  const playRound = (ids: string[], label: string, prizeIdx: number, neutral: boolean): string[] => {
    const winners: string[] = [];
    for (let i = 0; i + 1 < ids.length; i += 2) {
      const res = knockout(g, getClub(g, ids[i] as string), getClub(g, ids[i + 1] as string), 'Copa', label, neutral);
      const w = res.winner as string;
      const l = w === res.home ? res.away : res.home;
      cup.eliminated[l] = label;
      checkGiantKilling(g, w, l, label, `${res.hg}–${res.ag}${res.pens ? ` (${res.pens.home}–${res.pens.away} pen.)` : ''}`);
      winners.push(w);
      prize(w, prizeIdx);
      if (res.home === g.userId || res.away === g.userId) report.matches.push(res);
    }
    return winners;
  };
  let alive = shuffle(g.rng, [...cup.alive]);
  if (r === 0) {
    const target = Math.pow(2, Math.floor(Math.log2(alive.length)));
    const matches = alive.length - target;
    const byes = [...alive].sort((x, y) => getClub(g, x).tier - getClub(g, y).tier || getClub(g, y).reputation - getClub(g, x).reputation).slice(0, alive.length - 2 * matches);
    const playing = alive.filter((id) => !byes.includes(id));
    alive = [...byes, ...playRound(playing, CUP_ROUNDS[0] as string, 0, false)];
  } else if (r < 5) {
    alive = playRound(alive, CUP_ROUNDS[r] as string, r, false);
  } else {
    const finalists = playRound(alive, CUP_ROUNDS[5] as string, 5, true);
    alive = playRound(finalists, CUP_ROUNDS[6] as string, 6, true);
    cup.winner = alive[0] ?? null;
    if (cup.winner) {
      const w = getClub(g, cup.winner);
      w.stats.cups++;
      w.approval = clamp(w.approval + APPROVAL.cupWin, 0, 100);
      addNews(g, `${w.name} es campeón de la Copa Nacional.`);
    }
  }
  cup.alive = alive;
  cup.round++;
}

function playPlayoffs(g: Game, report: WeekReport, final: boolean): void {
  for (const t of TIER_LIST) {
    if (t === 1) continue;
    if (!final) {
      const table = standings(g, t);
      const seeds = table.slice(2, 6).map((r) => r.id);
      const finalists: string[] = [];
      for (const [hi, lo] of [[0, 3], [1, 2]] as const) {
        const res = knockout(g, getClub(g, seeds[hi] as string), getClub(g, seeds[lo] as string), 'Playoff', 'Semifinal play-off', false);
        finalists.push(res.winner as string);
        if (res.home === g.userId || res.away === g.userId) report.matches.push(res);
      }
      g.playoffs[t] = { seeds, finalists, winner: null };
    } else {
      const po = g.playoffs[t];
      if (!po || po.finalists.length < 2) continue;
      const res = knockout(g, getClub(g, po.finalists[0] as string), getClub(g, po.finalists[1] as string), 'Playoff', 'Final play-off', true);
      po.winner = res.winner;
      if (res.home === g.userId || res.away === g.userId) report.matches.push(res);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Semana                                                              */
/* ------------------------------------------------------------------ */
function weeklyPlayers(g: Game, c: Club): void {
  // Titulares habituales (sin cansancio): descansar una fecha no saca a nadie de titular.
  const xi = usualXI(c);
  const xiIds = new Set(xi.map((x) => x.player?.id));
  const M = PLAYERS.morale;
  const last = c.form.slice(-5);
  const formPts = last.length ? last.reduce((s, r) => s + (r === 'G' ? 3 : r === 'E' ? 1 : 0), 0) / last.length : FORM_MORALE.neutralPts;
  const formAdj = clamp((formPts - FORM_MORALE.neutralPts) * M.formK, -FORM_MORALE.adjCap, FORM_MORALE.adjCap);
  // Ídolos en el plantel: en las malas rachas amortiguan las caídas de moral colectiva.
  const damp = formAdj < 0 ? idolMoraleDamping(c) : 1;
  // Convocatoria: el XI más los mejores suplentes sanos hasta `SQUAD.matchday`. Los de afuera acumulan semanas sin entrar.
  const called = new Set<number>(xiIds as Set<number>);
  // Los que el DT pondría hoy (rotación) también están en la convocatoria.
  for (const x of bestXI(c)) if (x.player) called.add(x.player.id);
  for (const p of [...c.squad].filter((x) => !xiIds.has(x.id) && !x.loanFrom && x.injury <= 0).sort((a, b) => b.ovr - a.ovr || a.id - b.id)) {
    if (called.size >= SQUAD.matchday) break;
    called.add(p.id);
  }
  const I = SQUAD.idle;
  for (const p of c.squad) {
    // Auditoría 5.1: se mira la lesión ANTES de descontar la semana (el que se recupera hoy no cuenta como "sano sin jugar").
    const wasInjured = p.injury > 0;
    if (wasInjured) p.injury--;
    const starter = xiIds.has(p.id);
    // Desuso: quien está sano y queda fuera de la convocatoria suma semanas (los juveniles, la mitad de rápido); si vuelve, las descuenta.
    if (!p.loanFrom && !wasInjured && !called.has(p.id)) p.idleWeeks = (p.idleWeeks ?? 0) + (p.age <= I.youthMaxAge ? I.youthFactor : 1);
    else if (p.idleWeeks) p.idleWeeks = Math.max(0, p.idleWeeks - I.recover);
    let target = M.base + (c.manager.M - 50) / 10 + formAdj + (starter ? M.starter : wasInjured ? 0 : M.unused);
    if (p.idleWeeks) target -= Math.min(I.maxDrop, p.idleWeeks * I.weeklyDrop);
    if (p.wantsOut) target += M.wantsOut;
    if (starter && !p.loanFrom && (p.pendingWage ?? p.wage) < M.underpaidRatio * wRef(p.ovr)) {
      if (!p.underpaid) c.stats.underpaidCapped++;
      p.underpaid = true;
      p.noRenew = true;
    }
    if (p.underpaid) target = Math.min(target, M.underpaidCap) + M.underpaidPull;
    const drift = M.drift * (target - p.morale);
    p.morale = clamp(p.morale + (drift < 0 ? drift * damp : drift), 0, 100);
    if (p.underpaid) p.morale = Math.min(p.morale, M.underpaidCap);
    // Sin minutos y con la moral por el piso: pide irse. Vuelve a querer quedarse cuando juega y recupera la moral.
    if (!p.wantsOut && p.idleWeeks && p.morale < I.wantsOutBelow) {
      p.wantsOut = true;
      p.idleOut = true;
      if (c.isUser) addNews(g, `${p.name} (${p.pos}, OVR ${p.ovr}) pide irse: lleva semanas sin entrar en la convocatoria.`);
    } else if (p.idleOut && !p.idleWeeks && p.morale >= I.clearAbove) {
      p.idleOut = false;
      p.wantsOut = false;
    }
  }
  if (c.contagionCooldown > 0) c.contagionCooldown--;
  const low = xi.filter((x) => x.player && x.player.morale < M.contagionThreshold).length;
  if (low >= M.contagionCount && c.contagionCooldown === 0) {
    for (const p of c.squad) if (p.morale >= M.contagionThreshold) p.morale = Math.max(0, p.morale - M.contagionHit * damp);
    c.contagionCooldown = M.contagionCooldown;
    c.stats.contagions++;
    if (c.isUser) addNews(g, `Contagio en el vestuario: ${low} titulares con la moral por el piso arrastran al resto.`);
  }
  c.fatigue = Math.max(0, c.fatigue - 0.5);
  // Cansancio por jugador: se descarga cada semana; la lesión lo recupera del todo.
  const retention = loadRetention(c);
  for (const p of c.squad) {
    if (p.injury > 0) delete p.load;
    else recoverLoad(p, retention);
  }
}

export function progressWorks(g: Game, c: Club): void {
  for (const w of c.stadium.works) w.weeksLeft--;
  const done = c.stadium.works.filter((w) => w.weeksLeft <= 0);
  c.stadium.works = c.stadium.works.filter((w) => w.weeksLeft > 0);
  for (const w of done) {
    if (w.kind === 'capacity') finishCapacityWork(c, w);
    else if (w.kind === 'comfort') c.stadium.comfort = Math.min(1, c.stadium.comfort + w.amount);
    else if (w.kind === 'catering' || w.kind === 'shop') {
      const v = venueOf(c, w.kind);
      c.stadium[w.kind] = { level: v.level + 1, opex: v.opex + (w.opex ?? 0) };
    } else if (isFacilityKind(w.kind)) {
      const v = facilityOf(c, w.kind);
      c.stadium[w.kind] = { level: v.level + 1, opex: v.opex + (w.opex ?? 0) };
    } else c.stadium.academy += 1;
    const gain = Math.min(APPROVAL.worksGain, APPROVAL.worksCapPerSeason - c.worksApproval);
    if (gain > 0) {
      c.approval = clamp(c.approval + gain, 0, 100);
      c.worksApproval += gain;
    }
    if (c.isUser) addNews(g, `Terminó la obra: ${w.kind === 'capacity' && w.size ? EXPANSION_NAMES[w.size] : WORK_NAMES[w.kind]}.`);
  }
}

export const WORK_NAMES: Record<WorkKind, string> = {
  capacity: 'ampliación de tribunas',
  comfort: 'comodidad y palcos',
  academy: 'cantera',
  catering: 'gastronomía',
  shop: 'tienda',
  training: 'centro de entrenamiento',
  medical: 'área médica',
  museum: 'museo y tour del estadio',
  parking: 'estacionamiento y accesos',
};

export function checkAdministration(g: Game, c: Club, inRecess: boolean): void {
  const cap = clubDebtCap(c);
  if (c.balance >= -cap) {
    c.adminWeeksLeft = null;
    return;
  }
  if (inRecess) {
    c.adminWeeksLeft = ECONOMY.adminAlertWeeks;
    if (c.isUser) addNews(g, 'Alerta de Administración: la caja quedó bajo el tope de deuda en el receso. Tenés hasta la semana 4.');
    return;
  }
  if (c.adminWeeksLeft === null) {
    c.adminWeeksLeft = ECONOMY.adminAlertWeeks;
    if (c.isUser) addNews(g, `Alerta de Administración: la deuda superó ${fmtMoney(cap)}. Tenés 4 semanas para volver bajo el tope.`);
    return;
  }
  c.adminWeeksLeft--;
  if (c.adminWeeksLeft > 0) return;
  if (c.isUser) {
    g.gameOver = { reason: 'El club entró en administración: cuatro semanas seguidas por debajo del tope de deuda.', season: g.season, week: g.week };
    return;
  }
  c.stats.administrations++;
  c.balance = -cap * ECONOMY.adminResetShare;
  const row = g.tables[c.tier][c.id];
  if (row) row.pts -= ECONOMY.aiAdministrationPoints;
  c.adminWeeksLeft = null;
}

/**
 * El club se queda sin DT. La IA lo reemplaza al instante; el usuario pasa por el mismo circuito en todos los
 * casos (despido, renuncia, boicot, robo o fin de contrato): asume un interino y elige en el mercado de DTs.
 * `afterMatches`: el DT se fue después de jugar la semana (el interinato arranca la semana que viene).
 */
export function replaceManager(g: Game, c: Club, why: string, afterMatches = false): void {
  if (c.isUser) {
    vacateUserManager(g, why, afterMatches);
    return;
  }
  c.manager = makeManager(g.rng, c.tier, -4);
  c.manager.confidence = MANAGER.startConfidence;
}

export function autoResolve(g: Game, filter: (d: Decision) => boolean): void {
  const due = g.decisions.filter(filter);
  for (const d of due) {
    // Vencer no hunde al club: si la opción por defecto del robo de DT (blindar) no entra en la caja, se niega el permiso (£0).
    const safe = d.kind === 'poaching' && d.defaultOption === 'shield' && !canSpend(userClub(g), d.shield) ? 'block' : d.defaultOption;
    addNews(g, resolveDecision(g, d.id, safe, true));
  }
}

function windowsAndMarket(g: Game, u: Club): void {
  const w = g.week;
  if (w === CALENDAR.windows[0][0] || w === CALENDAR.windows[1][0]) {
    // Si el presidente no fijó el presupuesto de la ventana, rige el escalón estándar que la caja permite.
    if (!activeWindowBudget(g, u)) {
      const b = standardBudgetTier(g);
      const n = applyWindowBudget(g, u, b, false);
      addNews(g, `Presupuesto de la ventana: ${b} (estándar). El DT pidió ${n} ${n === 1 ? 'refuerzo' : 'refuerzos'}.`);
    }
    for (const c of Object.values(g.clubs)) {
      const leaving = c.squad.filter((p) => p.wantsOut && !TIERS[c.tier].paidTransfers);
      for (const p of leaving) {
        c.squad.splice(c.squad.indexOf(p), 1);
        if (c.isUser) addNews(g, `${p.name} rescindió y se fue libre.`);
      }
      // El usuario tiene la pretemporada para completar el plantel (autocompletado de emergencia en la Sem 4).
      if (!(c.isUser && w === CALENDAR.windows[0][0])) ensureMinimumSquad(g, c);
    }
  }
  // Primero la liquidación garantizada del sobredimensionado en venta; después las ofertas comunes.
  generateLiquidationBids(g, u);
  if (inWindow(w)) {
    generateBid(g, u);
    // Fase 3: tandas siguientes del DT y traspasos chicos entre clubes IA (N6–N5).
    mercadoWeek(g, u);
  }
}

export interface AdvanceOptions {
  /**
   * Solo bots y simulaciones headless: el cierre de temporada se resuelve solo
   * (vencidos libres, juveniles hasta 25, DT renovado). El jugador humano decide a mano.
   */
  auto?: boolean;
}

/** Avanza una semana. El motor solo muta el Game recibido. Durante el cierre (sin auto) no hace nada: usar advanceClosing. */
export function advanceWeek(g: Game, opts: AdvanceOptions = {}): WeekReport {
  const report: WeekReport = { season: g.season, week: g.week, matches: [], news: [], income: 0, expense: 0 };
  if (g.gameOver) return report;
  const u = userClub(g);
  const before = { inc: ledgerIncome(u.ledger), exp: ledgerExpense(u.ledger), capital: u.ledger.loanCapital ?? 0 };
  const lastNews = g.news[g.news.length - 1];
  if (g.closing) {
    if (!opts.auto) return report;
    runClosingAuto(g);
    report.news.push(...g.news.slice(lastNews ? g.news.indexOf(lastNews) + 1 : 0).map((n) => n.text));
    g.lastReport = report;
    return report;
  }
  // Decisión obligatoria (elegir DT al tope del interinato): el humano no avanza sin resolverla.
  const mustDecide = opts.auto ? null : managerSearchBlocker(g);
  if (mustDecide) {
    report.blocked = mustDecide;
    return report;
  }
  autoResolve(g, (d) => d.expires <= g.week && (d.kind === 'sponsor' || d.kind === 'classicBonus' || d.kind === 'cupLineup'));
  const w = g.week;

  if (w === 1) {
    for (const c of Object.values(g.clubs)) {
      // El usuario que confirmó precios ya cobró sus abonos.
      if (c.isUser && g.preseason.pricingDone) continue;
      sellSeasonTickets(c);
    }
    g.preseason.pricingDone = true;
  }
  windowsAndMarket(g, u);
  playContinentalRound(g, report);
  if (w >= CALENDAR.leagueStart && w <= CALENDAR.leagueEnd) playLeague(g, report);
  if ((CALENDAR.cupWeeks as readonly number[]).includes(w)) playCupRound(g, report);
  if (w === CALENDAR.playoffSemis) playPlayoffs(g, report, false);
  if (w === CALENDAR.playoffFinal) playPlayoffs(g, report, true);

  for (const c of Object.values(g.clubs)) {
    if (w >= CALENDAR.leagueStart && w <= CALENDAR.leagueEnd) c.approval += APPROVAL.weeklyReversion * (APPROVAL.neutral - c.approval);
    // Bloque 4: la tienda (si hay) sigue el momento deportivo de la semana.
    weeklyRecurring(c, w, 1, shopMoment(g, c));
    pitchUpkeep(g, c); // tras los partidos de la semana: el piso se mira antes de recuperar
    pitchRecover(c);
    progressWorks(g, c);
    weeklyPlayers(g, c);
    euphoriaMoraleLift(c);
    newcomerMoraleDrag(g, c);
    lateMoraleDrag(c);
    if (c.isUser) cityCampaignWeek(c); // Campaña en la ciudad: una semana más de acercamiento al techo
    if (c.manager.confidence < MANAGER.resignBelow) replaceManager(g, c, 'renunció: no tenía más confianza', true);
  }
  soulWeekEnd(g);
  // Siguiente paso: avance de la historia de la temporada y columna del periodista (solo texto; sin efectos en el juego).
  storyWeek(g, report);
  pressWeek(g, report);
  agendaMatch(g, report); // Agenda del presidente: apuestas de la semana
  // Capacitación diferida e interino del usuario (antes de resolver lo que vence: la búsqueda vence al tope).
  managerWeekEnd(g);
  if (w === CALENDAR.renewalFrom) createRenewals(g, u);
  if (w === CALENDAR.windows[0][1] || w === CALENDAR.windows[1][1]) emergencySquad(g, u);
  for (const c of Object.values(g.clubs)) checkAdministration(g, c, false);
  autoResolve(g, (d) => d.expires <= w && d.kind !== 'sponsor' && d.kind !== 'renewal');

  report.income = ledgerIncome(u.ledger) - before.inc;
  report.expense = ledgerExpense(u.ledger) - before.exp;
  // Capital de préstamos devuelto: sale de la caja pero no es egreso (si el libro se reinició, no se informa).
  const capital = (u.ledger.loanCapital ?? 0) - before.capital;
  if (capital > 0) report.loanCapital = capital;
  if (w >= CALENDAR.playoffFinal) {
    beginClosing(g, opts.auto === true);
    if (opts.auto) runClosingAuto(g);
  } else {
    g.week++;
    // Mercado de DTs: la decisión pendiente sigue al mercado de la semana (se renueva cada 2 semanas).
    syncManagerSearch(g);
    // Capa de alma (solo el club del usuario): lo que llega a la bandeja para la semana que empieza.
    if (!g.gameOver) {
      offerClassicBonus(g);
      offerCupLineup(g);
      maybeDilemma(g);
      maybePoaching(g);
      maybeSponsorPoach(g);
      agendaOffer(g); // Agenda del presidente: las 3 acciones de la semana que empieza
      // Pedido del DT: como máximo una sugerencia de salida por ventana, después de fijar el presupuesto.
      if (inWindow(g.week) && !windowBudgetPending(g)) suggestExit(g);
    }
  }
  report.news.push(...g.news.slice(lastNews ? g.news.indexOf(lastNews) + 1 : 0).map((n) => n.text));
  g.lastReport = report;
  return report;
}

/* ------------------------------------------------------------------ */
/* Transición anual (4 pasos)                                          */
/* ------------------------------------------------------------------ */
