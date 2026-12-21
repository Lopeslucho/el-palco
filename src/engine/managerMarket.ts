/**
 * Mercado real de DTs, interino, compensación y capacitación diferida (solo el club del usuario).
 *
 * - Mercado: 3–4 candidatos con atributos visibles (libres o con contrato en otro club, y el ex-ídolo si hay).
 *   Salen de una sub-semilla (partida + temporada + bloque de semanas + división): mirarlos no consume `g.rng`
 *   y la lista no cambia hasta que empieza el bloque siguiente (entrar y salir no la renueva).
 * - Interino: si el club se queda sin DT (despido, renuncia, robo o fin de contrato) asume un interino de nivel
 *   bajo. Dos semanas de gracia; después caen la aprobación y la moral, cada semana un escalón más. En la 5ª semana
 *   la elección es obligatoria: el presidente no puede jugarla sin contratar del mercado o confirmar al interino
 *   (`managerSearchBlocker`). Solo bots y simulaciones (`advanceWeek(g, { auto: true })`) la resuelven solos.
 * - Compensación por un DT con contrato: parte de su sueldo semanal real por las semanas que le quedan, con tope
 *   por división (la misma fórmula cuando otro club se lleva al DT del usuario y cuando el usuario contrata a uno).
 */
import { createRng, hashSeed, int, normal, pick, range, type RngState } from './rng';
import { CALENDAR, ECONOMY, MANAGER, MANAGER_MARKET, SOUL, TIERS, type Tier } from './tiers.config';
import type { Club, Decision, Game, Manager, ManagerCandidate, ManagerSearch, Style } from './types';
import { clubDebtCap, credit, debit, managerWage, repriceManagerWage, stdManagerWage } from './economy';
import { personName } from './players';
import { addDecision, addNews, applyManagerConfidence, clamp, club as getClub, fmtExact, userClub } from './util';
import { roundMoney } from './valuation';

export type PatienceLabel = keyof typeof MANAGER_MARKET.patience;
export type MarketProfile = keyof typeof MANAGER_MARKET.profiles;

const STYLES: readonly Style[] = ['Posesión', 'Mixto', 'Directo'];
const I = MANAGER_MARKET.interim;

/** Perfiles del mercado según cuántos lugares quedan (el más caro primero). */
const PROFILE_ORDER: Record<number, readonly MarketProfile[]> = {
  2: ['consagrado', 'veterano'],
  3: ['consagrado', 'joven', 'veterano'],
  4: ['consagrado', 'enAscenso', 'joven', 'veterano'],
};

/* ------------------------------------------------------------------ */
/* Nivel, paciencia y sueldo                                           */
/* ------------------------------------------------------------------ */

/** Nivel del DT: promedio de coaching, manejo de grupo y scouting. */
export const managerLevel = (m: Pick<Manager, 'C' | 'M' | 'S'>): number => Math.round((m.C + m.M + m.S) / 3);

/** Nivel estándar del DT de la división (el promedio con el que se generan los DT de la IA). */
export const stdManagerLevel = (tier: Tier): number => MANAGER_MARKET.levelBase + (6 - tier) * MANAGER_MARKET.levelPerTier;

export function patienceLabel(m: Pick<Manager, 'patience'>): PatienceLabel {
  const k = m.patience ?? 1;
  if (k <= MANAGER_MARKET.patience.Paciente.k + 1e-9) return 'Paciente';
  if (k >= MANAGER_MARKET.patience.Impaciente.k - 1e-9) return 'Impaciente';
  return 'Normal';
}

/** Sueldo semanal exacto de un DT en esa división. */
export const managerWageAt = (tier: Tier, m: Pick<Manager, 'wageFactor'>): number => stdManagerWage(tier) * (m.wageFactor ?? 1);

/** Indemnización por despedir al DT (fracción fija del ingreso anual de la división). */
export const managerFireCost = (c: Club): number => TIERS[c.tier].annualRevenue * MANAGER.fireCost;

const clampAttr = (v: number): number => Math.max(1, Math.min(99, Math.round(v)));

/* ------------------------------------------------------------------ */
/* Compensación                                                        */
/* ------------------------------------------------------------------ */

/** Semanas de contrato que le quedan a un DT con `years` años (el año en curso cuenta desde la semana actual). */
export function managerContractWeeks(years: number, week: number): number {
  return Math.max(0, (Math.max(1, years) - 1) * CALENDAR.weeks + (CALENDAR.weeks - week + 1));
}

/** Tope de la compensación por un DT en la división (fracción del ingreso anual). */
export const managerCompensationCap = (tier: Tier): number => TIERS[tier].annualRevenue * MANAGER_MARKET.compensation.revenueCap;

/**
 * Compensación por un DT con contrato: `wageShare` × sueldo semanal real × semanas que le quedan (hasta `maxWeeks`),
 * con tope por división. Depende del contrato y del sueldo de verdad, no de un sueldo de referencia inflado.
 */
export function managerCompensation(tier: Tier, weeklyWage: number, weeksLeft: number): number {
  const K = MANAGER_MARKET.compensation;
  const raw = Math.max(0, weeklyWage) * Math.min(Math.max(0, weeksLeft), K.maxWeeks) * K.wageShare;
  return roundMoney(Math.min(raw, managerCompensationCap(tier)));
}

/**
 * Escala por el ingreso del COMPRADOR (Bloque 5 · Fase 3): (ingreso del club de arriba / ingreso del usuario)^exponente,
 * entre 1 y `maxScale`. Un club mucho más rico paga más por el mismo DT.
 */
export function buyerCompensationScale(userTier: Tier, buyerTier: Tier): number {
  const P = MANAGER_MARKET.poach;
  const ratio = TIERS[buyerTier].annualRevenue / TIERS[userTier].annualRevenue;
  return Math.max(1, Math.min(P.maxScale, Math.pow(Math.max(ratio, 1), P.buyerExponent)));
}

/**
 * Lo que paga el club que se lleva al DT del usuario (robo y cláusula): la compensación por contrato (sueldo real y
 * semanas que le quedan) escalada por el ingreso del comprador, con tope. Así cobrar y traer un reemplazo de nivel
 * parecido (que cuesta como mucho la compensación base) deja saldo positivo. Sin `suitor`, la base sin escalar.
 */
export function poachingCompensation(g: Game, suitor?: Club): number {
  const u = userClub(g);
  const base = managerCompensation(u.tier, managerWage(u), managerContractWeeks(u.manager.years, g.week));
  if (!suitor) return base;
  const cap = TIERS[u.tier].annualRevenue * MANAGER_MARKET.poach.maxRevenueShare;
  return roundMoney(Math.min(base * buyerCompensationScale(u.tier, suitor.tier), cap));
}

/** Texto de la opción "Cobrar la cláusula" del robo de DT (también lo reescribe la migración de partidas viejas). */
export const poachingReleaseConsequence = (clause: number): string =>
  `+${fmtExact(clause)} · Asume un interino · Elegís al reemplazo en el mercado de DTs`;

/* ------------------------------------------------------------------ */
/* Generación de DT                                                    */
/* ------------------------------------------------------------------ */

interface BuildOpts {
  age: readonly [number, number];
  potMargin: readonly [number, number];
  /** Más opciones: puntos que pasan entre C / M / S después de fijar el nivel (suma 0). Sin esto, nada cambia. */
  skew?: readonly [number, number, number];
}

/** DT con el nivel exacto pedido (estándar de la división + escalón) y atributos con algo de dispersión. */
function buildManager(rng: RngState, tier: Tier, shift: number, o: BuildOpts): Manager {
  const target = clampAttr(stdManagerLevel(tier) + shift);
  const attrs = [0, 1, 2].map(() => clampAttr(target + normal(rng) * 4));
  for (let i = 0; i < 90; i++) {
    const lvl = managerLevel({ C: attrs[0] as number, M: attrs[1] as number, S: attrs[2] as number });
    if (lvl === target) break;
    const d = Math.sign(target - lvl);
    const k = i % 3;
    const v = attrs[k] as number;
    if (clampAttr(v + d) !== v) attrs[k] = v + d;
  }
  const [C0, M0, S0] = attrs as [number, number, number];
  // Más opciones: los perfiles con `skew` reparten el nivel exacto con un sesgo fijo; los de siempre, sin cambios.
  const [C, M, S] = o.skew ? [clampAttr(target + o.skew[0]), clampAttr(target + o.skew[1]), clampAttr(target + o.skew[2])] : [C0, M0, S0];
  return {
    name: personName(rng),
    age: int(rng, o.age[0], o.age[1]),
    C,
    M,
    S,
    pot: Math.min(99, Math.max(C, M, S) + int(rng, o.potMargin[0], o.potMargin[1])),
    style: pick(rng, STYLES),
    confidence: MANAGER.startConfidence,
    lastCourseSeason: 0,
    styleAdaptLeft: 0,
    years: MANAGER.contractYears,
  };
}

/** Interino de la casa: nivel 6–8 por debajo del estándar, sueldo estándar y sin bonus de desarrollo. */
export function makeInterim(g: Game): Manager {
  const u = userClub(g);
  const rng = createRng(hashSeed(g.seed, g.season, g.week, u.tier, 'interino-dt', u.manager.name));
  const m = buildManager(rng, u.tier, int(rng, I.level[0], I.level[1]), { age: [38, 60], potMargin: [3, 10] });
  m.confidence = SOUL.poaching.interimConfidence;
  m.years = 1;
  m.interim = true;
  return m;
}

/* ------------------------------------------------------------------ */
/* Mercado                                                             */
/* ------------------------------------------------------------------ */

/** Bloque del mercado: la lista es la misma dentro de cada bloque de `refreshWeeks` semanas. */
export const marketBlock = (week: number): number => Math.floor((Math.max(1, week) - 1) / MANAGER_MARKET.refreshWeeks);

/** Semanas hasta que se renueva la lista (1 = la semana que viene). */
export function marketRenewsIn(week: number): number {
  return (marketBlock(week) + 1) * MANAGER_MARKET.refreshWeeks + 1 - week;
}

function marketRng(g: Game, tier: Tier, tag: string): RngState {
  return createRng(hashSeed(g.seed, g.season, marketBlock(g.week), tier, 'mercado-dt', tag));
}

function marketCandidate(g: Game, u: Club, profile: MarketProfile): ManagerCandidate {
  const P = MANAGER_MARKET.profiles[profile];
  const rng = marketRng(g, u.tier, profile);
  const m = buildManager(rng, u.tier, int(rng, P.level[0], P.level[1]), { age: P.age, potMargin: P.potMargin, skew: 'skew' in P ? P.skew : undefined });
  m.wageFactor = Math.round(range(rng, P.wage[0], P.wage[1]) * 100) / 100;
  const pat = pick(rng, P.patience as readonly PatienceLabel[]);
  m.patience = MANAGER_MARKET.patience[pat].k;
  m.confidence = MANAGER_MARKET.patience[pat].confidence;
  const years = int(rng, P.years[0], P.years[1]);
  let clubId: string | null = null;
  let fee = 0;
  if (years > 0) {
    const pool = Object.values(g.clubs)
      .filter((c) => !c.isUser && Math.abs(c.tier - u.tier) <= 1)
      .map((c) => c.id)
      .sort();
    if (pool.length > 0) {
      clubId = pick(rng, pool);
      fee = managerCompensation(u.tier, managerWageAt(u.tier, m), managerContractWeeks(years, g.week));
    }
  }
  return {
    id: `dt-${g.season}-${marketBlock(g.week)}-${profile}`,
    kind: 'mercado',
    manager: m,
    fee,
    approval: 0,
    clubId,
    clubYears: clubId ? years : 0,
  };
}

function exIdolCandidate(g: Game, u: Club): ManagerCandidate | null {
  const ex = [...g.soul.formerIdolManagers].sort((a, b) => b.season - a.season || a.playerId - b.playerId)[0];
  if (!ex) return null;
  const rng = marketRng(g, u.tier, `exidolo-${ex.playerId}`);
  const m = buildManager(rng, u.tier, int(rng, -3, -1), { age: [36, 60], potMargin: [8, 20] });
  m.name = ex.name;
  m.age = Math.max(36, ex.age + (g.season - ex.season));
  m.confidence = SOUL.idols.exManagerConfidence;
  m.exIdol = true;
  return { id: `exidolo-${ex.playerId}`, kind: 'exIdolo', manager: m, fee: 0, approval: SOUL.idols.exManagerApproval, clubId: null, clubYears: 0 };
}

/**
 * Candidatos del mercado de la semana (5: los 3–4 de siempre, con el ex-ídolo si hay, más perfiles nuevos). Puro y determinístico: misma partida, temporada,
 * bloque y división → misma lista. No consume `g.rng`. Excluye al DT actual (si se lo acaba de contratar).
 */
export function marketCandidates(g: Game): ManagerCandidate[] {
  const u = userClub(g);
  const ex = exIdolCandidate(g, u);
  const n = int(marketRng(g, u.tier, 'cantidad'), MANAGER_MARKET.candidates[0], MANAGER_MARKET.candidates[1]);
  const profiles = PROFILE_ORDER[ex ? n - 1 : n] ?? PROFILE_ORDER[3] ?? [];
  const out = profiles.map((p) => marketCandidate(g, u, p));
  if (ex) out.push(ex);
  // Más opciones: hasta `totalCandidates` en total; los perfiles nuevos tienen sub-semilla propia y no mueven a los de siempre.
  for (const p of MANAGER_MARKET.extraProfiles) if (out.length < MANAGER_MARKET.totalCandidates) out.push(marketCandidate(g, u, p));
  return out
    .filter((c) => c.manager.name !== u.manager.name)
    .sort((a, b) => managerLevel(b.manager) - managerLevel(a.manager) || a.fee - b.fee || a.id.localeCompare(b.id));
}

/**
 * Compatibilidad (Fase 3): candidatos al banco. Con `includeInterim`, suma al interino (el actual si lo hay).
 */
export function managerCandidates(g: Game, includeInterim: boolean): ManagerCandidate[] {
  const out = marketCandidates(g);
  if (includeInterim) {
    const u = userClub(g);
    out.push({ id: 'interino', kind: 'interino', manager: u.manager.interim ? { ...u.manager } : makeInterim(g), fee: 0, approval: 0 });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Vista para la UI                                                    */
/* ------------------------------------------------------------------ */

export interface MarketCandidateView {
  id: string;
  kind: ManagerCandidate['kind'];
  manager: Manager;
  /** Nivel (promedio de C/M/S). */
  level: number;
  /** Sueldo semanal exacto. */
  wage: number;
  /** Diferencia semanal contra el sueldo del DT actual (negativa = ahorro). */
  wageDelta: number;
  /** Compensación a su club (0 si está libre). */
  fee: number;
  clubId: string | null;
  clubName: string | null;
  /** Años de contrato que le quedan con su club (0 si está libre). */
  clubYears: number;
  patience: PatienceLabel;
  /** Ídolo del club: la hinchada lo recibe con aplausos. */
  idol: boolean;
}

export interface InterimStatus {
  name: string;
  level: number;
  /** Semanas con el interino a cargo, contando la actual (0 si asume la temporada que viene). */
  week: number;
  maxWeeks: number;
  graceWeeks: number;
  /** Semanas que quedan para elegir antes de que se resuelva solo (0 = vence esta semana). */
  weeksLeft: number;
  /** Ya corre el castigo a la aprobación y a la moral. */
  penalized: boolean;
  /** El interinato arranca la temporada que viene (se elige DT en la pretemporada). */
  nextSeason: boolean;
  /** Semana en la que la elección es obligatoria (no se juega sin elegir DT). */
  deadline: number;
}

export interface ManagerMarketView {
  candidates: MarketCandidateView[];
  /** Semanas hasta que se renueva la lista (1 = la semana que viene). */
  renewsIn: number;
  stdLevel: number;
  interim: InterimStatus | null;
  /** Indemnización por despedir al DT actual (0 con interino). */
  fireCost: number;
  current: { name: string; level: number; wage: number };
}

function candidateView(g: Game, u: Club, c: ManagerCandidate): MarketCandidateView {
  const wage = managerWageAt(u.tier, c.manager);
  const holder = c.clubId ? g.clubs[c.clubId] : undefined;
  return {
    id: c.id,
    kind: c.kind,
    manager: c.manager,
    level: managerLevel(c.manager),
    wage,
    wageDelta: wage - managerWage(u),
    fee: c.fee,
    clubId: holder ? holder.id : null,
    clubName: holder ? (holder.displayName ?? holder.name) : null,
    clubYears: holder ? (c.clubYears ?? 0) : 0,
    patience: patienceLabel(c.manager),
    idol: c.kind === 'exIdolo',
  };
}

/** Semanas con el interino a cargo, contando la actual (0 si no hay interino o asume más adelante). */
export function interimWeeks(g: Game): number {
  const s = g.managerSearch;
  if (!s || !userClub(g).manager.interim || s.season !== g.season || g.week < s.firstWeek) return 0;
  return g.week - s.firstWeek + 1;
}

/** Semana del interinato en la que la elección es obligatoria (no se juega sin elegir). */
export const searchDeadline = (s: ManagerSearch): number => Math.min(CALENDAR.playoffFinal, s.firstWeek + I.maxWeeks - 1);

export function getInterimStatus(g: Game): InterimStatus | null {
  const u = userClub(g);
  const s = g.managerSearch;
  if (!u.manager.interim || !s) return null;
  const week = interimWeeks(g);
  const deadline = searchDeadline(s);
  return {
    name: u.manager.name,
    level: managerLevel(u.manager),
    week,
    maxWeeks: deadline - s.firstWeek + 1,
    graceWeeks: I.graceWeeks,
    weeksLeft: s.season === g.season ? Math.max(0, deadline - Math.max(g.week, s.firstWeek)) : deadline - s.firstWeek,
    penalized: week > I.graceWeeks,
    nextSeason: s.season !== g.season,
    deadline,
  };
}

/** Mercado de DTs para la UI. Puro: no muta el Game ni consume RNG. */
export function getManagerMarket(g: Game): ManagerMarketView {
  const u = userClub(g);
  return {
    candidates: marketCandidates(g).map((c) => candidateView(g, u, c)),
    renewsIn: marketRenewsIn(g.week),
    stdLevel: stdManagerLevel(u.tier),
    interim: getInterimStatus(g),
    fireCost: u.manager.interim ? 0 : managerFireCost(u),
    current: { name: u.manager.name, level: managerLevel(u.manager), wage: managerWage(u) },
  };
}

export interface HirePreview {
  candidate: MarketCandidateView;
  /** Compensación a su club (se paga ahora). */
  fee: number;
  /** Indemnización del DT actual (0 con interino). */
  fireCost: number;
  total: number;
  cashBefore: number;
  cashAfter: number;
  /** La caja quedaría debajo del tope de deuda (alerta de administración). */
  belowCap: boolean;
  /** Se puede pagar (libre: siempre). */
  affordable: boolean;
  wageBefore: number;
  wageAfter: number;
  /** Se pierde la capacitación en curso del DT actual. */
  courseLost: boolean;
  /** Termina el interinato. */
  endsInterim: boolean;
  contractYears: number;
}

/** Consecuencias exactas de contratar a un candidato del mercado, antes de confirmar. Puro. */
export function getHirePreview(g: Game, candidateId: string): HirePreview | null {
  const u = userClub(g);
  const c = marketCandidates(g).find((x) => x.id === candidateId);
  if (!c) return null;
  const view = candidateView(g, u, c);
  const fireCost = u.manager.interim ? 0 : managerFireCost(u);
  const total = c.fee + fireCost;
  const cashAfter = u.balance - total;
  return {
    candidate: view,
    fee: c.fee,
    fireCost,
    total,
    cashBefore: u.balance,
    cashAfter,
    belowCap: cashAfter < -clubDebtCap(u),
    affordable: total <= 0 || cashAfter >= -clubDebtCap(u) * ECONOMY.spendFloorShare,
    wageBefore: managerWage(u),
    wageAfter: view.wage,
    courseLost: u.manager.course !== undefined,
    endsInterim: u.manager.interim === true,
    contractYears: MANAGER.contractYears,
  };
}

/**
 * Mejor candidato asequible para la elección automática: el de más nivel cuya compensación más el sueldo extra
 * del resto de la temporada entra en la mitad de la caja positiva (un libre que no cobra más que el estándar
 * siempre entra). Si ninguno supera al interino, el interino.
 */
export function autoCandidateId(g: Game): string {
  const u = userClub(g);
  const std = stdManagerWage(u.tier);
  const weeks = Math.max(0, CALENDAR.playoffFinal - g.week + 1);
  const cash = Math.max(0, u.balance) * MANAGER_MARKET.autoCashShare;
  const floor = u.manager.interim ? managerLevel(u.manager) : -1;
  const best = marketCandidates(g)
    .map((c) => ({ c, wage: managerWageAt(u.tier, c.manager), level: managerLevel(c.manager) }))
    .filter(({ c, wage }) => (c.fee === 0 && wage <= std + 0.5) || c.fee + Math.max(0, wage - std) * weeks <= cash)
    .sort((a, b) => b.level - a.level || a.c.fee - b.c.fee || a.c.id.localeCompare(b.c.id))[0];
  return best && best.level > floor ? best.c.id : 'interino';
}

/* ------------------------------------------------------------------ */
/* Interino y búsqueda                                                 */
/* ------------------------------------------------------------------ */

function searchStart(g: Game, afterMatches: boolean): ManagerSearch {
  if (g.closing) return { season: g.season + 1, firstWeek: 1 };
  const w = afterMatches ? g.week + 1 : g.week;
  return w > CALENDAR.playoffFinal ? { season: g.season + 1, firstWeek: 1 } : { season: g.season, firstWeek: w };
}

/**
 * El club del usuario se queda sin DT: asume un interino y empieza a correr el plazo para elegir reemplazo.
 * `afterMatches`: el DT se fue después de jugar la semana (el interino arranca la que viene). Si ya había un
 * interino (renunció también), el plazo no se reinicia.
 */
export function vacateUserManager(g: Game, why: string, afterMatches = false): Manager {
  const u = userClub(g);
  const old = u.manager;
  if (old.course) addNews(g, `Se perdió la capacitación en curso de ${old.name}: ${fmtExact(old.course.cost)} pagados sin mejora.`);
  const interim = makeInterim(g);
  u.manager = interim;
  g.soul.managerRenewBlocked = false;
  g.soul.shieldPromise = null;
  // Un pedido de permiso por el DT que se fue ya no tiene sentido.
  g.decisions = g.decisions.filter((d) => d.kind !== 'poaching');
  if (!old.interim || !g.managerSearch) g.managerSearch = searchStart(g, afterMatches);
  addNews(g, `${old.name} ${why}. Asume como interino ${interim.name}: hay hasta ${I.maxWeeks} semanas para elegir DT en el mercado.`);
  syncManagerSearch(g);
  return interim;
}

function candidateLine(g: Game, u: Club, c: ManagerCandidate): string {
  const v = candidateView(g, u, c);
  const who = v.idol ? 'Ídolo del club' : v.clubName ? `Con contrato en ${v.clubName}` : 'Libre';
  return `${c.fee > 0 ? fmtExact(c.fee) : '£0'} · ${who} · Nivel ${v.level} · ${fmtExact(v.wage)}/sem · ${v.patience}`;
}

/**
 * Mantiene la decisión pendiente "Elegí al nuevo DT" al día con el mercado de la semana (la lista cambia solo al
 * cambiar de bloque) y con el plazo del interino. Sin interino (o durante el cierre) no hay decisión.
 */
export function syncManagerSearch(g: Game): void {
  const u = userClub(g);
  if (g.managerSearch && !u.manager.interim) delete g.managerSearch;
  const s = g.managerSearch;
  const idx = g.decisions.findIndex((d) => d.kind === 'managerPick' && d.search === true);
  if (!s || g.closing || s.season !== g.season) {
    if (idx >= 0) g.decisions.splice(idx, 1);
    return;
  }
  const cands = marketCandidates(g);
  const interim: ManagerCandidate = { id: 'interino', kind: 'interino', manager: { ...u.manager }, fee: 0, approval: 0 };
  const fields = {
    candidates: [...cands, interim],
    title: 'Elegí al nuevo DT',
    body:
      g.week >= searchDeadline(s)
        ? `Sin DT confirmado no se juega la semana ${g.week}. Contratá al reemplazo en el mercado o confirmá a ${u.manager.name} con su nivel.`
        : `Asumió como interino ${u.manager.name}. Elegí al reemplazo en el mercado o confirmalo con su nivel; después de ${I.graceWeeks} semanas sin DT, la hinchada y el plantel se impacientan. En la semana ${searchDeadline(s)} la elección es obligatoria.`,
    options: [
      ...cands.map((c) => ({ id: c.id, label: c.manager.name, consequence: candidateLine(g, u, c) })),
      { id: 'interino', label: `Confirmar a ${u.manager.name}`, consequence: `£0 · Interino de la casa · Nivel ${managerLevel(u.manager)}` },
    ],
    defaultOption: 'auto',
    expires: searchDeadline(s),
  };
  const cur = idx >= 0 ? g.decisions[idx] : undefined;
  if (cur && cur.kind === 'managerPick') Object.assign(cur, fields);
  else addDecision(g, { kind: 'managerPick', search: true, ...fields });
}

/** Termina la búsqueda: sin interinato ni decisión pendiente. */
function endSearch(g: Game): void {
  // Continuidad (Fase 3): tras vender al DT, el reemplazo llega sin la confianza del plantel y con partidos de adaptación.
  if (g.soul.dtSold) {
    const m = userClub(g).manager;
    const P = MANAGER_MARKET.poach;
    m.styleAdaptLeft = Math.max(m.styleAdaptLeft, P.continuityMatches);
    applyManagerConfidence(m, Math.min(0, P.continuityConfidenceCap - m.confidence));
    delete g.soul.dtSold;
  }
  delete g.managerSearch;
  g.decisions = g.decisions.filter((d) => !(d.kind === 'managerPick' && d.search === true));
}

export type MarketResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Elección obligatoria del DT: en la 5ª semana del interinato (o la final, si llega antes) el presidente no puede
 * avanzar sin contratar del mercado o confirmar al interino. Devuelve el motivo o null. Bots y simulaciones
 * (`auto`) no se frenan: resuelven con el mejor asequible.
 */
export function managerSearchBlocker(g: Game): string | null {
  const s = g.managerSearch;
  if (!s || g.closing || s.season !== g.season || g.week < searchDeadline(s)) return null;
  if (!userClub(g).manager.interim || !g.decisions.some(isManagerSearch)) return null;
  return `Elegí al nuevo DT: sin DT confirmado no se juega la semana ${g.week}.`;
}

/** Confirma al interino como DT con su nivel real. */
export function confirmInterim(g: Game): MarketResult {
  const u = userClub(g);
  const m = u.manager;
  if (!m.interim) return { ok: false, message: 'No hay un interino a cargo.' };
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  delete m.interim;
  m.years = I.confirmYears;
  m.seasonsAtClub = 0;
  repriceManagerWage(u);
  endSearch(g);
  const msg = `${m.name} queda confirmado como DT (nivel ${managerLevel(m)}) por ${I.confirmYears} años.`;
  addNews(g, msg);
  return { ok: true, message: msg };
}

/**
 * Firma a un candidato del mercado de esta semana (paga la compensación si tiene club). No despide a nadie:
 * si hay un DT de verdad, primero hay que despedirlo (ver `hireManager` en season.ts).
 */
export function signFromMarket(g: Game, candidateId: string): MarketResult {
  const u = userClub(g);
  if (g.closing) return { ok: false, message: 'Primero terminá el cierre de temporada.' };
  const c = marketCandidates(g).find((x) => x.id === candidateId);
  if (!c) return { ok: false, message: 'Ese candidato ya no está en el mercado.' };
  if (c.fee > 0 && u.balance - c.fee < -clubDebtCap(u) * ECONOMY.spendFloorShare)
    return { ok: false, message: `No alcanza la caja para la compensación de ${fmtExact(c.fee)}.` };
  if (c.fee > 0) debit(u, 'managerOut', c.fee);
  const holder = c.clubId ? getClub(g, c.clubId) : null;
  // La compensación que paga el usuario la cobra el club de origen (no se destruye plata).
  if (holder && c.fee > 0) credit(holder, 'managerIn', c.fee);
  u.manager = { ...JSON.parse(JSON.stringify(c.manager)), years: MANAGER.contractYears, seasonsAtClub: 0 } as Manager;
  repriceManagerWage(u);
  if (c.approval) u.approval = clamp(u.approval + c.approval, 0, 100);
  g.soul.backedManager = null;
  g.soul.managerRenewBlocked = false;
  g.soul.shieldPromise = null;
  endSearch(g);
  let msg: string;
  if (c.kind === 'exIdolo') {
    g.soul.formerIdolManagers = g.soul.formerIdolManagers.filter((f) => f.name !== c.manager.name);
    msg = `${c.manager.name}, ídolo del club, asume como DT. La hinchada lo recibe con los brazos abiertos.`;
  } else {
    msg = `${c.manager.name} es el nuevo DT${holder ? `: ${fmtExact(c.fee)} de compensación a ${holder.name}` : ''}.`;
  }
  addNews(g, msg);
  return { ok: true, message: msg };
}

/**
 * Resuelve la decisión "Elegí al nuevo DT" (con interino): un candidato, el interino o `auto` (vencimiento, bots y
 * simulaciones): el mejor candidato asequible. Nunca se traba: si la opción ya no sirve, elige sola.
 */
export function resolveManagerSearch(g: Game, option: string): string {
  const u = userClub(g);
  if (!u.manager.interim) {
    endSearch(g);
    return `${u.manager.name} sigue en el banco.`;
  }
  const id = option === 'auto' ? autoCandidateId(g) : option;
  if (id === 'interino') return confirmInterim(g).message;
  const r = signFromMarket(g, id);
  if (r.ok) return r.message;
  const alt = autoCandidateId(g);
  return alt === 'interino' ? confirmInterim(g).message : signFromMarket(g, alt).message;
}

/* ------------------------------------------------------------------ */
/* Fin de semana: capacitación e interino                              */
/* ------------------------------------------------------------------ */

/** Capacitación en curso: descuenta una semana y, al completarse, suma la mejora sorteada (+1 a +2 en C/M/S) hasta el potencial. */
export function courseWeekEnd(g: Game): void {
  const m = userClub(g).manager;
  const c = m.course;
  if (!c) return;
  c.weeksLeft--;
  if (c.weeksLeft > 0) return;
  delete m.course;
  const before = `C ${m.C} · M ${m.M} · S ${m.S}`;
  m.C = Math.min(m.pot, m.C + c.gain.C);
  m.M = Math.min(m.pot, m.M + c.gain.M);
  m.S = Math.min(m.pot, m.S + c.gain.S);
  addNews(g, `${m.name} completó la capacitación: ${before} → C ${m.C} · M ${m.M} · S ${m.S}.`);
}

/** Interino: después de la gracia, aprobación y moral caen un escalón más cada semana. */
export function interimWeekEnd(g: Game): void {
  const n = interimWeeks(g);
  if (n <= 0) return;
  const u = userClub(g);
  const over = n - I.graceWeeks;
  if (over > 0) {
    u.approval = clamp(u.approval - I.approvalStep * over, 0, 100);
    for (const p of u.squad) p.morale = clamp(p.morale - I.moraleStep * over, 0, 100);
    if (over === 1) addNews(g, `${n} semanas sin DT: la hinchada y el plantel se impacientan con el interino.`);
  }
  const s = g.managerSearch as ManagerSearch;
  if (g.week === searchDeadline(s) - 1)
    addNews(g, 'Última semana del interinato: la semana que viene no se juega sin elegir DT (del mercado o confirmar al interino).');
}

/** Fin de semana del usuario (antes de resolver lo que vence): capacitación e interino. */
export function managerWeekEnd(g: Game): void {
  courseWeekEnd(g);
  interimWeekEnd(g);
}

/** Coaching que cuenta para la evolución de los jugadores (el interino no aporta bonus de desarrollo). */
export const developmentCoach = (m: Manager): number => (m.interim ? Math.min(m.C, I.devCoachCap) : m.C);

/** Decisiones pendientes de elección de DT con interino (para la migración y la UI). */
export const isManagerSearch = (d: Decision): boolean => d.kind === 'managerPick' && d.search === true;
