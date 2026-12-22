/**
 * Mundo y migración de partidas: rivales clásicos (Fase 3) y carga de partidas de Fase 1 sin los campos nuevos.
 */
import { TIER_LIST } from './tiers.config';
import type { Club, ClubRecords, Game, Player, SeasonRecord, SoulState, Trophy } from './types';
import { isAgendaId } from './agenda';
import { CALENDAR, CITY_CAMPAIGN, EXPANSION, LOAD, PROMISE, FACILITIES, MERCH_SELLOUT, PITCH, SOUL, VENUES } from './tiers.config';
import { TIERS } from './tiers.config';
import { REAL_CLUBS, REAL_RIVALS } from './clubs.catalog';
import { DILEMMA_BY_ID } from './dilemmas';
import { poachingCompensation, poachingReleaseConsequence, syncManagerSearch } from './managerMarket';
import { loanCapitalShare } from './economy';

export function emptyRecords(): ClubRecords {
  return { biggestWin: null, recordAttendance: null, recordSale: null, recordSigning: null, allTimeTopScorer: null, allTimeTopApps: null, giantKillings: [] };
}

/**
 * Rivales clásicos simétricos y determinísticos: en cada división, los clubes ordenados por estatura
 * se emparejan de a dos con su vecino más cercano (si el rival de A es B, el de B es A).
 */
export function assignRivals(g: Game): void {
  for (const t of TIER_LIST) {
    const clubs = g.divisions[t]
      .map((id) => g.clubs[id])
      .filter((c): c is Club => c !== undefined)
      .sort((a, b) => b.stature - a.stature || a.id.localeCompare(b.id));
    for (let i = 0; i + 1 < clubs.length; i += 2) {
      const a = clubs[i] as Club;
      const b = clubs[i + 1] as Club;
      a.rivalClubId = b.id;
      b.rivalClubId = a.id;
    }
    // División impar (no ocurre con 20 clubes): el último queda con el anterior.
    if (clubs.length % 2 === 1 && clubs.length > 1) (clubs[clubs.length - 1] as Club).rivalClubId = (clubs[clubs.length - 2] as Club).id;
  }
}

/**
 * Identidad real 2026–27 (solo nombre, código, colores y escudo) para los clubes de la IA de cada división.
 * Las divisiones ya están en orden de estatura: el club real #k toma el lugar k. El club del usuario
 * conserva su identidad ficticia y ocupa el lugar del #20 de su división. No toca ningún número del juego.
 */
export function applyRealCatalog(g: Game): void {
  for (const t of TIER_LIST) {
    const real = REAL_CLUBS[t];
    let k = 0;
    for (const id of g.divisions[t]) {
      const c = g.clubs[id];
      if (!c || c.isUser) continue;
      const r = real[k++];
      if (!r) continue;
      c.name = r.name;
      c.short = r.code;
      c.displayName = r.display;
      c.primary = r.primary;
      c.secondary = r.secondary;
      c.crest = { ...c.crest, primary: r.primary, secondary: r.secondary, initials: r.code };
    }
  }
}

/**
 * Clásicos históricos reales (simétricos). El club del usuario hereda el clásico del club real que reemplazó;
 * cualquier club que quede sin pareja recibe el vecino de estatura más cercano (assignRivals).
 */
export function assignRealRivals(g: Game): void {
  const byName = new Map<string, Club>();
  for (const c of Object.values(g.clubs)) if (!c.isUser) byName.set(c.name, c);
  for (const c of Object.values(g.clubs)) c.rivalClubId = '';
  const u = g.clubs[g.userId];
  for (const [a, b] of REAL_RIVALS) {
    const ca = byName.get(a);
    const cb = byName.get(b);
    if (ca && cb && ca.tier === cb.tier) {
      ca.rivalClubId = cb.id;
      cb.rivalClubId = ca.id;
    } else if (u && (ca || cb) && !(ca && cb)) {
      const free = (ca ?? cb) as Club;
      if (free.tier === u.tier && !u.rivalClubId) {
        free.rivalClubId = u.id;
        u.rivalClubId = free.id;
      }
    }
  }
  if (Object.values(g.clubs).some((c) => !c.rivalClubId)) {
    const pending = new Set(Object.values(g.clubs).filter((c) => !c.rivalClubId).map((c) => c.id));
    for (const t of TIER_LIST) {
      const left = g.divisions[t]
        .map((id) => g.clubs[id])
        .filter((c): c is Club => c !== undefined && pending.has(c.id))
        .sort((a, b) => b.stature - a.stature || a.id.localeCompare(b.id));
      for (let i = 0; i + 1 < left.length; i += 2) {
        (left[i] as Club).rivalClubId = (left[i + 1] as Club).id;
        (left[i + 1] as Club).rivalClubId = (left[i] as Club).id;
      }
      if (left.length % 2 === 1) {
        const last = left[left.length - 1] as Club;
        const other = g.divisions[t].find((id) => id !== last.id);
        if (other) last.rivalClubId = other;
      }
    }
  }
}

/** Estado inicial de la capa de alma (Fase 3). */
export function emptySoul(season = 1): SoulState {
  return {
    dilemmaSeen: {},
    dilemmaLog: [],
    dilemmaTarget: 0,
    dilemmaTargetSeason: season - 1,
    backedManager: null,
    classicBonus: null,
    poachingSeason: null,
    managerRenewBlocked: false,
    shieldPromise: null,
    delayedInjury: null,
    formerIdolManagers: [],
    legends: [],
    awardsHistory: [],
  };
}

/**
 * Los campos de la Fase 3 del jugador (isIdol, awards, keySuccesses…) son opcionales: ausentes valen 0 / false.
 * Solo una partida anterior a la Fase 3 recibe una estimación de temporadas como titular.
 */
function migratePlayer(p: Player, preSoul: boolean): void {
  const q = p as Partial<Player> & Player;
  q.careerApps ??= 0;
  q.careerGoals ??= 0;
  q.seasonsAtClub ??= 0;
  if (preSoul && q.starterSeasons === undefined && q.careerApps > 0) {
    q.starterSeasons = Math.min(q.seasonsAtClub, Math.floor(q.careerApps / (SOUL.idols.starterShare * CALENDAR.matchdays)));
  }
}

/**
 * Carga una partida (Fase 1 o actual) e inicializa con valores válidos todo campo nuevo que falte.
 * Idempotente: aplicada a una partida actual no cambia nada.
 */
/**
 * Mercado de DTs (partidas guardadas antes): la elección pendiente tras un robo (interino + "DT del mercado")
 * pasa al circuito nuevo (interino con plazo y mercado real); un robo pendiente recalcula su compensación con la
 * fórmula acotada. La elección vieja tras un despido (seguir con el actual o el ex-ídolo) conserva su resolución.
 * Idempotente: migrar dos veces no cambia nada.
 */
function migrateManagerMarket(g: Game): void {
  const u = g.clubs[g.userId];
  if (!u) return;
  const legacy = g.decisions.find(
    (d) => d.kind === 'managerPick' && !d.search && d.candidates.some((c) => c.id === 'interino' && c.manager.name === u.manager.name),
  );
  if (legacy) {
    g.decisions = g.decisions.filter((d) => d !== legacy);
    u.manager.interim = true;
    u.manager.years = 1;
    g.managerSearch ??= g.closing ? { season: g.season + 1, firstWeek: 1 } : { season: g.season, firstWeek: g.week };
  }
  if (u.manager.interim && !g.managerSearch) g.managerSearch = { season: g.season, firstWeek: g.week };
  // Auditoría F6 · A9: solo se reconstruye la tarjeta del mercado si falta o quedó fuera de época; una vigente no se
  // toca (antes se rehacía en cada carga y su copia del interino cambiaba, p. ej. la confianza).
  const s = g.managerSearch;
  const hasPick = g.decisions.some((d) => d.kind === 'managerPick' && d.search === true);
  if (s && (!hasPick || !u.manager.interim || !!g.closing || s.season !== g.season)) syncManagerSearch(g);
  for (const d of g.decisions) {
    if (d.kind !== 'poaching') continue;
    // Con el comprador (Fase 3) la compensación escala con su ingreso: idempotente en partidas nuevas.
    d.clause = Math.min(d.clause, poachingCompensation(g, g.clubs[d.suitorId]));
    const release = d.options.find((o) => o.id === 'release');
    if (release) release.consequence = poachingReleaseConsequence(d.clause);
  }
}

/**
 * Bloque 3: dilemas contextuales. Una partida anterior puede traer un registro con ids que ya no existen, un objetivo de
 * temporada de la regla vieja (4–6) o un dilema pendiente de 2 opciones. El registro se limpia, `dilemmaSeen` se
 * reconstruye desde él, y un pendiente con un dilema retirado se descarta; uno vigente conserva su bandeja y, si su
 * opción por defecto ya no existe, vuelve a la equilibrada. Resolver con un id inexistente cae siempre en la equilibrada.
 */
function migrateDilemmas(g: Game): void {
  const s = g.soul;
  const log = Array.isArray(s.dilemmaLog) ? s.dilemmaLog : [];
  s.dilemmaLog = log.filter((l) => l && Number.isFinite(l.season) && Number.isFinite(l.week) && typeof l.id === 'string');
  if (!s.dilemmaSeen || typeof s.dilemmaSeen !== 'object') s.dilemmaSeen = {};
  for (const l of s.dilemmaLog) if ((s.dilemmaSeen[l.id] ?? -Infinity) < l.season) s.dilemmaSeen[l.id] = l.season;
  s.dilemmaTarget = Number.isFinite(s.dilemmaTarget) ? Math.min(SOUL.dilemmas.smallClub.hardCap, Math.max(0, Math.round(s.dilemmaTarget))) : 0;
  g.decisions = g.decisions.filter((d) => d.kind !== 'dilemma' || DILEMMA_BY_ID[d.dilemmaId] !== undefined);
  for (const d of g.decisions) {
    if (d.kind !== 'dilemma') continue;
    const def = DILEMMA_BY_ID[d.dilemmaId];
    d.amounts ??= {};
    if (def && !d.options.some((o) => o.id === d.defaultOption)) d.defaultOption = def.balanced;
  }
}

/** Bloque 5 · Fase 1: campos opcionales de los rescates; un valor inválido se descarta. */
function migrateRescue(c: Club): void {
  const k = c as Partial<Club> & Club;
  const kinds: readonly string[] = ['prestamo', 'colecta', 'rebaja', 'venta', 'sponsor'];
  if (k.rescueUsed !== undefined) {
    const used = Array.isArray(k.rescueUsed) ? [...new Set(k.rescueUsed.filter((x) => kinds.includes(x)))] : [];
    if (used.length > 0) k.rescueUsed = used;
    else delete k.rescueUsed;
  }
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (k.fanPressure !== undefined && !(num(k.fanPressure) && k.fanPressure > 1)) delete k.fanPressure;
  else if (k.fanPressure !== undefined) k.fanPressure = Math.min(k.fanPressure, 3);
  if (k.merchCut !== undefined && !(num(k.merchCut) && k.merchCut > 0)) delete k.merchCut;
  else if (k.merchCut !== undefined) k.merchCut = Math.min(k.merchCut, 1);
  // Bloque 5 · Premios: euforia del ascenso y último descenso (opcionales; un valor inválido se descarta).
  const eu = k.euphoria;
  if (eu !== undefined) {
    const fine = (v: unknown, max: number): v is number => num(v) && v >= 0 && v <= max;
    if (!(eu && fine(eu.tickets, 1) && fine(eu.merch, 1) && fine(eu.morale, 30) && fine(eu.wage, 0.5))) delete k.euphoria;
  }
  // Exigencias tras el ascenso y cierre de la última temporada (opcionales; un valor inválido se descarta).
  const rs = k.risen;
  if (rs !== undefined && !(rs && num(rs.tier) && rs.tier >= 1 && rs.tier <= 6 && num(rs.season) && (rs.wageRank === undefined || (num(rs.wageRank) && rs.wageRank >= 1 && rs.wageRank <= 20)))) delete k.risen;
  const ls = k.lastSeason;
  if (ls !== undefined && !(ls && num(ls.position) && ls.position >= 1 && ls.position <= 20 && num(ls.expected) && ls.expected >= 1 && ls.expected <= 20 && typeof ls.promoted === 'boolean' && typeof ls.relegated === 'boolean' && typeof ls.cup === 'string')) delete k.lastSeason;
  if (k.titleHeat !== undefined && !(num(k.titleHeat) && k.titleHeat >= 0)) delete k.titleHeat;
  if (k.rivalBoost !== undefined && !(num(k.rivalBoost) && k.rivalBoost >= 0)) delete k.rivalBoost;
  const lr = k.lastRelegation;
  if (lr !== undefined && !(lr && num(lr.tier) && lr.tier >= 1 && lr.tier <= 6 && num(lr.season))) delete k.lastRelegation;
  const w = k.wageCut;
  if (w !== undefined) {
    const ok = w && num(w.pct) && w.pct > 0 && w.pct < 1 && num(w.weeksLeft) && w.weeksLeft > 0 && Array.isArray(w.ids) && w.ids.every(num);
    if (!ok) delete k.wageCut;
    else k.wageCut = { pct: w.pct, weeksLeft: Math.min(Math.round(w.weeksLeft), 52), ids: w.ids };
  }
}

/**
 * Auditoría 1.1: las cuotas de los préstamos se separan en intereses (`loans`, egreso) y capital (`loanCapital`,
 * financiación fuera del resultado y del FFP). Un libro de una partida anterior trae las cuotas completas en `loans` y
 * nada en `loanCapital` (en una partida actual toda cuota pagada deja capital > 0): se separa con la proporción fija de
 * la cuota, igual para todos los préstamos. Idempotente. Las temporadas ya cerradas conservan su resultado.
 */
function migrateLoanLedger(c: Club): void {
  const L = c.ledger;
  const paid = L.loans ?? 0;
  if (!(paid > 0) || L.loanCapital !== undefined) return;
  const capital = paid * loanCapitalShare();
  L.loans = paid - capital;
  L.loanCapital = capital;
}

/** Cansancio y rotación: campos opcionales; un valor inválido se descarta (y el cansancio se recorta a 0–100). */
function migrateLoad(c: Club): void {
  for (const p of [...c.squad, ...(c.loanedOut ?? [])]) {
    if (p.load === undefined) continue;
    if (typeof p.load !== 'number' || !Number.isFinite(p.load) || p.load <= 0) delete p.load;
    else p.load = Math.min(LOAD.max, p.load);
  }
  if (c.rotation !== undefined && !Object.prototype.hasOwnProperty.call(LOAD.rotation.options, c.rotation)) delete c.rotation;
  const rc = c.rotationChange;
  if (rc !== undefined && !(rc && Number.isFinite(rc.season) && Number.isFinite(rc.week))) delete c.rotationChange;
}

function migrateCupPlan(g: Game): void {
  const plan = g.cupPlan;
  if (plan !== undefined && !(plan && Number.isFinite(plan.season) && Number.isFinite(plan.week) && ['titulares', 'mixto', 'suplentes'].includes(plan.choice))) delete g.cupPlan;
}

export function migrateGame(raw: Game): Game {
  const g = raw as Game & { version: number };
  let missingRival = false;
  const preSoul = (g as Partial<Game>).soul === undefined;
  for (const c of Object.values(g.clubs)) {
    const k = c as Partial<Club> & Club;
    if (!k.rivalClubId || !g.clubs[k.rivalClubId]) missingRival = true;
    k.ffpHistory ??= [];
    k.ffpRestrictionSeason ??= null;
    k.records ??= emptyRecords();
    k.records.giantKillings ??= [];
    k.manager.years ??= 3;
    k.sportingRivalId ??= null;
    k.sportingRivalSince ??= null;
    k.sportingRivalApart ??= 0;
    for (const p of k.squad) migratePlayer(p, preSoul);
    for (const p of k.loanedOut ?? []) migratePlayer(p, preSoul);
    // Pedido del DT (sugerencia de salidas): campos opcionales. Ausentes = sin marca de cesión y sin sugerencias
    // usadas en la ventana. Se descartan valores inválidos y la marca de quien ya no puede cederse.
    const ex = k.exitSuggestions as Partial<NonNullable<Club['exitSuggestions']>> | undefined;
    if (ex !== undefined && (typeof ex.season !== 'number' || (ex.window !== 0 && ex.window !== 1) || typeof ex.count !== 'number')) delete k.exitSuggestions;
    for (const p of k.squad) if (p.loanListed !== undefined && (p.loanListed !== true || p.loanFrom)) delete p.loanListed;
    for (const p of k.loanedOut ?? []) delete p.loanListed;
    // Bloque 2: césped, cuidado, gastronomía y tienda son opcionales (ausentes = economía y césped estándar).
    const st = k.stadium;
    if (st.pitch !== undefined && !(typeof st.pitch === 'number' && Number.isFinite(st.pitch))) delete st.pitch;
    else if (st.pitch !== undefined) st.pitch = Math.min(PITCH.max, Math.max(PITCH.min, st.pitch));
    if (st.pitchCare !== undefined && !(st.pitchCare in PITCH.care)) delete st.pitchCare;
    if (st.pitchLow !== undefined && st.pitchLow !== true) delete st.pitchLow;
    for (const kind of ['catering', 'shop'] as const) {
      const v = st[kind];
      if (v === undefined) continue;
      const ok = typeof v.level === 'number' && Number.isInteger(v.level) && v.level >= 0 && v.level <= VENUES[kind].levels && typeof v.opex === 'number' && Number.isFinite(v.opex) && v.opex >= 0;
      if (!ok) delete st[kind];
    }
    // Bloque 5: instalaciones (centro de entrenamiento, área médica, museo, estacionamiento): opcionales; un valor inválido se descarta.
    for (const kind of ['training', 'medical', 'museum', 'parking'] as const) {
      const v = st[kind];
      if (v === undefined) continue;
      const ok = v !== null && typeof v === 'object' && typeof v.level === 'number' && Number.isInteger(v.level) && v.level >= 0 && v.level <= FACILITIES[kind].levels && typeof v.opex === 'number' && Number.isFinite(v.opex) && v.opex >= 0;
      if (!ok) delete st[kind];
    }
    // Fase 2: ampliaciones por tamaño, butacas cerradas y tribuna temporal son opcionales; las obras viejas (sin tamaño) siguen igual.
    for (const w of st.works) {
      if (w.size !== undefined && !(w.size in EXPANSION)) delete w.size;
      if (w.closed !== undefined && !(typeof w.closed === 'number' && Number.isFinite(w.closed) && w.closed >= 0)) delete w.closed;
    }
    if (st.tempSeats !== undefined && !(typeof st.tempSeats === 'number' && Number.isFinite(st.tempSeats) && st.tempSeats > 0)) delete st.tempSeats;
    st.works = st.works.filter((w) => (w.kind !== 'catering' && w.kind !== 'shop' && w.kind !== 'training' && w.kind !== 'medical' && w.kind !== 'museum' && w.kind !== 'parking') || (typeof w.opex === 'number' && Number.isFinite(w.opex)));
    // Bloque 4: tanda extra de camisetas (opcional, ausente = 0); un valor inválido se descarta y se recorta al tope.
    if (k.merchBoost !== undefined && !(typeof k.merchBoost === 'number' && Number.isFinite(k.merchBoost) && k.merchBoost > 0)) delete k.merchBoost;
    else if (k.merchBoost !== undefined) k.merchBoost = Math.min(MERCH_SELLOUT.maxBoost, k.merchBoost);
    migrateLoanLedger(k);
    migrateLoad(k);
    // Campaña en la ciudad y promesa pública (solo el usuario; opcionales): un valor inválido se descarta.
    const cp = k.campaign as Partial<NonNullable<Club['campaign']>> | undefined;
    if (cp !== undefined && !(cp !== null && typeof cp === 'object' && Number.isInteger(cp.season) && Number.isInteger(cp.weeksLeft) && (cp.weeksLeft ?? -1) >= 0 && (cp.weeksLeft ?? 99) <= CITY_CAMPAIGN.weeks)) delete k.campaign;
    // Campaña por tipos: tipo y empuje de marca opcionales (ausentes = «barrios», sin empuje).
    if (k.campaign) {
      const { kind, merch } = k.campaign as { kind?: unknown; merch?: unknown };
      if (kind !== undefined && kind !== 'barrios' && kind !== 'cancha' && kind !== 'marca') delete k.campaign.kind;
      if (merch !== undefined && !(typeof merch === 'number' && Number.isFinite(merch) && merch > 0)) delete k.campaign.merch;
      else if (merch !== undefined) k.campaign.merch = Math.min(merch as number, CITY_CAMPAIGN.marca.merch);
    }
    if (k.brandPull !== undefined && !(typeof k.brandPull === 'number' && Number.isFinite(k.brandPull) && k.brandPull > 0)) delete k.brandPull;
    else if (k.brandPull !== undefined) k.brandPull = Math.min(k.brandPull, CITY_CAMPAIGN.marca.sponsor);
    const pr = k.promise as Partial<NonNullable<Club['promise']>> | undefined;
    if (pr !== undefined && !(pr !== null && typeof pr === 'object' && Number.isInteger(pr.season) && typeof pr.level === 'string' && pr.level in PROMISE.levels && (pr.kept === undefined || typeof pr.kept === 'boolean'))) delete k.promise;
  }
  for (const c of Object.values(g.clubs)) migrateRescue(c);
  if (missingRival) assignRivals(g);
  const h = g as Partial<Game> & Game;
  h.closing ??= null;
  h.continentalCup ??= null;
  h.preseason ??= {
    season: g.season,
    sponsorDone: g.week > 1 || g.clubs[g.userId]?.sponsor != null,
    pricingDone: g.week > 1,
    directiveDone: g.week > 1,
  };
  if (!h.seasonHistory) {
    h.seasonHistory = g.history.map(
      (s): SeasonRecord => ({
        season: s.season,
        year: s.year,
        tier: s.tier,
        position: s.position,
        points: s.points,
        goalDiff: 0,
        net: s.net,
        finalBalance: s.balance,
        approval: s.approval,
        manager: '',
        cupRound: s.cup,
        continentalRound: '—',
        titles: [],
      }),
    );
  }
  if (!h.trophies) {
    const t: Trophy[] = [];
    for (const s of g.history) {
      if (s.position === 1) t.push({ kind: 'Liga', season: s.season, tier: s.tier, name: `Campeón de la ${TIERS[s.tier].name}` });
      if (s.promoted) t.push({ kind: 'Ascenso', season: s.season, tier: s.tier, name: `Ascenso desde la ${TIERS[s.tier].name}` });
      if (s.cup === 'Campeón') t.push({ kind: 'Copa Nacional', season: s.season, tier: s.tier, name: 'Copa Nacional' });
    }
    h.trophies = t;
  }
  h.achievements ??= {};
  // Una sugerencia de salida cuyo jugador ya no está en el plantel no tiene nada que decidir.
  const squadIds = new Set((g.clubs[g.userId]?.squad ?? []).map((p) => p.id));
  h.decisions = (h.decisions ?? []).filter((d) => d.kind !== 'exitSuggestion' || squadIds.has(d.playerId));
  h.soul ??= emptySoul(g.season);
  const s = h.soul as Partial<SoulState> & SoulState;
  const blank = emptySoul(g.season);
  for (const key of Object.keys(blank) as (keyof SoulState)[]) if (s[key] === undefined) (s as unknown as Record<string, unknown>)[key] = blank[key];
  if (g.closing) {
    g.closing.awards ??= null;
    g.closing.retiredIdols ??= [];
  }
  migrateDilemmas(g);
  migrateManagerMarket(g);
  migrateStoryPress(g);
  g.version = 2;
  migrateCupPlan(g);
  return g;
}

/* ------------------------------------------------------------------ */
/* Siguiente paso: historia, periodista y crónica (campos opcionales)  */
/* ------------------------------------------------------------------ */
const STORY_IDS: readonly string[] = ['ascendido', 'descendido', 'idolo', 'revancha', 'cantera', 'aniversario', 'copa', 'lleno', 'objetivo'];
const MEMORY_KINDS: readonly string[] = ['dilema', 'veto', 'venta', 'clasico', 'dt', 'promesa', 'campana', 'agenda'];
const fin = (n: unknown): boolean => typeof n === 'number' && Number.isFinite(n);

/**
 * Una partida anterior a la historia, el periodista y la crónica no tiene estos campos (todos opcionales): se queda sin ellos.
 * Si vienen con forma rota, se descartan (nunca se inventan), así el juego sigue sin errores.
 */
function migrateStoryPress(g: Game): void {
  const s = g.soul;
  const st = s.story;
  if (st && !(typeof st === 'object' && STORY_IDS.includes(st.id) && fin(st.season) && fin(st.target) && fin(st.progress) && ['active', 'met', 'missed'].includes(st.status) && st.season <= g.season)) delete s.story;
  if (s.memory !== undefined) {
    const ok = Array.isArray(s.memory) ? s.memory.filter((m) => m && fin(m.season) && fin(m.week) && MEMORY_KINDS.includes(m.kind) && typeof m.text === 'string') : [];
    if (ok.length > 0) s.memory = ok.slice(-SOUL.press.memoryMax);
    else delete s.memory;
  }
  if (s.press && !(fin(s.press.season) && fin(s.press.last))) delete s.press;
  const log = s.seasonLog;
  if (log && !(fin(log.season) && fin(log.run) && fin(log.best) && Array.isArray(log.clasicos))) delete s.seasonLog;
  const loss = s.lastClassicLoss;
  if (loss && !(fin(loss.season) && typeof loss.rivalId === 'string')) delete s.lastClassicLoss;
  for (const h of g.history) if (h.chronicle !== undefined && typeof h.chronicle !== 'string') delete h.chronicle;
  const verdict = g.closing?.verdict;
  if (verdict?.story && typeof verdict.story.title !== 'string') delete verdict.story;
  migrateAgenda(g);
}

/** Agenda semanal (opcional): un estado con forma rota se descarta entero; acciones desconocidas se ignoran. */
function migrateAgenda(g: Game): void {
  const a = g.soul.agenda;
  if (a === undefined) return;
  if (!(a && typeof a === 'object' && fin(a.season) && fin(a.week) && Array.isArray(a.offer) && a.used && typeof a.used === 'object')) {
    delete g.soul.agenda;
    return;
  }
  a.offer = a.offer.filter(isAgendaId);
  for (const [id, v] of Object.entries(a.used)) if (!isAgendaId(id) || !fin(v)) delete (a.used as Record<string, unknown>)[id];
  if (a.done && !(fin(a.done.season) && fin(a.done.week) && isAgendaId(a.done.id) && typeof a.done.text === 'string')) delete a.done;
  if (a.pending && !(fin(a.pending.season) && fin(a.pending.week) && (a.pending.id === 'nota' || a.pending.id === 'informe'))) delete a.pending;
  if (a.last && !(fin(a.last.season) && fin(a.last.week) && isAgendaId(a.last.id) && typeof a.last.text === 'string')) delete a.last;
  if (a.youthSeason !== undefined && !fin(a.youthSeason)) delete a.youthSeason;
}
