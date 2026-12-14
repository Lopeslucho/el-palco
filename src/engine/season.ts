import { createRng, hashSeed, int, next, range, shuffle } from './rng';
import {
  AI,
  APPROVAL,
  CALENDAR,
  ECONOMY,
  FFP,
  LOANS,
  MANAGER,
  MANAGER_MARKET,
  PLAYERS,
  TIERS,
  TIER_LIST,
  LOWEST_TIER,
  tierMid,
  type Tier,
  PRICE_FAN_EFFECT,
  PRICE_PERCEPTION,
  PITCH,
} from './tiers.config';
import {
  CLUBS,
  type AiProfile,
  type Club,
  type Contract,
  type Decision,
  type Directive,
  type FfpVerdict,
  type Game,
  type Manager,
  type MatchResult,
  type Player,
  type SeasonSummary,
  type Style,
  type TableRow,
  type WeekReport,
  type WorkKind,
  type ClosingState,
  type PitchCare,
  type VenueKind,
} from './types';
import {
  clampDiscount,
  clampPrice,
  collectSeasonTickets,
  credit,
  classicAttendance,
  cupAttendance,
  debit,
  clubDebtCap,
  fanCeiling,
  leagueAttendance,
  ledgerCash,
  ledgerExpense,
  ledgerIncome,
  loanWeeklyPayment,
  matchIncome,
  namingOffer,
  severanceCost,
  sponsorOffers,
  stdCapacity,
  tvMerit,
  weeklyRecurring,
  worksQuote,
  pitchCareOf,
  pitchOf,
  pitchRecover,
  pitchWear,
  reseedQuote,
  forcedReseedCost,
  venueOf,
} from './economy';
import { aftermath, simulateMatch } from './match';
import {
  bestXI,
  developPlayer,
  makeManager,
  retires,
  standardSquad,
  capStartKeepers,
  weeklyWages,
  youthPlayer,
  neededPosition,
  loansOut,
} from './players';
import { applyRealCatalog, assignRealRivals, emptyRecords, emptySoul } from './migrate';
import { ffpSeasonNet, ffpVerdict } from './ffp';
import { playContinentalRound, qualifyContinental, startContinental } from './continental';
import { recordSeason } from './achievements';
import { aiDividend, aiManageSquad, aiPreseason, aiRenewOrRelease, ensureMinimumSquad } from './ai';
import {
  createRenewals,
  generateBid,
  generateLiquidationBids,
  activeWindowBudget,
  windowBudgetPending,
  applyWindowBudget,
  standardBudgetTier,
  improveContract,
  inWindow,
  resolveBid,
  resolveProposal,
  type ProposalStatus,
  resolveRenewal,
} from './transfers';
import { addDecision, addNews, addResult, clamp, club as getClub, fmtExact, fmtMoney, sortTable, standings, userClub } from './util';
import {
  confirmInterim,
  developmentCoach,
  getHirePreview,
  managerFireCost,
  managerSearchBlocker,
  managerWeekEnd,
  signFromMarket,
  syncManagerSearch,
  vacateUserManager,
} from './managerMarket';
import { finishUserMatch, injurySnapshot, liveFixture, startLiveMatchday, timelineSide } from './timeline';
import { wRef } from './valuation';
import { getLoanOutStatus, loanBlockMessage } from './loans';
import type { InitialManagerCandidate } from './initialManager';
import { maybeDilemma, resolveDilemma } from './dilemmas';
import { resolveExitSuggestion, suggestExit } from './pedidoDt';
import {
  afterClassic,
  checkGiantKilling,
  classicKind,
  classicMultiplier,
  computeAwards,
  contradictionPenalty,
  coolSportingRival,
  idolExitPenalty,
  idolLoanPenalty,
  idolMoraleDamping,
  idolSeasonEnd,
  maybePoaching,
  noteRetiredIdol,
  offerClassicBonus,
  organizeTribute,
  resolveClassicBonus,
  resolveManagerPick,
  resolvePoaching,
  soulWeekEnd,
  updateSportingRival,
} from './soul';

/* ------------------------------------------------------------------ */
/* Creación                                                            */
/* ------------------------------------------------------------------ */
export interface CareerOptions {
  seed: number;
  /** Club elegido (por defecto, uno de N6). */
  clubId?: string;
  /** Solo para tests: división inicial del usuario. */
  tier?: Tier;
  /** Solo para tests: OVR del plantel inicial del usuario. */
  squadOvr?: number;
  /** Solo para tests: hinchada inicial del usuario. */
  fanbase?: number;
  /** Solo para tests: caja inicial del usuario. */
  balance?: number;
  userInCup?: boolean;
  /** Identidad elegida por el usuario en la portada (solo textos y colores; no toca el azar ni la economía). */
  identity?: ClubCustomIdentity;
  /** Primer DT elegido en la portada (ver `getInitialManagerCandidates`). Sin campo: el Equilibrado por defecto. */
  initialManager?: InitialManagerCandidate;
}

/** Nombre, nombre corto, código y colores del club del usuario elegidos en la portada. */
export interface ClubCustomIdentity {
  clubName: string;
  /** Nombre para tablas y marcador (máx. 14 caracteres). */
  shortName: string;
  /** 2–3 letras para el escudo. */
  code: string;
  primaryColor: string;
  secondaryColor: string;
}

function emptyTables(): Record<Tier, Record<string, TableRow>> {
  return { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} };
}

function buildClub(g: Game, idx: number, tier: Tier, stature: number): Club {
  const id = CLUBS[idx];
  if (!id) throw new Error('club fuera de rango');
  const rep = 0.2 + 0.6 * stature;
  const comfort = clamp(0.3 + 0.4 * stature + range(g.rng, -0.05, 0.05), 0, 1);
  const fanbase = Math.round(fanCeiling(tier, rep, comfort));
  const capacity = Math.max(Math.round(stdCapacity(tier) * (0.8 + 0.5 * stature)), Math.round(fanbase * 1.2));
  const t = TIERS[tier];
  const teamOvr = t.ovrMin + (t.ovrMax - t.ovrMin) * (0.1 + 0.8 * stature) + range(g.rng, -1, 1);
  const c: Club = {
    id: id.id,
    name: id.name,
    short: id.short,
    primary: id.primary,
    secondary: id.secondary,
    crest: id.crest,
    stature,
    tier,
    isUser: false,
    squad: [],
    manager: makeManager(g.rng, tier),
    balance: Math.round(t.annualRevenue * ECONOMY.startBalanceShare),
    fanbase,
    reputation: rep,
    approval: APPROVAL.start + range(g.rng, -5, 5),
    boycottStreak: 0,
    worksApproval: 0,
    pricing: { p: ECONOMY.defaultPrice, d: ECONOMY.defaultDiscount },
    seasonTickets: 0,
    stadium: { capacity, comfort, academy: int(g.rng, 0, 2), works: [] },
    sponsor: null,
    naming: null,
    loans: [],
    directive: 'Equilibrado',
    transferBudget: 0,
    wageBudget: 0,
    adminWeeksLeft: null,
    parachute: null,
    rivalClubId: '',
    sportingRivalId: null,
    sportingRivalSince: null,
    sportingRivalApart: 0,
    ffpHistory: [],
    ffpRestrictionSeason: null,
    records: emptyRecords(),
    fatigue: 0,
    form: [],
    ledger: {},
    seasonNet: [],
    pointsDeduction: 0,
    contagionCooldown: 0,
    expectedRank: 10,
    stats: { promotions: 0, relegations: 0, titles: 0, cups: 0, contagions: 0, administrations: 0, underpaidCapped: 0 },
  };
  c.squad = standardSquad(g, tier, teamOvr);
  // Los dos juveniles iniciales van al mismo puesto (como siempre), pero se suman de a uno para no repetir nombres.
  const youthPos = neededPosition(c);
  for (let i = 0; i < 2; i++) c.squad.push(youthPlayer(g, c, youthPos));
  c.wageBudget = Math.round(weeklyWages(c) * ECONOMY.startWageBudgetAi);
  return c;
}

export function createCareer(opts: CareerOptions): Game {
  const g: Game = {
    version: 2,
    seed: opts.seed,
    rng: createRng(opts.seed),
    season: 1,
    year: CALENDAR.firstYear,
    week: 1,
    userId: '',
    clubs: {},
    divisions: { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
    fixtures: { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
    tables: emptyTables(),
    cup: { round: 0, alive: [], winner: null, eliminated: {} },
    playoffs: { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null },
    continental: [],
    decisions: [],
    news: [],
    history: [],
    lastReport: null,
    nextId: 1,
    gameOver: null,
    options: { userInCup: opts.userInCup ?? true },
    closing: null,
    preseason: { season: 1, sponsorDone: false, pricingDone: false, directiveDone: false },
    continentalCup: null,
    seasonHistory: [],
    trophies: [],
    achievements: {},
    soul: emptySoul(1),
  };
  const order = shuffle(g.rng, CLUBS.map((_, i) => i));
  order.forEach((idx, i) => {
    const tier = (1 + Math.floor(i / 20)) as Tier;
    const stature = ((i % 20) + next(g.rng)) / 20;
    const c = buildClub(g, idx, tier, 1 - stature);
    g.clubs[c.id] = c;
    g.divisions[tier].push(c.id);
  });
  const userTier = opts.tier ?? LOWEST_TIER;
  let uid = opts.clubId;
  if (!uid || !g.clubs[uid]) uid = g.divisions[userTier][Math.floor(g.divisions[userTier].length / 2)] as string;
  const u = getClub(g, uid);
  if (u.tier !== userTier) {
    const other = getClub(g, g.divisions[userTier][10] as string);
    g.divisions[u.tier] = g.divisions[u.tier].map((x) => (x === u.id ? other.id : x));
    g.divisions[userTier] = g.divisions[userTier].map((x) => (x === other.id ? u.id : x));
    other.tier = u.tier;
    u.tier = userTier;
  }
  u.isUser = true;
  g.userId = u.id;
  if (opts.identity) {
    const id = opts.identity;
    u.name = id.clubName.slice(0, 24);
    u.displayName = id.shortName.slice(0, 14);
    u.short = id.code.slice(0, 3);
    u.primary = id.primaryColor;
    u.secondary = id.secondaryColor;
    u.crest = { ...u.crest, primary: id.primaryColor, secondary: id.secondaryColor, initials: id.code.slice(0, 3) };
  }
  if (opts.squadOvr !== undefined) u.squad = standardSquad(g, u.tier, opts.squadOvr);
  else if (opts.tier !== undefined) u.squad = standardSquad(g, u.tier, tierMid(u.tier));
  capStartKeepers(u);
  if (opts.fanbase !== undefined) u.fanbase = opts.fanbase;
  u.stadium.capacity = Math.max(u.stadium.capacity, Math.round(u.fanbase * 1.3));
  u.balance = opts.balance ?? Math.round(TIERS[u.tier].annualRevenue * ECONOMY.startBalanceShare);
  u.approval = APPROVAL.start;
  u.manager.confidence = MANAGER.startConfidence;
  // Primer DT elegido: reemplaza al por defecto sin consumir el azar de la partida.
  if (opts.initialManager) u.manager = JSON.parse(JSON.stringify(opts.initialManager.manager)) as Manager;
  u.wageBudget = Math.round(weeklyWages(u) * ECONOMY.startWageBudgetUser);
  u.transferBudget = Math.round(Math.max(0, u.balance) * ECONOMY.startTransferShare);
  if (!g.options.userInCup) g.options.userInCup = false;
  assignAiProfiles(g);
  applyRealCatalog(g);
  assignRealRivals(g);
  startSeason(g);
  addNews(g, `Asumiste la presidencia de ${u.name}, en la ${TIERS[u.tier].name}.`);
  return g;
}

/**
 * Perfiles de riesgo de los dueños IA, determinísticos con el RNG de la partida:
 * en cada división, 20 % Agresivos, 60 % Equilibrados y 20 % Austeros.
 */
export function assignAiProfiles(g: Game): void {
  const P = AI.profiles;
  for (const t of TIER_LIST) {
    const ai = shuffle(g.rng, g.divisions[t].map((id) => getClub(g, id)).filter((c) => !c.isUser));
    const nAgg = Math.round(ai.length * P.Agresivo.share);
    const nAus = Math.round(ai.length * P.Austero.share);
    ai.forEach((c, i) => {
      const prof: AiProfile = i < nAgg ? 'Agresivo' : i < nAgg + nAus ? 'Austero' : 'Equilibrado';
      c.aiProfile = prof;
    });
  }
}

/* ------------------------------------------------------------------ */
/* Temporada                                                           */
/* ------------------------------------------------------------------ */
function roundRobin(ids: string[]): [string, string][][] {
  const n = ids.length;
  const arr = [...ids];
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i] as string;
      const b = arr[n - 1 - i] as string;
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop() as string);
  }
  return [...rounds, ...rounds.map((rd) => rd.map(([h, a]) => [a, h] as [string, string]))];
}

function expectedPoints(rank: number, home: boolean): number {
  return APPROVAL.expectedPtsMean + (10.5 - rank) * APPROVAL.expectedPtsPerRank + (home ? APPROVAL.expectedPtsHome : -APPROVAL.expectedPtsHome);
}

export function startSeason(g: Game): void {
  g.week = 1;
  g.tables = emptyTables();
  for (const t of TIER_LIST) {
    g.fixtures[t] = roundRobin(shuffle(g.rng, [...g.divisions[t]]));
    for (const id of g.divisions[t]) {
      const c = getClub(g, id);
      g.tables[t][id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: -c.pointsDeduction };
      if (c.pointsDeduction > 0 && c.isUser) addNews(g, `Arrancamos con ${c.pointsDeduction} puntos menos por sanción.`);
      c.pointsDeduction = 0;
    }
    const byWage = [...g.divisions[t]].sort((a, b) => weeklyWages(getClub(g, b)) - weeklyWages(getClub(g, a)));
    byWage.forEach((id, i) => (getClub(g, id).expectedRank = i + 1));
    g.playoffs[t] = null;
  }
  const entrants = Object.keys(g.clubs).filter((id) => g.options.userInCup || id !== g.userId);
  g.cup = { round: 0, alive: entrants, winner: null, eliminated: {} };
  for (const c of Object.values(g.clubs)) {
    c.ledger = {};
    c.seasonTickets = 0;
    c.worksApproval = 0;
    c.form = [];
    c.fatigue = 0;
    for (const p of c.squad) {
      p.apps = 0;
      p.goals = 0;
    }
    if (c.isUser) {
      g.preseason = { season: g.season, sponsorDone: c.sponsor !== null, pricingDone: false, directiveDone: false };
      userPreseason(g, c);
    } else aiPreseason(g, c);
  }
  startContinental(g);
}

/** Duración y condición de un contrato de sponsor o de naming, sin repetir el monto anual (va aparte). */
export function contractTerms(o: Contract): string {
  if (o.kind === 'naming') return `Contrato por ${o.yearsLeft} años.`;
  if (o.kind === 'high1') return `Contrato por ${o.yearsLeft} año: se renegocia el año que viene.`;
  if (o.kind === 'fixed3') return `Contrato fijo por ${o.yearsLeft} años, pase lo que pase.`;
  return `Contrato por ${o.yearsLeft} años, con premio por objetivo.`;
}

function userPreseason(g: Game, c: Club): void {
  if (!c.sponsor) {
    const offers = sponsorOffers(g.rng, c, c.expectedRank);
    addDecision(g, {
      kind: 'sponsor',
      offers,
      title: 'Elegí el sponsor principal',
      body: `Hay tres propuestas para la camiseta de ${g.year}/${String(g.year + 1).slice(2)}.`,
      options: offers.map((o, i) => ({
        id: String(i),
        label: o.name,
        // Primero el monto (la tarjeta lo muestra aparte) y después la condición, en una frase sin montos repetidos.
        consequence: `${fmtExact(o.annual)} por año. ${contractTerms(o)}`,
      })),
      defaultOption: '1',
      expires: 1,
    });
  }
  if (!c.naming && TIERS[c.tier].namingEnabled) {
    const offer = namingOffer(g.rng, c);
    if (offer)
      addDecision(g, {
        kind: 'naming',
        offer,
        title: 'Naming del estadio',
        body: `${offer.name} quiere ponerle nombre al estadio.`,
        options: [
          { id: 'accept', label: 'Aceptar', consequence: `${fmtExact(offer.annual)} por año. ${contractTerms(offer)}` },
          { id: 'reject', label: 'Rechazar', consequence: 'El estadio conserva su nombre. Vuelve a ofrecerse la próxima temporada.' },
        ],
        defaultOption: 'accept',
        expires: 4,
      });
  }
  c.transferBudget = Math.min(c.transferBudget, Math.max(0, c.balance));
}

/* ------------------------------------------------------------------ */
/* Partidos                                                            */
/* ------------------------------------------------------------------ */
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
  if (home) {
    const p = c.pricing.p;
    delta += p > 1 ? -(p - 1) * APPROVAL.priceAboveK : (1 - p) * APPROVAL.priceBelowK;
  }
  c.approval = clamp(c.approval + delta, 0, 100);
  const dConf = MANAGER.confidenceK * 0.5 * (pts - exp);
  c.manager.confidence = clamp(c.manager.confidence + (dConf < 0 ? dConf * (c.manager.patience ?? 1) : dConf), 0, 100);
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

function playLeague(g: Game, report: WeekReport): void {
  const md = g.week - CALENDAR.leagueStart;
  const live = startLiveMatchday(g, md + 1);
  for (const t of TIER_LIST) {
    const pairs = g.fixtures[t][md] ?? [];
    for (const [h, a] of pairs) {
      const home = getClub(g, h);
      const away = getClub(g, a);
      const { result, homeXI, awayXI } = simulateMatch(g, home, away, { comp: 'Liga', round: `Fecha ${md + 1}`, neutral: false, knockout: false });
      const classic = classicKind(g, h, a);
      const inc = matchIncome(home, classic ? classicAttendance(home) : leagueAttendance(home));
      credit(home, 'gate', inc.gate);
      credit(home, 'hospitality', inc.hospitality);
      result.attendance = inc.attendance;
      recordTable(g, t, h, a, result.hg, result.ag);
      const before = home.isUser || away.isUser ? injurySnapshot(homeXI, awayXI) : null;
      const homeScorers = aftermath(g, home, homeXI, result.hg, result.ag, 'Liga', home);
      const awayScorers = aftermath(g, away, awayXI, result.ag, result.hg, 'Liga', home);
      pitchWear(home);
      if (before) result.events = finishUserMatch(g, result, timelineSide(home, homeXI, homeScorers, before), timelineSide(away, awayXI, awayScorers, before));
      leagueEffects(g, home, result.hg, result.ag, true, a);
      leagueEffects(g, away, result.ag, result.hg, false, h);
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
  }
  const before = h.isUser || a.isUser ? injurySnapshot(homeXI, awayXI) : null;
  const venue = neutral ? null : h;
  const homeScorers = aftermath(g, h, homeXI, result.hg, result.ag, comp, venue);
  const awayScorers = aftermath(g, a, awayXI, result.ag, result.hg, comp, venue);
  if (venue) pitchWear(venue);
  if (before) result.events = finishUserMatch(g, result, timelineSide(h, homeXI, homeScorers, before), timelineSide(a, awayXI, awayScorers, before));
  if (h.isUser || a.isUser) {
    const pens = result.pens ? ` (penales ${result.pens.home}–${result.pens.away})` : '';
    const won = result.winner === g.userId;
    const outcome = won ? (round.startsWith('Final') ? 'Ganamos la final.' : 'Avanzamos.') : 'Quedamos eliminados.';
    addNews(g, `${comp === 'Copa' ? 'Copa Nacional · ' : ''}${round}: ${h.name} ${result.hg}–${result.ag} ${a.name}${pens}. ${outcome}`);
    if (comp === 'Copa' && classicKind(g, h.id, a.id)) afterClassic(g, h.isUser ? a.id : h.id, won, false, true);
  }
  return result;
}

const CUP_ROUNDS = ['Primera ronda', 'Segunda ronda', 'Tercera ronda', 'Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'];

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
  const xi = bestXI(c);
  const xiIds = new Set(xi.map((x) => x.player?.id));
  const M = PLAYERS.morale;
  const last = c.form.slice(-5);
  const formPts = last.length ? last.reduce((s, r) => s + (r === 'G' ? 3 : r === 'E' ? 1 : 0), 0) / last.length : 1.37;
  const formAdj = clamp((formPts - 1.37) * M.formK, -8, 8);
  // Ídolos en el plantel: en las malas rachas amortiguan las caídas de moral colectiva.
  const damp = formAdj < 0 ? idolMoraleDamping(c) : 1;
  for (const p of c.squad) {
    if (p.injury > 0) p.injury--;
    const starter = xiIds.has(p.id);
    let target = M.base + (c.manager.M - 50) / 10 + formAdj + (starter ? M.starter : p.injury > 0 ? 0 : M.unused);
    if (p.wantsOut) target += M.wantsOut;
    if (starter && !p.loanFrom && p.wage < M.underpaidRatio * wRef(p.ovr)) {
      if (!p.underpaid) c.stats.underpaidCapped++;
      p.underpaid = true;
      p.noRenew = true;
    }
    if (p.underpaid) target = Math.min(target, M.underpaidCap) + M.underpaidPull;
    const drift = M.drift * (target - p.morale);
    p.morale = clamp(p.morale + (drift < 0 ? drift * damp : drift), 0, 100);
    if (p.underpaid) p.morale = Math.min(p.morale, M.underpaidCap);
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
}

function progressWorks(g: Game, c: Club): void {
  for (const w of c.stadium.works) w.weeksLeft--;
  const done = c.stadium.works.filter((w) => w.weeksLeft <= 0);
  c.stadium.works = c.stadium.works.filter((w) => w.weeksLeft > 0);
  for (const w of done) {
    if (w.kind === 'capacity') c.stadium.capacity += w.amount;
    else if (w.kind === 'comfort') c.stadium.comfort = Math.min(1, c.stadium.comfort + w.amount);
    else if (w.kind === 'catering' || w.kind === 'shop') {
      const v = venueOf(c, w.kind);
      c.stadium[w.kind] = { level: v.level + 1, opex: v.opex + (w.opex ?? 0) };
    } else c.stadium.academy += 1;
    const gain = Math.min(APPROVAL.worksGain, APPROVAL.worksCapPerSeason - c.worksApproval);
    if (gain > 0) {
      c.approval = clamp(c.approval + gain, 0, 100);
      c.worksApproval += gain;
    }
    if (c.isUser) addNews(g, `Terminó la obra: ${WORK_NAMES[w.kind]}.`);
  }
}

const WORK_NAMES: Record<WorkKind, string> = {
  capacity: 'ampliación de tribunas',
  comfort: 'comodidad y palcos',
  academy: 'cantera',
  catering: 'gastronomía',
  shop: 'tienda',
};

function checkAdministration(g: Game, c: Club, inRecess: boolean): void {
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

function autoResolve(g: Game, filter: (d: Decision) => boolean): void {
  const due = g.decisions.filter(filter);
  for (const d of due) addNews(g, resolveDecision(g, d.id, d.defaultOption));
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
  if (inWindow(w)) generateBid(g, u);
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
  autoResolve(g, (d) => d.expires <= g.week && (d.kind === 'sponsor' || d.kind === 'classicBonus'));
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
    weeklyRecurring(c, w);
    pitchUpkeep(g, c); // tras los partidos de la semana: el piso se mira antes de recuperar
    pitchRecover(c);
    progressWorks(g, c);
    weeklyPlayers(g, c);
    if (c.manager.confidence < MANAGER.resignBelow) replaceManager(g, c, 'renunció: no tenía más confianza', true);
  }
  soulWeekEnd(g);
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
      maybeDilemma(g);
      maybePoaching(g);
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
export function convergeFanbase(fanbase: number, ceiling: number, nextTier: Tier, tier: Tier, p = 1): number {
  const base = nextTier < tier ? ECONOMY.fanConvergencePromoted : nextTier > tier ? ECONOMY.fanConvergenceRelegated : ECONOMY.fanConvergence;
  const view = (PRICE_PERCEPTION.find((x) => p <= x.max) ?? PRICE_PERCEPTION[PRICE_PERCEPTION.length - 1]).label;
  const k = ceiling >= fanbase ? PRICE_FAN_EFFECT.growth[view] : PRICE_FAN_EFFECT.decline[view];
  const rate = Math.min(1, base * k);
  return Math.round(fanbase + rate * (ceiling - fanbase));
}

/* ------------------------------------------------------------------ */
/* Cierre de temporada: máquina de 4 pasos                             */
/* ------------------------------------------------------------------ */

/** Venta de abonos (una vez por temporada) y efecto del descuento en la aprobación. */
function sellSeasonTickets(c: Club): number {
  const amount = collectSeasonTickets(c);
  c.approval = clamp(c.approval + c.pricing.d * APPROVAL.discountK, 0, 100);
  return amount;
}

/** Autocompletado de emergencia al cerrar una ventana: menos de 16 jugadores o sin arquero. */
function emergencySquad(g: Game, u: Club): void {
  const own = u.squad.filter((p) => !p.loanFrom);
  if (u.squad.length >= PLAYERS.minSquad && own.some((p) => p.pos === 'POR')) return;
  const before = u.squad.length;
  ensureMinimumSquad(g, u);
  addNews(g, `Autocompletado de emergencia: se sumaron ${u.squad.length - before} jugadores libres para llegar al mínimo de ${PLAYERS.minSquad} con arquero.`);
}

/** Paso 1 (veredicto): premios TV, receso, aprobación, hinchada, DT, FFP y cláusula de descenso. */
function beginClosing(g: Game, auto: boolean): void {
  const u = userClub(g);
  if (auto) autoResolve(g, () => true);
  else {
    autoResolve(g, (d) => d.kind !== 'renewal');
    // Las renovaciones pendientes pasan al Paso 2, con el contrato ya vencido.
    g.decisions = g.decisions.filter((d) => d.kind !== 'renewal');
  }
  const mv = movements(g);
  let tvMeritUser = 0;
  let recessUser = 0;
  let ffpUser: FfpVerdict | null = null;

  for (const c of Object.values(g.clubs)) {
    const m = mv[c.id];
    if (!m) continue;
    const merit = tvMerit(c.tier, m.position);
    credit(c, 'tvMerit', merit);
    if (c.sponsor?.kind === 'objective' && c.sponsor.target !== null && m.position <= c.sponsor.target) credit(c, 'sponsor', c.sponsor.bonus);
    const cashBefore = ledgerCash(c.ledger);
    weeklyRecurring(c, CALENDAR.playoffFinal + 1, CALENDAR.recessWeeks);
    // Receso: el césped se recupera y los lesionados siguen curándose esas 8 semanas.
    pitchRecover(c, CALENDAR.recessWeeks);
    for (const p of c.squad) p.injury = Math.max(0, p.injury - CALENDAR.recessWeeks);
    if (c.isUser) {
      tvMeritUser = merit;
      // Movimiento de caja del receso: cuotas completas de los préstamos incluidas (capital e intereses).
      recessUser = ledgerCash(c.ledger) - cashBefore;
    }
    let a = c.approval + APPROVAL.positionK * (c.expectedRank - m.position);
    if (m.promoted) a += APPROVAL.promotion;
    if (m.relegated) a += APPROVAL.relegation;
    if (m.position === 1) a += APPROVAL.title;
    c.approval = clamp(APPROVAL.memory * clamp(a, 0, 100) + (1 - APPROVAL.memory) * APPROVAL.neutral, 0, 100);
    const R = ECONOMY.reputation;
    const repTarget = clamp(
      0.5 + (R.positionSpan * (10.5 - m.position)) / 9.5 + R.overK * (c.expectedRank - m.position) + (m.promoted ? R.promotion : 0) - (m.relegated ? R.promotion : 0),
      0,
      1,
    );
    c.reputation = clamp(c.reputation + R.speed * (repTarget - c.reputation), 0, 1);
    c.fanbase = convergeFanbase(c.fanbase, fanCeiling(m.next, c.reputation, c.stadium.comfort), m.next, c.tier, c.pricing.p);
    const dt = c.manager;
    dt.confidence = clamp(dt.confidence + (c.expectedRank - m.position) * MANAGER.seasonConfidenceK + (m.promoted ? MANAGER.promotionConfidence : 0) - (m.relegated ? MANAGER.relegationConfidence : 0), 0, 100);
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
    // Resultado de la temporada: sin el capital de préstamos (recibido o devuelto), que es financiación.
    const net = ledgerIncome(c.ledger) - ledgerExpense(c.ledger);
    c.seasonNet.push(net);
    if (c.seasonNet.length > FFP.window) c.seasonNet.shift();
    const v = applyFfp(g, c);
    if (c.isUser) ffpUser = v;
  }
  g.continental = qualifyContinental(g);

  const um = mv[u.id];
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
    balance: u.balance,
    approval: u.approval,
  };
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
      recess: recessUser,
      ffp: ffpUser,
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
      developPlayer(g.rng, p, developmentCoach(c.manager), c.stadium.academy);
      if (retires(g.rng, p)) {
        if (c.isUser && p.isIdol) noteRetiredIdol(g, p);
        continue;
      }
      p.years -= 1;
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
    m.years--;
    if (c.isUser) m.seasonsAtClub = (m.seasonsAtClub ?? 0) + 1;
    if (m.years <= 0) {
      if (c.isUser && !auto) cl.managerExpired = true;
      else if (c.isUser && g.soul.managerRenewBlocked) replaceManager(g, c, 'no quiso renovar: la relación con la directiva estaba rota');
      else m.years = MANAGER.renewYears;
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
      else u.manager.years = MANAGER.renewYears;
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
    for (const p of cl.youth) if (u.squad.length < PLAYERS.maxSquad) u.squad.push(p);
    cl.youth = [];
  }
  const mv = cl.movements;
  const playedTier = u.tier;
  for (const c of Object.values(g.clubs)) {
    const m = mv[c.id];
    if (m) {
      c.parachute = m.relegated && m.next !== c.tier ? c.tier : null;
      c.tier = m.next;
    }
    for (const k of ['sponsor', 'naming'] as const) {
      const ct = c[k];
      if (!ct) continue;
      ct.yearsLeft--;
      if (ct.yearsLeft <= 0) c[k] = null;
    }
    checkAdministration(g, c, true);
  }
  for (const t of TIER_LIST) g.divisions[t] = Object.values(g.clubs).filter((c) => c.tier === t).map((c) => c.id);
  coolSportingRival(g);
  for (const c of Object.values(g.clubs)) {
    if (c.isUser) continue;
    aiDividend(c);
    aiManageSquad(g, c);
  }
  // El humano completa el mínimo en la pretemporada (autocompletado de emergencia en la Sem 4).
  for (const c of Object.values(g.clubs)) if (auto || !c.isUser) ensureMinimumSquad(g, c);

  const um = mv[u.id];
  if (um?.promoted) addNews(g, `¡Ascenso! ${u.name} jugará en la ${TIERS[u.tier].name}.`);
  if (um?.relegated) addNews(g, `Descenso: ${u.name} jugará en la ${TIERS[u.tier].name}.`);
  u.wageBudget = Math.max(u.wageBudget, Math.round(weeklyWages(u) * 1.05));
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
function runClosingAuto(g: Game): void {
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
  return { ok: true, message: `Vendiste ${u.seasonTickets.toLocaleString('es-AR')} abonos: ${fmtMoney(amount)} en caja.` };
}

export function confirmDirective(g: Game): ActionResult {
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  g.preseason.directiveDone = true;
  return { ok: true, message: `Directiva confirmada: ${userClub(g).directive}.` };
}

export type SkipStop = 'budget' | 'proposal' | 'bid' | 'admin' | 'manager' | 'closing' | 'gameOver' | null;

/**
 * Avanza la pretemporada hasta la fecha 1. Se detiene (sin avanzar más) si hay pedidos del DT,
 * ofertas entrantes, una alerta de administración o la elección obligatoria del DT.
 */
export function skipToMatchday1(g: Game): { reports: WeekReport[]; stoppedBy: SkipStop } {
  const reports: WeekReport[] = [];
  const u = userClub(g);
  const blocker = (): SkipStop =>
    g.gameOver
      ? 'gameOver'
      : g.closing
        ? 'closing'
        : windowBudgetPending(g)
          ? 'budget'
          : g.decisions.some((d) => d.kind === 'proposal')
          ? 'proposal'
          : g.decisions.some((d) => d.kind === 'bid')
            ? 'bid'
            : u.adminWeeksLeft !== null
              ? 'admin'
              : managerSearchBlocker(g)
                ? 'manager'
                : null;
  let stop = blocker();
  while (stop === null && g.week < CALENDAR.leagueStart) {
    reports.push(advanceWeek(g));
    stop = blocker();
  }
  return { reports, stoppedBy: stop };
}

/* ------------------------------------------------------------------ */
/* Acciones del presidente                                             */
/* ------------------------------------------------------------------ */
export type ActionResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Resultado de resolver una decisión. `closed`: ya no está en `g.decisions`. `blocked`: solo los pedidos del DT
 * (aprobar o contraofertar falló por una restricción recuperable: el pedido SIGUE en `g.decisions`, idéntico, y
 * `message` dice por qué). `renegotiating`: rechazaron la contraoferta y el pedido sigue con la ronda siguiente.
 */
export interface DecisionOutcome {
  message: string;
  status: ProposalStatus;
}

export function resolveDecisionOutcome(g: Game, id: number, option: string): DecisionOutcome {
  const i = g.decisions.findIndex((d) => d.id === id);
  if (i < 0) return { message: 'La decisión ya no está.', status: 'closed' };
  const d = g.decisions[i] as Decision;
  // Los pedidos del DT se quitan solo si la operación se cierra (o se veta, vence o se rompe la negociación).
  if (d.kind === 'proposal') return resolveProposal(g, d, option);
  g.decisions.splice(i, 1);
  return { message: resolveClosing(g, d, option), status: 'closed' };
}

/**
 * Resuelve una decisión y devuelve el mensaje. Para saber si se cerró, mirar si `id` sigue en `g.decisions`
 * (un pedido del DT que no se pudo concretar queda ahí), o usar `resolveDecisionOutcome`.
 */
export function resolveDecision(g: Game, id: number, option: string): string {
  return resolveDecisionOutcome(g, id, option).message;
}

function resolveClosing(g: Game, d: Exclude<Decision, { kind: 'proposal' }>, option: string): string {
  const u = userClub(g);
  switch (d.kind) {
    case 'sponsor': {
      const o = d.offers[Number(option)] ?? d.offers[1];
      if (!o) return 'Sin sponsor.';
      u.sponsor = { ...o };
      g.preseason.sponsorDone = true;
      return `Firmaste con ${o.name}: ${fmtExact(o.annual)} por año.`;
    }
    case 'naming':
      if (option === 'accept') {
        u.naming = { ...d.offer };
        return `El estadio lleva el nombre de ${d.offer.name}.`;
      }
      return 'Rechazaste el naming del estadio.';
    case 'bid':
      return resolveBid(g, d, option);
    case 'renewal':
      return resolveRenewal(g, d, option);
    case 'dilemma':
      return resolveDilemma(g, d, option);
    case 'classicBonus':
      return resolveClassicBonus(g, d, option);
    case 'poaching':
      return resolvePoaching(g, d, option);
    case 'managerPick':
      return resolveManagerPick(g, d, option);
    case 'exitSuggestion':
      return resolveExitSuggestion(g, d, option);
  }
}

export function setPricing(g: Game, p: number, d?: number): ActionResult {
  const u = userClub(g);
  // Precio congelado: una vez vendidos los abonos, entrada y descuento quedan fijos hasta la próxima pretemporada.
  if (g.preseason.pricingDone) return { ok: false, message: 'Los precios quedan fijos hasta la próxima pretemporada.' };
  u.pricing.p = clampPrice(p);
  if (d !== undefined) {
    if (g.week !== 1) return { ok: false, message: 'El descuento de abonos solo se define en la pretemporada, antes de la semana 1.' };
    if (g.preseason.pricingDone) return { ok: false, message: 'Los abonos de esta temporada ya se vendieron.' };
    u.pricing.d = clampDiscount(d);
  }
  return { ok: true, message: 'Precios actualizados.' };
}

export function setDirective(g: Game, directive: Directive): ActionResult {
  const u = userClub(g);
  if (directive === 'Ganar Ya' && u.manager.confidence < MANAGER.ganarYaMin)
    return { ok: false, message: `Ganar Ya requiere confianza del DT de ${MANAGER.ganarYaMin} o más.` };
  u.directive = directive;
  return { ok: true, message: `Directiva: ${directive}.` };
}

export function setBudgets(g: Game, transfer: number, wageWeekly: number): ActionResult {
  const u = userClub(g);
  // Con presupuesto de ventana (4 escalones) el techo de traspasos lo fija el escalón; acá solo se edita la masa salarial.
  if (!u.windowBudget) u.transferBudget = Math.max(0, Math.round(transfer));
  u.wageBudget = Math.max(0, Math.round(wageWeekly));
  return { ok: true, message: 'Presupuestos actualizados.' };
}

export function courseCost(c: Club): number {
  return TIERS[c.tier].annualRevenue * ECONOMY.managerCourseCost;
}

/** Por qué no se puede mandar al DT a capacitación ahora (null = se puede). */
export function courseBlocker(g: Game): string | null {
  const m = userClub(g).manager;
  if (g.closing) return 'Primero terminá el cierre de temporada.';
  if (m.interim) return 'El interino no hace cursos: primero elegí DT.';
  if (m.course) return `${m.name} ya está en capacitación.`;
  if (m.lastCourseSeason === g.season) return 'El DT ya hizo un curso esta temporada.';
  return null;
}

/**
 * Capacitación diferida: se paga al inscribirlo y termina en 1–2 semanas (sub-semilla: no mueve `g.rng`).
 * Una activa a la vez y una por temporada. Si el DT se va antes de terminarla, se pierde la inversión.
 */
export function sendManagerToCourse(g: Game): ActionResult {
  const u = userClub(g);
  const m = u.manager;
  const blocked = courseBlocker(g);
  if (blocked) return { ok: false, message: blocked };
  const cost = courseCost(u);
  debit(u, 'course', cost);
  m.lastCourseSeason = g.season;
  // La mejora se sortea al inscribirlo con el RNG de la partida (las mismas tiradas que el curso instantáneo de
  // antes, así la secuencia no cambia) y se aplica al completarlo. La duración sale de una sub-semilla.
  const [a, b] = MANAGER.courseGain;
  const gain = { C: int(g.rng, a, b), M: int(g.rng, a, b), S: int(g.rng, a, b) };
  const [w1, w2] = MANAGER_MARKET.course.weeks;
  const weeks = int(createRng(hashSeed(g.seed, g.season, g.week, 'curso-dt-semanas', m.name)), w1, w2);
  m.course = { season: g.season, weeksLeft: weeks, cost, gain };
  return { ok: true, message: `${m.name} empieza la capacitación (${fmtExact(cost)}): termina en ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}.` };
}

export function requestStyleChange(g: Game, style: Style): ActionResult {
  const u = userClub(g);
  const m = u.manager;
  if (m.style === style) return { ok: false, message: `Ya juega ${style}.` };
  m.style = style;
  m.confidence = clamp(m.confidence + MANAGER.styleChangeConfidence, 0, 100);
  m.styleAdaptLeft = MANAGER.styleAdaptMatches;
  return { ok: true, message: `Nuevo estilo: ${style}. Seis partidos de adaptación.` };
}

export function startWorks(g: Game, kind: WorkKind): ActionResult {
  const u = userClub(g);
  if (u.stadium.works.some((w) => w.kind === kind)) return { ok: false, message: 'Ya hay una obra de ese tipo en curso.' };
  const q = worksQuote(u, kind);
  if (!q.available) return { ok: false, message: 'No se puede mejorar más.' };
  if (u.balance - q.cost < -clubDebtCap(u) * ECONOMY.spendFloorShare) return { ok: false, message: 'No alcanza la caja para esa obra.' };
  debit(u, 'works', q.cost);
  u.stadium.works.push({ kind, weeksLeft: q.weeks, cost: q.cost, amount: q.amount, ...(q.opex !== undefined ? { opex: q.opex } : {}) });
  return { ok: true, message: `Obra iniciada: ${WORK_NAMES[kind]} (${q.weeks} semanas).` };
}

/** Cuidado del césped: cambia el costo semanal de mantenimiento y la recuperación semanal del campo. */
export function setPitchCare(g: Game, care: PitchCare): ActionResult {
  const u = userClub(g);
  if (pitchCareOf(u) === care) return { ok: false, message: 'Ya es el cuidado actual.' };
  u.stadium.pitchCare = care;
  return { ok: true, message: `Cuidado del césped: ${PITCH_CARE_NAMES[care]}.` };
}

/** Resiembra: pago único que levanta el estado del campo. */
export function reseedPitch(g: Game): ActionResult {
  const u = userClub(g);
  const q = reseedQuote(u);
  if (!q.available) return { ok: false, message: 'El césped ya está en muy buen estado.' };
  if (u.balance - q.cost < -clubDebtCap(u) * ECONOMY.spendFloorShare) return { ok: false, message: 'No alcanza la caja para resembrar.' };
  debit(u, 'works', q.cost);
  u.stadium.pitch = q.after;
  return { ok: true, message: 'Césped resembrado.' };
}

/**
 * Césped en el piso: la liga obliga a resembrar a `forcedReseedMult` veces el precio (cualquier club; la IA con
 * cuidado estándar nunca llega). Y un aviso único al usuario cuando baja de `warnBelow`.
 */
function pitchUpkeep(g: Game, c: Club): void {
  if (pitchOf(c) <= PITCH.min + 1e-9) {
    const cost = forcedReseedCost(c);
    debit(c, 'works', cost);
    c.stadium.pitch = Math.min(PITCH.reseed.cap, pitchOf(c) + PITCH.reseed.gain);
    if (c.isUser) addNews(g, `La liga obligó a resembrar el césped (estaba en ${Math.round(PITCH.min * 100)} %): ${fmtExact(cost)}.`);
  }
  const low = pitchOf(c) < PITCH.warnBelow;
  if (low && !c.stadium.pitchLow && c.isUser)
    addNews(g, `El césped bajó del ${Math.round(PITCH.warnBelow * 100)} %. Si llega al ${Math.round(PITCH.min * 100)} %, la liga obliga a resembrar por ${fmtExact(forcedReseedCost(c))}.`);
  if (low) c.stadium.pitchLow = true;
  else delete c.stadium.pitchLow;
}

/** Cierra la gastronomía o la tienda: vuelve al nivel base y deja de pagar su gasto semanal. Sin reintegro. */
export function closeVenue(g: Game, kind: VenueKind): ActionResult {
  const u = userClub(g);
  if (venueOf(u, kind).level <= 0) return { ok: false, message: 'No hay nada que cerrar.' };
  if (u.stadium.works.some((w) => w.kind === kind)) return { ok: false, message: 'Hay una obra en curso.' };
  u.stadium[kind] = { level: 0, opex: 0 };
  return { ok: true, message: `Cerraste la ${WORK_NAMES[kind]}: vuelve al nivel base.` };
}

export const PITCH_CARE_NAMES: Record<PitchCare, string> = { reducido: 'reducido', estandar: 'estándar', intensivo: 'intensivo' };

export function takeLoan(g: Game, amount: number): ActionResult {
  const u = userClub(g);
  if (!TIERS[u.tier].bankLoans) return { ok: false, message: `Los bancos prestan desde la ${TIERS[4].name}.` };
  const max = TIERS[u.tier].annualRevenue * ECONOMY.loanMaxRatio - u.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
  const principal = Math.min(amount, max);
  if (principal <= 0) return { ok: false, message: 'El banco no presta más.' };
  const weekly = loanWeeklyPayment(principal);
  u.loans.push({ principal, weekly, weeksLeft: ECONOMY.loanWeeks });
  // El capital recibido es financiación: entra en la caja, no en los ingresos ni en el FFP.
  credit(u, 'loanIn', principal);
  return { ok: true, message: `Préstamo de ${fmtMoney(principal)}: ${fmtMoney(weekly)} por semana durante 2 años.` };
}

export function releasePlayer(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, message: 'El jugador no está en el plantel.' };
  if (p.loanFrom) return { ok: false, message: 'Es un cedido: vuelve solo a fin de temporada.' };
  if (u.squad.length <= PLAYERS.minSquad) return { ok: false, message: `El plantel no puede bajar de ${PLAYERS.minSquad}.` };
  const cost = severanceCost(p, g.week);
  debit(u, 'severance', cost);
  idolExitPenalty(g, p, 'libre');
  u.squad.splice(u.squad.indexOf(p), 1);
  return { ok: true, message: `Rescindiste a ${p.name}: ${fmtExact(cost)}.` };
}

/** Cesiones salientes en curso del club. */
export function loanOutCount(c: Club): number {
  return loansOut(c).length;
}

/**
 * Cede a un jugador del plantel (cualquier edad) hasta el cierre de la temporada, si hay un club interesado en la ventana.
 * No ocupa cupo del plantel; el club sigue pagando la parte del sueldo que no cubre el destino. Sin repesca.
 * Costos: titular → confianza del DT; mayor de 22 → su moral; ídolo → la mitad del golpe a la hinchada de venderlo.
 */
export function loanOutPlayer(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const { block, offer } = getLoanOutStatus(g, playerId);
  if (block || !offer) return { ok: false, message: loanBlockMessage(block ?? 'Sin interesados') };
  const p = u.squad.find((x) => x.id === playerId) as Player;
  u.squad.splice(u.squad.indexOf(p), 1);
  p.loanTo = offer.destId;
  p.loanCover = offer.share;
  p.transferListed = false;
  delete p.loanListed;
  u.loanedOut = [...loansOut(u), p];
  if (offer.starter) u.manager.confidence = clamp(u.manager.confidence - LOANS.starterConfidenceHit, 0, 100);
  if (offer.moraleDrop) p.morale = clamp(p.morale - LOANS.adultMoraleHit, 0, 100);
  if (offer.idol) idolLoanPenalty(g, p);
  const dest = getClub(g, offer.destId).name;
  return { ok: true, message: `${p.name} sale cedido a ${dest} hasta fin de temporada: cubren el ${Math.round(offer.share * 100)} % del sueldo.` };
}

export function improvePlayerContract(g: Game, playerId: number): ActionResult {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId);
  if (!p || p.loanFrom) return { ok: false, message: 'Jugador no disponible.' };
  const before = p.wage;
  if (!improveContract(g, u, p)) return { ok: false, message: `${p.name} no acepta o ya cobra lo justo.` };
  return { ok: true, message: `${p.name} pasa de ${fmtExact(before)} a ${fmtExact(p.wage)} por semana.` };
}

/** Por qué no se puede despedir al DT ahora (null = se puede). */
function fireBlocker(g: Game): string | null {
  if (g.closing) return 'Primero terminá el cierre de temporada.';
  if (userClub(g).manager.interim) return 'El interino no tiene contrato: elegí DT en el mercado o confirmalo.';
  return null;
}

/** Despide al DT: paga la indemnización, asume un interino y se abre el mercado de DTs. */
export function fireManager(g: Game): ActionResult {
  const blocked = fireBlocker(g);
  if (blocked) return { ok: false, message: blocked };
  const u = userClub(g);
  const cost = managerFireCost(u);
  debit(u, 'fines', cost);
  const contradiction = contradictionPenalty(g);
  replaceManager(g, u, 'fue despedido');
  return { ok: true, message: `Indemnización: ${fmtExact(cost)}.${contradiction ? ' La hinchada lo vive como una contradicción.' : ''}` };
}

/**
 * Contrata a un candidato del mercado de DTs (o confirma al interino con `'interino'`). Con un DT de verdad en
 * el banco, primero lo despide (indemnización y contradicción, igual que `fireManager`). Las consecuencias exactas
 * salen de `getHirePreview` antes de confirmar.
 */
export function hireManager(g: Game, candidateId: string): ActionResult {
  const u = userClub(g);
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  if (candidateId === 'interino') return confirmInterim(g);
  const pv = getHirePreview(g, candidateId);
  if (!pv) return { ok: false, message: 'Ese candidato ya no está en el mercado.' };
  if (!pv.affordable) return { ok: false, message: `No alcanza la caja: hacen falta ${fmtExact(pv.total)}.` };
  if (!u.manager.interim) {
    const fired = fireManager(g);
    if (!fired.ok) return fired;
  }
  return signFromMarket(g, candidateId);
}

/** Avanza hasta terminar la temporada actual (para tests y simulación rápida). */
export function advanceSeason(g: Game, onWeek?: (g: Game) => void): void {
  const s = g.season;
  while (!g.gameOver && g.season === s) {
    onWeek?.(g);
    advanceWeek(g, { auto: true });
  }
}

export { sortTable };
