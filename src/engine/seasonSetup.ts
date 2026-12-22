import { createRng, hashSeed, int, next, range, shuffle } from './rng';
import { AI, APPROVAL, CALENDAR, ECONOMY, MANAGER, TIERS, TIER_LIST, LOWEST_TIER, tierMid, type Tier } from './tiers.config';
import { CLUBS, type AiProfile, type Club, type Contract, type Game, type Manager, type TableRow } from './types';
import { fanCeiling, namingExtraOffers, namingOffer, sponsorExtraOffers, sponsorOffers, stdCapacity } from './economy';
import { applyNewcomerExpectation } from './exigencias';
import { applyTitleExpectation } from './lateGame';
import { sponsorFormWhy } from './sponsorForma';
import { agendaOffer } from './agenda';
import { makeManager, standardSquad, capStartKeepers, weeklyWages, youthPlayer, neededPosition } from './players';
import { applyRealCatalog, assignRealRivals, emptyRecords, emptySoul } from './migrate';
import { startContinental } from './continental';
import { aiPreseason } from './ai';
import { startStory } from './story';
import { addDecision, addNews, clamp, club as getClub, fmtExact, fmtDecimal } from './util';
import type { InitialManagerCandidate } from './initialManager';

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
  const capacity = Math.max(Math.round(stdCapacity(tier) * (0.8 + 0.5 * stature)), Math.round(fanbase * ECONOMY.capacityFloorAi));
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
  u.stadium.capacity = Math.max(u.stadium.capacity, Math.round(u.fanbase * ECONOMY.capacityFloorUser));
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

export function expectedPoints(rank: number, home: boolean): number {
  return APPROVAL.expectedPtsMean + (10.5 - rank) * APPROVAL.expectedPtsPerRank + (home ? APPROVAL.expectedPtsHome : -APPROVAL.expectedPtsHome);
}

export function startSeason(g: Game): void {
  g.week = 1;
  g.gateLog = [];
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
    // Exigencias tras el ascenso: el recién ascendido espera más que lo que dice su masa salarial.
    for (const id of g.divisions[t]) applyNewcomerExpectation(g, getClub(g, id));
    // Contrapesos del juego tardío: con racha de títulos, la hinchada espera el campeonato.
    for (const id of g.divisions[t]) applyTitleExpectation(getClub(g, id));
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
    // La tanda extra de camisetas (dilema) vale solo hasta el cierre de la temporada en que se compró.
    delete c.merchBoost;
    // Campaña «Vender la marca»: el empuje de camisetas también vale hasta el cierre.
    if (c.campaign) delete c.campaign.merch;
    // Bloque 5: los rescates (y sus cláusulas) valen una temporada.
    delete c.rescueUsed;
    delete c.fanPressure;
    delete c.merchCut;
    delete c.wageCut;
    for (const p of c.squad) {
      p.apps = 0;
      p.goals = 0;
      p.leagueApps = 0;
      p.leagueGoals = 0;
    }
    if (c.isUser) {
      g.preseason = { season: g.season, sponsorDone: c.sponsor !== null, pricingDone: false, directiveDone: false };
      userPreseason(g, c);
    } else aiPreseason(g, c);
  }
  startContinental(g);
  // Siguiente paso: la historia de la temporada del club del usuario (sub-semilla, no mueve `g.rng`).
  startStory(g);
  agendaOffer(g); // Agenda del presidente: las acciones de la semana 1
}

/** Duración y condición de un contrato de sponsor o de naming, sin repetir el monto anual (va aparte). */
export function contractTerms(o: Contract): string {
  if (o.kind === 'naming') return `Contrato por ${o.yearsLeft} años.`;
  if (o.kind === 'high1') return `Contrato por ${o.yearsLeft} año: se renegocia el año que viene.`;
  // Con cláusula de descenso (sponsor que sigue al éxito) no es «pase lo que pase».
  if (o.kind === 'fixed3' && o.relegationCut) return `Contrato por ${o.yearsLeft} años; si descendés, el monto baja ${Math.round(o.relegationCut * 100)} %.`;
  if (o.kind === 'fixed3') return `Contrato fijo por ${o.yearsLeft} años, pase lo que pase.`;
  if (o.kind === 'step2')
    return `Contrato por ${o.yearsLeft} años: el segundo año sube ${fmtExact(Math.round(o.annual * ECONOMY.sponsorOffers.step2.raise))} si ascendés (en la Premier, si terminás entre los ${ECONOMY.sponsorOffers.step2.topN1} primeros); si no, queda igual.`;
  if (o.kind === 'local')
    return `Sponsor del barrio por ${o.yearsLeft} años: ${fmtExact(o.bonus)} extra por temporada si la aprobación llega a ${ECONOMY.sponsorOffers.local.minApproval} al cierre.`;
  return `Contrato por ${o.yearsLeft} años, con premio por objetivo.`;
}

/** Condiciones de una oferta de naming (cláusula de descenso, adelanto y golpe de aprobación), sin repetir el monto anual. */
export function namingTerms(o: Contract): string {
  const hit = o.approvalHit ?? ECONOMY.namingApprovalHit;
  const parts = [`Contrato por ${o.yearsLeft} años.`];
  if (o.upfront) parts.push(`Adelanto de ${fmtExact(o.upfront)} en caja al firmar.`);
  if (o.relegationCut) parts.push(`Si descendés, el monto baja ${Math.round(o.relegationCut * 100)} %.`);
  parts.push(hit > 0 ? `Aprobación −${hit} (a algunos hinchas no les gusta el nombre nuevo).` : 'Sin golpe de aprobación: el nombre del club se mantiene.');
  return parts.join(' ');
}

function userPreseason(g: Game, c: Club): void {
  if (!c.sponsor) {
    const base = sponsorOffers(g.rng, c, c.expectedRank);
    // Las 2 ofertas extra salen de una sub-semilla propia: las 3 de siempre y `g.rng` quedan idénticos.
    const extra = sponsorExtraOffers(createRng(hashSeed(g.seed, g.season, c.id, 'sponsor-extra')), c, base.map((o) => o.name));
    const offers = [...base, ...extra];
    addDecision(g, {
      kind: 'sponsor',
      offers,
      title: 'Elegí el sponsor principal',
      body: `Hay cinco propuestas para la camiseta de ${g.year}/${String(g.year + 1).slice(2)}.${sponsorFormWhy(c) ? ` Según la temporada pasada, ${sponsorFormWhy(c)}` : ''}${c.brandPull ? ` Tu campaña de marca las mejora un ${fmtDecimal(c.brandPull * 100, 0)} %.` : ''}`,
      options: offers.map((o, i) => ({
        id: String(i),
        label: o.name,
        // Primero el monto (la tarjeta lo muestra aparte) y después la condición, en una frase sin montos repetidos.
        consequence: `${fmtExact(o.annual)} por año. ${contractTerms(o)}`,
      })),
      defaultOption: '1',
      expires: 1,
    });
    delete c.brandPull; // La mejora de la campaña de marca vale para esta tanda de ofertas y se gasta
  }
  if (!c.naming && TIERS[c.tier].namingEnabled) {
    const offer = namingOffer(g.rng, c);
    if (offer) {
      const extra = namingExtraOffers(createRng(hashSeed(g.seed, g.season, c.id, 'naming-extra')), c, [offer.name]);
      const offers = [offer, ...extra];
      const ids = ['accept', 'accept1', 'accept2'];
      const labels = ['Contrato largo', 'Contrato corto', 'Con adelanto en caja'];
      addDecision(g, {
        kind: 'naming',
        offer,
        offers,
        title: 'Naming del estadio',
        body: `${offers.length > 1 ? `${offers.map((o) => o.name).join(', ')} quieren` : `${offer.name} quiere`} ponerle nombre al estadio.`,
        options: [
          ...offers.map((o, i) => ({ id: ids[i] as string, label: `${labels[i]} · ${o.name}`, consequence: `${fmtExact(o.annual)} por año. ${namingTerms(o)}` })),
          { id: 'reject', label: 'Rechazar', consequence: 'El estadio conserva su nombre. Vuelve a ofrecerse la próxima temporada.' },
        ],
        defaultOption: 'accept',
        expires: 4,
      });
    }
  }
  c.transferBudget = Math.min(c.transferBudget, Math.max(0, c.balance));
}

/* ------------------------------------------------------------------ */
/* Partidos                                                            */
/* ------------------------------------------------------------------ */
