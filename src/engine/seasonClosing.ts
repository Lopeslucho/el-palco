import { createRng, hashSeed, int, next } from './rng';
import { APPROVAL, CALENDAR, ECONOMY, FFP, MANAGER, PLAYERS, SQUAD, TIERS, TIER_LIST, LOWEST_TIER, type Tier, PRICE_FAN_EFFECT, PRICE_PERCEPTION, PROMOTION_FANS, CLOSING_RULES, MANAGER_AGING } from './tiers.config';
import { type Club, type FfpVerdict, type Game, type Player, type PromotionReport, type SeasonSummary, type ClosingState, type PromiseLevel } from './types';
import { developmentCoachOf } from './facilities';
import { applyPromotion, noteRelegation, setEuphoria } from './promotion';
import { clearRisen, noteRisen } from './exigencias';
import { applyNamingRelegationCut, collectSeasonTickets, credit, debit, fanCeiling, ledgerCash, ledgerExpense, ledgerIncome, localBonusEarned, stepRaiseEarned, tvMerit, weeklyRecurring, pitchRecover, repriceManagerWage } from './economy';
import { roundMoney } from './valuation';
import { developPlayer, retires, weeklyWages, youthPlayer, neededPosition, loansOut } from './players';
import { ffpSeasonNet, ffpVerdict } from './ffp';
import { qualifyContinental } from './continental';
import { recordSeason } from './achievements';
import { settleExpiredResales } from './reventa';
import { aiBuild, aiDividend, aiManageSquad, aiRenewOrRelease, ensureMinimumSquad } from './ai';
import { applyManagerConfidence, addNews, clamp, fmtExact, fmtMoney, standings, userClub } from './util';
import { syncManagerSearch } from './managerMarket';
import { computeAwards, coolSportingRival, leavingManagerExit, idolExitPenalty, idolSeasonEnd, noteRetiredIdol, organizeTribute, updateSportingRival } from './soul';
import { expectedPoints, startSeason } from './seasonSetup';
import { disarmTemporaryStands } from './expansion';
import { applyRelegationClause } from './sponsorPoach';
import { checkAdministration, progressWorks, replaceManager, autoResolve, type AdvanceOptions } from './seasonWeek';
import { settlePromise } from './promise';
import { type ActionResult } from './seasonActions';
import { resolveStory } from './story';
import { buildChronicle } from './press';
import { noteSeasonHeat, relegationBleed, setRivalBoosts, titleMissPenalty } from './lateGame';

const PROMISE_PHRASE: Record<PromiseLevel, string> = { cumplir: 'cumplir el objetivo', superar: 'superar el objetivo', maxima: 'ir por el máximo' };

interface Movement {
  next: Tier;
  promoted: boolean;
  relegated: boolean;
  position: number;
}

function movements(g: Game): Record<string, Movement> {
  const out: Record<string, Movement> = {};
  for (const t of TIER_LIST) {
    const table = standings(g, t);
    const po = g.playoffs[t];
    table.forEach((row, i) => {
      const pos = i + 1;
      let nextTier: Tier = t;
      let promoted = false;
      let relegated = false;
      if (t > 1 && (pos <= 2 || po?.winner === row.id)) {
        nextTier = (t - 1) as Tier;
        promoted = true;
      } else if (pos >= 18) {
        relegated = true;
        if (t < LOWEST_TIER) nextTier = (t + 1) as Tier;
      }
      out[row.id] = { next: nextTier, promoted, relegated, position: pos };
    });
  }
  return out;
}

/**
 * FFP al cierre (Paso 1): registra el resultado FFP de la temporada y, en N2–N1, evalúa la ventana de 3 años.
 * Leve: multa del 30 % del exceso y −3 puntos. Grave: multa del 50 %, −6 puntos y mercado con gasto neto <= £0.
 */
export function applyFfp(g: Game, c: Club): FfpVerdict | null {
  c.ffpHistory.push({ season: g.season, tier: c.tier, net: ffpSeasonNet(c) });
  if (c.ffpHistory.length > FFP.window) c.ffpHistory.splice(0, c.ffpHistory.length - FFP.window);
  if (!TIERS[c.tier].ffp) return null;
  const v = ffpVerdict(c.ffpHistory);
  if (v.level === 'ok') return v;
  debit(c, 'fines', v.fine);
  c.pointsDeduction += v.points;
  if (v.level === 'grave') c.ffpRestrictionSeason = g.season + 1;
  if (c.isUser)
    addNews(
      g,
      `FFP: infracción ${v.level}. Déficit de ${fmtMoney(v.accumulatedDeficit)} sobre un tope de ${fmtMoney(v.allowedLimit)}: multa de ${fmtMoney(v.fine)} y −${v.points} puntos${v.level === 'grave' ? ', y la temporada próxima el gasto neto en traspasos no puede superar £0' : ''}.`,
    );
  return v;
}

/**
 * Convergencia anual de la hinchada hacia el techo de la división de la temporada próxima:
 * 25 % si se queda, 45 % de golpe al ascender (euforia) y 50 % al descender (fuga del público casual).
 * El precio de la entrada de la temporada (p) modula la tasa (PRICE_FAN_EFFECT): caro frena el crecimiento y acelera
 * la caída; barato acompaña el crecimiento y amortigua la caída. Con precio justo no cambia nada.
 */
/**
 * Fase 2: convergencia de la hinchada al ascender según el éxito (`PROMOTION_FANS`): campeón > 2.º > play-off y los
 * puntos contra lo esperado. Va de 25 a 45 %.
 */
export function promotionConvergence(position: number, points: number, expectedRank: number): number {
  const F = PROMOTION_FANS;
  const how = position <= 1 ? F.how.champion : position === 2 ? F.how.second : F.how.playoff;
  const expected = CALENDAR.homeGames * (expectedPoints(expectedRank, true) + expectedPoints(expectedRank, false));
  const adj = clamp((points - expected) * F.pointsK, -F.pointsSpan, F.pointsSpan);
  return F.min + (F.max - F.min) * clamp(0.25 + how + adj, 0, 1);
}

export function convergeFanbase(fanbase: number, ceiling: number, nextTier: Tier, tier: Tier, p = 1, promotedRate?: number): number {
  const base = nextTier < tier ? (promotedRate ?? ECONOMY.fanConvergencePromoted) : nextTier > tier ? ECONOMY.fanConvergenceRelegated : ECONOMY.fanConvergence;
  const view = (PRICE_PERCEPTION.find((x) => p <= x.max) ?? PRICE_PERCEPTION[PRICE_PERCEPTION.length - 1]).label;
  const k = ceiling >= fanbase ? PRICE_FAN_EFFECT.growth[view] : PRICE_FAN_EFFECT.decline[view];
  const rate = Math.min(1, base * k);
  return Math.round(fanbase + rate * (ceiling - fanbase));
}

/* ------------------------------------------------------------------ */
/* Cierre de temporada: máquina de 4 pasos                             */
/* ------------------------------------------------------------------ */

/** Venta de abonos (una vez por temporada) y efecto del descuento en la aprobación. */
export function sellSeasonTickets(c: Club): number {
  const amount = collectSeasonTickets(c);
  c.approval = clamp(c.approval + c.pricing.d * APPROVAL.discountK, 0, 100);
  return amount;
}

/** Autocompletado de emergencia al cerrar una ventana: menos de 16 jugadores o sin arquero. */
export function emergencySquad(g: Game, u: Club): void {
  const own = u.squad.filter((p) => !p.loanFrom);
  if (u.squad.length >= PLAYERS.minSquad && own.some((p) => p.pos === 'POR')) return;
  const before = u.squad.length;
  ensureMinimumSquad(g, u);
  addNews(g, `Autocompletado de emergencia: se sumaron ${u.squad.length - before} jugadores libres para llegar al mínimo de ${PLAYERS.minSquad} con arquero.`);
}

/** Paso 1 (veredicto): premios TV, receso, aprobación, hinchada, DT, FFP y cláusula de descenso. */
export function beginClosing(g: Game, auto: boolean): void {
  const u = userClub(g);
  if (auto) autoResolve(g, () => true);
  else {
    autoResolve(g, (d) => d.kind !== 'renewal');
    // Las renovaciones pendientes pasan al Paso 2, con el contrato ya vencido.
    g.decisions = g.decisions.filter((d) => d.kind !== 'renewal');
  }
  const mv = movements(g);
  let tvMeritUser = 0;
  let promotionUser: PromotionReport | undefined;
  let recessUser = 0;
  let ffpUser: FfpVerdict | null = null;
  let promiseUser: ReturnType<typeof settlePromise>;

  for (const c of Object.values(g.clubs)) {
    const m = mv[c.id];
    if (!m) continue;
    const merit = tvMerit(c.tier, m.position);
    credit(c, 'tvMerit', merit);
    // Premios: si ascendió, cobra el premio y el bono del sponsor (la euforia de la temporada que viene se arma tras el receso).
    const promo = m.promoted ? applyPromotion(g, c, m.position, m.next) : undefined;
    if (m.relegated && m.next !== c.tier) noteRelegation(c, g.season);
    // Sponsor de la próxima pretemporada: cómo terminó la temporada (lo lee `sponsorOffers`, sin azar).
    c.lastSeason = { position: m.position, expected: c.expectedRank, promoted: m.promoted, relegated: m.relegated, cup: g.cup.winner === c.id ? 'Campeón' : (g.cup.eliminated[c.id] ?? '—') };
    if (m.relegated) clearRisen(c);
    if (c.isUser) promotionUser = promo;
    if (c.sponsor?.kind === 'objective' && c.sponsor.target !== null && m.position <= c.sponsor.target) credit(c, 'sponsor', c.sponsor.bonus);
    // Más opciones: el sponsor local paga su bono si la hinchada está contenta al cierre.
    if (c.sponsor?.kind === 'local' && c.sponsor.bonus > 0 && localBonusEarned(c.approval)) {
      credit(c, 'sponsor', c.sponsor.bonus);
      if (c.isUser) addNews(g, `${c.sponsor.name} paga ${fmtExact(c.sponsor.bonus)} de bono: la hinchada está contenta con el club.`);
    }
    const cashBefore = ledgerCash(c.ledger);
    weeklyRecurring(c, CALENDAR.playoffFinal + 1, CALENDAR.recessWeeks);
    // Fase 2: la tribuna temporal se desarma al cierre; las demás obras siguen avanzando durante las 8 semanas del receso.
    disarmTemporaryStands(g, c);
    for (let i = 0; i < CALENDAR.recessWeeks; i++) progressWorks(g, c);
    // Receso: el césped se recupera y los lesionados siguen curándose esas 8 semanas.
    pitchRecover(c, CALENDAR.recessWeeks);
    for (const p of c.squad) p.injury = Math.max(0, p.injury - CALENDAR.recessWeeks);
    for (const p of [...c.squad, ...loansOut(c)]) delete p.load;
    if (c.isUser) {
      tvMeritUser = merit;
      // Movimiento de caja del receso: cuotas completas de los préstamos incluidas (capital e intereses).
      recessUser = ledgerCash(c.ledger) - cashBefore;
    }
    // La euforia de la temporada que termina se agota (cubrió también el receso); si ascendió, arranca la de la que viene.
    delete c.euphoria;
    if (promo) {
      setEuphoria(c, promo.kind);
      noteRisen(c, g.season + 1, m.next);
    }
    let a = c.approval + APPROVAL.positionK * (c.expectedRank - m.position);
    if (m.promoted) a += APPROVAL.promotion;
    if (m.relegated) a += APPROVAL.relegation;
    if (m.position === 1) a += APPROVAL.title;
    // Contrapesos del juego tardío: la hinchada de un club con racha de títulos espera el campeonato.
    a -= titleMissPenalty(c, m.position);
    c.approval = clamp(APPROVAL.memory * clamp(a, 0, 100) + (1 - APPROVAL.memory) * APPROVAL.neutral, 0, 100);
    const R = ECONOMY.reputation;
    const repTarget = clamp(
      0.5 + (R.positionSpan * (10.5 - m.position)) / 9.5 + R.overK * (c.expectedRank - m.position) + (m.promoted ? R.promotion : 0) - (m.relegated ? R.promotion : 0),
      0,
      1,
    );
    c.reputation = clamp(c.reputation + R.speed * (repTarget - c.reputation), 0, 1);
    const promoRate = m.promoted ? promotionConvergence(m.position, g.tables[c.tier][c.id]?.pts ?? 0, c.expectedRank) : undefined;
    c.fanbase = convergeFanbase(c.fanbase, fanCeiling(m.next, c.reputation, c.stadium.comfort), m.next, c.tier, c.pricing.p, promoRate);
    const dt = c.manager;
    applyManagerConfidence(dt, (c.expectedRank - m.position) * MANAGER.seasonConfidenceK + (m.promoted ? MANAGER.promotionConfidence : 0) - (m.relegated ? MANAGER.relegationConfidence : 0));
    // Promesa pública del usuario: se evalúa una sola vez, con el puesto final.
    if (c.isUser) promiseUser = settlePromise(g, c, m.position, m.promoted);
    // El interino no progresa (sin bonus de desarrollo hasta que se elija DT).
    if (!dt.interim && (m.promoted || m.position < c.expectedRank)) {
      const gain = int(g.rng, MANAGER.progressGain[0], MANAGER.progressGain[1]);
      dt.C = Math.min(dt.pot, dt.C + gain);
      dt.M = Math.min(dt.pot, dt.M + int(g.rng, 0, gain));
      dt.S = Math.min(dt.pot, dt.S + int(g.rng, 0, gain));
    }
    if (m.relegated) for (const p of c.squad) if (p.relegationCut) p.wage = Math.round(p.wage * (1 - PLAYERS.relegationCut));
    if (m.promoted) c.stats.promotions++;
    if (m.relegated) c.stats.relegations++;
    if (m.position === 1) c.stats.titles++;
    noteSeasonHeat(c, c.tier, m.position, m.relegated);
    // Resultado de la temporada: sin el capital de préstamos (recibido o devuelto), que es financiación.
    const net = ledgerIncome(c.ledger) - ledgerExpense(c.ledger);
    c.seasonNet.push(net);
    if (c.seasonNet.length > FFP.window) c.seasonNet.shift();
    const v = applyFfp(g, c);
    if (c.isUser) ffpUser = v;
  }
  g.continental = qualifyContinental(g);

  const um = mv[u.id];
  // Siguiente paso: la historia de la temporada se resuelve UNA vez (aprobación e hinchada) antes de armar el resumen.
  const storyUser = resolveStory(g, u, um);
  const summary: SeasonSummary = {
    season: g.season,
    year: g.year,
    tier: u.tier,
    position: um?.position ?? 0,
    points: g.tables[u.tier][u.id]?.pts ?? 0,
    promoted: um?.promoted ?? false,
    relegated: um?.relegated ?? false,
    cup: g.cup.winner === u.id ? 'Campeón' : (g.cup.eliminated[u.id] ?? '—'),
    net: ledgerIncome(u.ledger) - ledgerExpense(u.ledger),
    ...(u.ledger.promoPrize ? { promoPrize: u.ledger.promoPrize } : {}),
    balance: u.balance,
    approval: u.approval,
  };
  // Siguiente paso: crónica de la temporada (texto plano). `extra`: oraciones sueltas a sumar, p. ej. la promesa del presidente.
  const promiseText = promiseUser
    ? [promiseUser.kept ? `El presidente cumplió su promesa pública: ${PROMISE_PHRASE[promiseUser.level]}.` : `La promesa pública del presidente (${PROMISE_PHRASE[promiseUser.level]}) quedó sin cumplir.`]
    : [];
  summary.chronicle = buildChronicle(g, summary, storyUser, promiseText);
  g.history.push(summary);
  updateSportingRival(g, mv);
  const awards = computeAwards(g, u.tier);
  g.closing = {
    step: 'STEP_1_VERDICT',
    season: g.season,
    movements: mv,
    verdict: {
      tier: u.tier,
      position: summary.position,
      points: summary.points,
      promoted: summary.promoted,
      relegated: summary.relegated,
      tvMerit: tvMeritUser,
      ...(promotionUser ? { promotion: promotionUser } : {}),
      recess: recessUser,
      ffp: ffpUser,
      ...(promiseUser ? { promise: promiseUser } : {}),
      ...(storyUser ? { story: storyUser } : {}),
    },
    expired: [],
    managerExpired: false,
    youth: [],
    awards,
    retiredIdols: [],
  };
  addNews(
    g,
    summary.position === 1
      ? `Fin de la temporada ${summary.season}: ¡${u.name} campeón de la ${TIERS[summary.tier].name} con ${summary.points} puntos!`
      : `Fin de la temporada ${summary.season}: ${u.name} terminó ${summary.position}° en la ${TIERS[summary.tier].name} con ${summary.points} puntos.`,
  );
  if (um?.relegated && u.tier === LOWEST_TIER) {
    g.gameOver = { reason: `Descendimos de la ${TIERS[LOWEST_TIER].name}: el club quedó desafiliado.`, season: g.season, week: g.week };
  }
}

/** Auditoría 5.3: ¿el DT del club se retira este cierre? Sorteo con sub-semilla (no mueve `g.rng`). */
export function managerRetires(g: Game, c: Club): boolean {
  const m = c.manager;
  if (m.interim || m.age < MANAGER_AGING.retireFrom) return false;
  if (m.age >= MANAGER_AGING.retireAlways) return true;
  return next(createRng(hashSeed(g.seed, g.season, 'dtRetire', c.id))) < (m.age - MANAGER_AGING.retireFrom + 1) * MANAGER_AGING.perYear;
}

/**
 * Repatria todas las cesiones antes de cualquier evolución: los salientes de cada club vuelven a su plantel y los
 * entrantes (`loanFrom`) a su club de origen. Así el resultado no depende del orden de `g.clubs`.
 */
function repatriateLoans(g: Game): void {
  const all = Object.values(g.clubs);
  for (const c of all) {
    for (const p of loansOut(c)) {
      p.loanTo = null;
      delete p.loanCover;
      c.squad.push(p);
    }
    if (c.loanedOut) c.loanedOut = [];
  }
  for (const c of all) {
    const stay: Player[] = [];
    for (const p of c.squad) {
      if (!p.loanFrom) {
        stay.push(p);
        continue;
      }
      const origin = g.clubs[p.loanFrom];
      p.loanFrom = null;
      p.loanShare = 1;
      if (origin) origin.squad.push(p);
    }
    c.squad = stay;
  }
}

/**
 * Paso 2 (plantel): evolución, retiros y vencimientos. Los cedidos se desarrollan afuera y vuelven; su contrato corre igual.
 * Dos pasadas: (1) todas las cesiones vuelven a su club; (2) evolución, retiros y contratos sobre los planteles completos,
 * en el orden natural de `g.clubs` y del plantel.
 */
function closingSquad(g: Game, auto: boolean): void {
  const cl = g.closing as ClosingState;
  repatriateLoans(g);
  for (const c of Object.values(g.clubs)) {
    if (c.isUser) idolSeasonEnd(g, c, cl.movements[c.id]);
    const keep: Player[] = [];
    for (const p of c.squad) {
      // Centro de entrenamiento: suma coaching de evolución (con tope); sin instalación queda igual que antes.
      developPlayer(g.rng, p, developmentCoachOf(c), c.stadium.academy);
      if (retires(g.rng, p)) {
        if (c.isUser && p.isIdol) noteRetiredIdol(g, p);
        continue;
      }
      p.years -= 1;
      // Auditoría A8: la renovación aceptada en plena temporada cambia el sueldo recién ahora (la temporada que viene).
      if (p.pendingWage !== undefined) {
        p.wage = p.pendingWage;
        delete p.pendingWage;
      }
      if (p.years <= 0) {
        if (c.isUser) {
          // El humano decide en este paso; en modo automático se van libres.
          if (!auto) {
            p.adaptLeft = 0;
            cl.expired.push(p);
          } else idolExitPenalty(g, p, 'libre');
          continue;
        }
        if (!aiRenewOrRelease(g, c, p)) continue;
      }
      if (p.adaptLeft > 0) p.adaptLeft = 0;
      p.seasonsAtClub++;
      keep.push(p);
    }
    c.squad = keep;
    const m = c.manager;
    m.age++;
    // El interino no tiene contrato que venza: sigue hasta que se elija DT en la pretemporada.
    if (m.interim) continue;
    // Robo de DT · «que se vaya a fin de temporada»: se va ahora y el club cobra su parte de la cláusula.
    if (c.isUser && m.leaving && leavingManagerExit(g)) continue;
    // Auditoría 5.3: un DT mayor se retira (chance creciente desde `retireFrom`, seguro desde `retireAlways`); sorteo aislado de `g.rng`.
    if (managerRetires(g, c)) {
      replaceManager(g, c, `se retiró por la edad (${m.age} años)`);
      continue;
    }
    m.years--;
    if (c.isUser) m.seasonsAtClub = (m.seasonsAtClub ?? 0) + 1;
    if (m.years <= 0) {
      if (c.isUser && !auto) cl.managerExpired = true;
      else if (c.isUser && g.soul.managerRenewBlocked) replaceManager(g, c, 'no quiso renovar: la relación con la directiva estaba rota');
      else {
        m.years = MANAGER.renewYears;
        if (c.isUser) repriceManagerWage(c, cl.movements[c.id]?.next ?? c.tier);
      }
    }
  }
  cl.step = 'STEP_2_SQUAD';
  // Modo automático: los homenajes a ídolos retirados se organizan solos.
  if (auto) for (const r of cl.retiredIdols ?? []) organizeTribute(g, r.playerId);
  if (cl.expired.length > 0) addNews(g, `Cierre: ${cl.expired.length} contratos vencidos para decidir (renovar o dejar libre).`);
  if (cl.managerExpired) addNews(g, `Cierre: venció el contrato del DT ${userClub(g).manager.name}.`);
}

/** Paso 3 (cantera): camada de 3–5 por club. La IA completa hasta 25; el humano promueve o descarta. */
function closingYouth(g: Game, auto: boolean): void {
  const cl = g.closing as ClosingState;
  const u = userClub(g);
  // Lo que quedó sin decidir en el Paso 2 (solo si se fuerza el modo automático): libres y DT renovado.
  if (auto) {
    cl.expired = [];
    if (cl.managerExpired) {
      if (g.soul.managerRenewBlocked) replaceManager(g, u, 'no quiso renovar: la relación con la directiva estaba rota');
      else {
        u.manager.years = MANAGER.renewYears;
        repriceManagerWage(u, cl.movements[u.id]?.next ?? u.tier);
      }
      cl.managerExpired = false;
    }
  }
  for (const c of Object.values(g.clubs)) {
    const n = int(g.rng, PLAYERS.youthIntake[0], PLAYERS.youthIntake[1]);
    if (c.isUser && !auto) {
      const base = c.squad.length;
      for (let i = 0; i < n; i++) c.squad.push(youthPlayer(g, c, neededPosition(c)));
      cl.youth.push(...c.squad.splice(base));
      continue;
    }
    for (let i = 0; i < n && c.squad.length < PLAYERS.maxSquad; i++) c.squad.push(youthPlayer(g, c, neededPosition(c)));
    ensureMinimumSquad(g, c);
  }
  cl.step = 'STEP_3_YOUTH';
  if (cl.youth.length > 0) addNews(g, `Cierre: llegaron ${cl.youth.length} juveniles de la cantera para promover o descartar.`);
}

/** Paso 4 (resumen): balance anual, cambio de división, administración, mercado IA, historial, trofeos y logros. */
function closingSummary(g: Game, auto: boolean): void {
  const cl = g.closing as ClosingState;
  const u = userClub(g);
  if (auto && cl.youth.length > 0) {
    // Modo automático: el DT sube a los de la cantera mientras el plantel no sea largo (a mano, siempre se puede subir).
    for (const p of cl.youth) if (u.squad.length < SQUAD.autoPromoteTo) u.squad.push(p);
    cl.youth = [];
  }
  const mv = cl.movements;
  const playedTier = u.tier;
  // Un DT que nunca tuvo el sueldo fijado (primer DT de la carrera, partida vieja) lo fija con la división jugada, antes de moverla.
  if (!u.manager.interim && u.manager.contractWage === undefined) repriceManagerWage(u);
  for (const c of Object.values(g.clubs)) {
    const m = mv[c.id];
    if (m) {
      c.parachute = m.relegated && m.next !== c.tier ? c.tier : null;
      c.tier = m.next;
    }
    if (m?.relegated) {
      applyRelegationClause(g, c.id);
      // Contrapeso del juego tardío: sueldos e indemnizaciones se llevan parte de la caja (descender nunca conviene).
      const bleed = relegationBleed(c.balance, c.tier);
      if (bleed > 0) {
        debit(c, 'relegationCost', bleed);
        if (c.isUser) addNews(g, `Descenso: sueldos, indemnizaciones y gastos se llevan ${fmtExact(bleed)} de la caja.`);
      }
      const cut = applyNamingRelegationCut(c);
      if (cut > 0 && c.isUser) addNews(g, `${c.naming?.name ?? 'El naming'} recorta ${fmtExact(cut)} por año por el descenso (cláusula del contrato).`);
    }
    for (const k of ['sponsor', 'naming'] as const) {
      const ct = c[k];
      if (!ct) continue;
      ct.yearsLeft--;
      if (ct.yearsLeft <= 0) c[k] = null;
      // Más opciones: el sponsor escalonado sube el monto del segundo año si se ascendió (o, en N1, se terminó arriba).
      else if (k === 'sponsor' && ct.kind === 'step2' && m && stepRaiseEarned(c.tier, m.promoted, m.position)) {
        const raise = roundMoney(ct.annual * ECONOMY.sponsorOffers.step2.raise);
        ct.annual += raise;
        if (c.isUser) addNews(g, `${ct.name} sube su aporte ${fmtExact(raise)} por año: el club cumplió.`);
      }
    }
    checkAdministration(g, c, true);
  }
  for (const t of TIER_LIST) g.divisions[t] = Object.values(g.clubs).filter((c) => c.tier === t).map((c) => c.id);
  // Contrapeso del juego tardío: los rivales IA del campeón que sigue en su división se refuerzan la temporada que viene.
  setRivalBoosts(g, Object.values(g.clubs).filter((c) => mv[c.id]?.position === 1 && !mv[c.id]?.promoted));
  coolSportingRival(g);
  settleExpiredResales(g); // «Vender con % de reventa»: tasa los acuerdos que cumplieron su plazo
  for (const c of Object.values(g.clubs)) {
    if (c.isUser) continue;
    aiBuild(g, c); // con el excedente que hoy se retira (mismas reglas y costos que el usuario)
    aiDividend(c);
    aiManageSquad(g, c);
  }
  // El humano completa el mínimo en la pretemporada (autocompletado de emergencia en la Sem 4).
  for (const c of Object.values(g.clubs)) if (auto || !c.isUser) ensureMinimumSquad(g, c);

  const um = mv[u.id];
  if (um?.promoted) addNews(g, `¡Ascenso! ${u.name} jugará en la ${TIERS[u.tier].name}.`);
  if (um?.relegated) addNews(g, `Descenso: ${u.name} jugará en la ${TIERS[u.tier].name}.`);
  u.wageBudget = Math.max(u.wageBudget, Math.round(weeklyWages(u) * CLOSING_RULES.wageBudgetRoom));
  recordSeason(g, playedTier, um);
  cl.step = 'STEP_4_SUMMARY';
}

function finishClosing(g: Game): void {
  g.closing = null;
  g.season++;
  g.year++;
  startSeason(g);
  // Si el club arranca la temporada con interino, vuelve la decisión del mercado de DTs.
  syncManagerSearch(g);
}

/** Bots y simulaciones headless: completa el cierre en curso con las decisiones automáticas. */
export function runClosingAuto(g: Game): void {
  let guard = 0;
  while (g.closing && !g.gameOver && guard++ < 8) advanceClosing(g, { auto: true });
}

/**
 * Avanza un paso del cierre. Idempotente: los efectos de cada paso se aplican una sola vez, al entrar,
 * y si hay decisiones pendientes (vencidos, DT o juveniles) no avanza ni cambia nada.
 */
export function advanceClosing(g: Game, opts: AdvanceOptions = {}): ActionResult {
  const cl = g.closing;
  if (!cl) return { ok: false, message: 'No hay un cierre de temporada en curso.' };
  if (g.gameOver) return { ok: false, message: 'La partida terminó.' };
  const auto = opts.auto === true;
  switch (cl.step) {
    case 'STEP_1_VERDICT':
      closingSquad(g, auto);
      return { ok: true, message: 'Paso 2: contratos vencidos y plantel.' };
    case 'STEP_2_SQUAD': {
      const pending = cl.expired.length + (cl.managerExpired ? 1 : 0);
      if (!auto && pending > 0)
        return { ok: false, message: `Faltan ${pending} decisiones de contrato${cl.managerExpired ? ' (incluye al DT)' : ''}: renovar o dejar libre.` };
      closingYouth(g, auto);
      return { ok: true, message: 'Paso 3: cantera.' };
    }
    case 'STEP_3_YOUTH':
      if (!auto && cl.youth.length > 0) return { ok: false, message: `Faltan decidir ${cl.youth.length} juveniles: promover o descartar.` };
      closingSummary(g, auto);
      return { ok: true, message: 'Paso 4: resumen de la temporada.' };
    case 'STEP_4_SUMMARY':
      finishClosing(g);
      return { ok: true, message: `Arranca la temporada ${g.season}.` };
  }
}

/** Compatibilidad: transición anual completa en modo automático (bots y tests headless). */
export function transition(g: Game): void {
  if (!g.closing) beginClosing(g, true);
  runClosingAuto(g);
}

/* ------------------------------------------------------------------ */
/* Pretemporada                                                        */
/* ------------------------------------------------------------------ */

/** Confirma precios y descuento: vende los abonos en el momento (una sola vez, en la Sem 1). */
export function confirmPricing(g: Game): ActionResult {
  const u = userClub(g);
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  if (g.preseason.pricingDone) return { ok: false, message: 'Los abonos de esta temporada ya se vendieron.' };
  if (g.week !== 1) return { ok: false, message: 'Los abonos se venden en la semana 1 de la pretemporada.' };
  const amount = sellSeasonTickets(u);
  g.preseason.pricingDone = true;
  return { ok: true, message: `Vendiste ${u.seasonTickets.toLocaleString('es-AR')} abonos: ${fmtExact(amount)} en caja.` };
}

export function confirmDirective(g: Game): ActionResult {
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  g.preseason.directiveDone = true;
  return { ok: true, message: `Directiva confirmada: ${userClub(g).directive}.` };
}

