import { chance, int, normal, pick, range, weighted, type RngState } from './rng';
import { DEVELOPMENT, FACILITIES, INJURIES, LOAD, MANAGER, MANAGER_MARKET, MATCH, PLAYERS, TIERS, VISUAL_POLISH, tierMid, type Tier } from './tiers.config';
import type { Club, Game, Manager, Personality, Player, Pos, Rotation, Style } from './types';
import { loadPenalty, restConcern } from './load';
import { reserveOvr, wRef } from './valuation';
import { academyYouthOvr } from './lateGame';

const FIRST = [
  'Alfie', 'Archie', 'Ben', 'Callum', 'Charlie', 'Connor', 'Dan', 'Dylan', 'Eddie', 'Elliot', 'Finn', 'Freddie',
  'George', 'Harry', 'Harvey', 'Isaac', 'Jack', 'Jake', 'James', 'Joe', 'Jordan', 'Kai', 'Kieran', 'Leo', 'Liam',
  'Lewis', 'Luke', 'Mason', 'Max', 'Nathan', 'Noah', 'Oliver', 'Ollie', 'Owen', 'Reece', 'Rhys', 'Ryan', 'Sam',
  'Scott', 'Sean', 'Theo', 'Toby', 'Tom', 'Tyler', 'Will', 'Zach', 'Aaron', 'Declan', 'Jamie', 'Marcus',
] as const;
const LAST = [
  'Ashby', 'Barlow', 'Birch', 'Booth', 'Bramley', 'Brook', 'Carver', 'Cole', 'Cotton', 'Crane', 'Dawes', 'Denton',
  'Ellery', 'Farrow', 'Fenn', 'Fletcher', 'Garside', 'Hale', 'Harker', 'Hollis', 'Hurst', 'Ingram', 'Kemp',
  'Lacey', 'Lister', 'Lomax', 'Marsh', 'Mercer', 'Nash', 'Oakes', 'Parfitt', 'Pryce', 'Quayle', 'Radley',
  'Rook', 'Sefton', 'Shaw', 'Slater', 'Tate', 'Thorne', 'Tolley', 'Vane', 'Wade', 'Walsh', 'Webb', 'Whitlock',
  'Wilde', 'Yates', 'Ainsley', 'Calloway', 'Dunmore', 'Everitt', 'Hartley', 'Pemberton', 'Royle', 'Stanway',
] as const;

export function personName(rng: RngState): string {
  return `${pick(rng, FIRST)} ${pick(rng, LAST)}`;
}

/** Cómo se ve un jugador en las listas apretadas: inicial + apellido ("J. Ashby"). */
export function nameKey(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  const last = parts.slice(1).join(' ');
  return `${first.charAt(0).toUpperCase()}. ${last}`.toLowerCase();
}

/**
 * Nombre sin repetir "inicial + apellido" dentro del plantel. No consume azar: si el sorteado choca, corre el
 * apellido (y si hiciera falta el nombre) al siguiente de la lista, así la secuencia del RNG queda intacta.
 */
export function uniqueName(name: string, squad: readonly { name: string }[] | undefined): string {
  if (!squad || squad.length === 0) return name;
  const taken = new Set(squad.map((p) => nameKey(p.name)));
  if (!taken.has(nameKey(name))) return name;
  const [first = FIRST[0], ...rest] = name.trim().split(/\s+/);
  const last = rest.join(' ');
  const li = Math.max(0, (LAST as readonly string[]).indexOf(last));
  const fi = Math.max(0, (FIRST as readonly string[]).indexOf(first));
  for (let f = 0; f < FIRST.length; f++) {
    const fn = f === 0 ? first : (FIRST[(fi + f) % FIRST.length] as string);
    for (let l = f === 0 ? 1 : 0; l < LAST.length; l++) {
      const candidate = `${fn} ${LAST[(li + l) % LAST.length] as string}`;
      if (!taken.has(nameKey(candidate))) return candidate;
    }
  }
  return name;
}

export const POSITIONS: readonly Pos[] = ['POR', 'DEF', 'MED', 'DEL'];
/** Composición estándar de 20 jugadores (11 titulares + 9 suplentes). */
export const STANDARD_ROSTER: readonly Pos[] = [
  'POR', 'POR', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'MED', 'MED',
  'MED', 'MED', 'MED', 'MED', 'DEL', 'DEL', 'DEL', 'DEL', 'MED', 'DEF',
];

export const clampOvr = (v: number): number => Math.max(20, Math.min(99, Math.round(v)));

export interface MakePlayerOpts {
  pos: Pos;
  ovr: number;
  age: number;
  tier: Tier;
  pot?: number;
  wageMult?: number;
  years?: number;
  /** Plantel donde entra: evita repetir "inicial + apellido" (no cambia el azar). */
  squad?: readonly Player[];
}

export function makePlayer(g: Game, o: MakePlayerOpts): Player {
  const rng = g.rng;
  const ovr = clampOvr(o.ovr);
  const growth = o.age <= 21 ? int(rng, 4, 16) : o.age <= 24 ? int(rng, 1, 8) : o.age <= 28 ? int(rng, 0, 3) : 0;
  const pot = clampOvr(Math.max(ovr, o.pot ?? ovr + growth));
  const [ymin, ymax] = TIERS[o.tier].contractYears;
  return {
    id: g.nextId++,
    name: uniqueName(personName(rng), o.squad),
    pos: o.pos,
    age: o.age,
    ovr,
    pot,
    wage: Math.round(wRef(ovr) * (o.wageMult ?? 1)),
    years: o.years ?? int(rng, ymin, ymax),
    bonuses: true,
    clause: null,
    relegationCut: false,
    morale: int(rng, 58, 70),
    personality: weighted(rng, PLAYERS.personality) as Personality,
    injury: 0,
    adaptDelta: 0,
    adaptLeft: 0,
    underpaid: false,
    noRenew: false,
    wantsOut: false,
    paid: 0,
    loanFrom: null,
    loanShare: 1,
    youth: false,
    apps: 0,
    goals: 0,
    leagueApps: 0,
    leagueGoals: 0,
    careerApps: 0,
    careerGoals: 0,
    seasonsAtClub: 0,
  };
}

export function randomAge(rng: RngState): number {
  return Math.round(Math.max(17, Math.min(35, 26 + normal(rng) * 4)));
}

/**
 * Plantel estándar de 20: 11 titulares alrededor del OVR del equipo y 9 suplentes ~5 abajo.
 * Su masa salarial a W_ref cae entre 95 % y 105 % de la masa semanal de la división (invariante 3).
 */
export function standardSquad(g: Game, tier: Tier, teamOvr: number): Player[] {
  const out: Player[] = [];
  STANDARD_ROSTER.forEach((pos, i) => {
    const starter = i < 2 ? i === 0 : isStarterSlot(i);
    const ovr = starter
      ? teamOvr + range(g.rng, -PLAYERS.starterSpread, PLAYERS.starterSpread)
      : reserveOvr(teamOvr) + range(g.rng, -PLAYERS.reserveSpread, PLAYERS.reserveSpread);
    out.push(makePlayer(g, { pos, ovr, age: randomAge(g.rng), tier, squad: out }));
  });
  return out;
}

/** Índices de STANDARD_ROSTER que son titulares en el 1-4-4-2. */
function isStarterSlot(i: number): boolean {
  return (i >= 2 && i <= 5) || (i >= 8 && i <= 11) || i === 14 || i === 15;
}

/** Jugadores cedidos a otros clubes (partidas viejas: ninguno). */
export const loansOut = (club: Club): Player[] => club.loanedOut ?? [];

/** Masa salarial semanal: plantel (cedidos entrantes a su %) + la parte que se sigue pagando de los cedidos salientes. */
export function weeklyWages(club: Club): number {
  const own = club.squad.reduce((s, p) => s + p.wage * (p.loanFrom ? p.loanShare : 1), 0);
  // Cedidos salientes: el destino cubre `loanCover`; partidas viejas sin el campo, la mitad de siempre.
  return own + loansOut(club).reduce((s, p) => s + p.wage * (1 - (p.loanCover ?? PLAYERS.loanWageShare)), 0);
}

/* ------------------------------------------------------------------ */
/* Mejor XI                                                            */
/* ------------------------------------------------------------------ */
export interface XISlot {
  player: Player | null;
  pos: Pos;
  eff: number;
}

export interface XIOptions {
  /** Planificación y estatus: el cansancio no existe (ni para elegir ni para rendir). */
  ignoreLoad?: boolean;
  /** Cuánto cuida el DT a los cansados al elegir (`'usual'` = juegan los habituales aunque estén cansados). */
  rotation?: Rotation | 'usual';
  /** Jugadores que van al final de la fila (equipo de suplentes de la Copa): puntos que se suman al ordenar. */
  bias?: (p: Player) => number;
}

/** OVR que rinde hoy: el propio, la adaptación y el cansancio (salvo `ignoreLoad`). */
export function effectiveOvr(p: Player, opts: XIOptions = {}): number {
  return p.ovr + (p.adaptLeft > 0 ? p.adaptDelta : 0) - (opts.ignoreLoad ? 0 : loadPenalty(p));
}

/**
 * Arquero juvenil de emergencia: cubre el arco si no queda ningún arquero sano, para que ningún partido ni
 * simulación se trabe. No entra al plantel (id negativo, sin sueldo) y juega con el OVR mínimo de la división
 * menos `INJURIES.emergencyKeeperGap`.
 */
export function emergencyKeeper(club: Club): Player {
  const ovr = Math.max(1, TIERS[club.tier].ovrMin - INJURIES.emergencyKeeperGap);
  return {
    id: -1,
    name: 'Juvenil de emergencia',
    pos: 'POR',
    age: 17,
    ovr,
    pot: ovr,
    wage: 0,
    years: 0,
    bonuses: false,
    clause: null,
    relegationCut: false,
    morale: MATCH.moral.center,
    personality: 'Profesional',
    injury: 0,
    adaptDelta: 0,
    adaptLeft: 0,
    underpaid: false,
    noRenew: false,
    wantsOut: false,
    paid: 0,
    loanFrom: null,
    loanShare: 1,
    youth: true,
    apps: 0,
    goals: 0,
    careerApps: 0,
    careerGoals: 0,
    seasonsAtClub: 0,
  };
}

/**
 * El once que sale a jugar: los sanos, por lo que rinden hoy (con cansancio) y con el cuidado que pide el club
 * (`club.rotation`; la IA no lo cambia). `eff` es siempre el rendimiento real, nunca el orden de preferencia.
 */
export function bestXI(club: Club, opts: XIOptions = {}): XISlot[] {
  const rotation = opts.rotation ?? club.rotation ?? LOAD.rotation.default;
  const rank = (p: Player): number => {
    let v = effectiveOvr(p, opts);
    // 'usual' = mandan los habituales: se deshace el castigo del cansancio solo para ordenar.
    if (!opts.ignoreLoad) v = rotation === 'usual' ? v + loadPenalty(p) : v - restConcern(p, rotation);
    return v + (opts.bias?.(p) ?? 0);
  };
  const avail = club.squad.filter((p) => p.injury <= 0);
  const used = new Set<number>();
  const out: XISlot[] = [];
  for (const pos of POSITIONS) {
    const k = MATCH.formation[pos];
    const cands = avail.filter((p) => p.pos === pos).sort((a, b) => rank(b) - rank(a));
    for (let i = 0; i < k; i++) {
      const c = cands[i];
      if (c) {
        used.add(c.id);
        out.push({ player: c, pos, eff: effectiveOvr(c, opts) });
      } else if (pos === 'POR') {
        const e = emergencyKeeper(club);
        out.push({ player: e, pos, eff: e.ovr });
      } else out.push({ player: null, pos, eff: 0 });
    }
  }
  for (const slot of out) {
    if (slot.player) continue;
    const f = avail.filter((p) => !used.has(p.id)).sort((a, b) => rank(b) - rank(a))[0];
    if (f) {
      used.add(f.id);
      slot.player = f;
      slot.eff = effectiveOvr(f, opts) - MATCH.outOfPosition;
    } else slot.eff = MATCH.missingPlayer;
  }
  return out;
}

/**
 * Los titulares habituales de hoy: el mejor once sano sin mirar el cansancio. Es lo que vale para moral, sueldos,
 * ídolos y avisos (que descanse una fecha no lo saca de titular).
 */
export const usualXI = (club: Club): XISlot[] => bestXI(club, { ignoreLoad: true });

/**
 * XI de planificación: el mejor once contando como disponibles a los lesionados que vuelven pronto
 * (`INJURIES.planningHorizon`) y sin cansancio. Lo usan el DT y la IA para fichar, vender y pagar: una baja corta no es un hueco
 * del plantel. Los partidos usan `bestXI` (solo sanos).
 */
export function plannedXI(club: Club): XISlot[] {
  const squad = club.squad.map((p) => (p.injury > 0 && p.injury <= INJURIES.planningHorizon ? { ...p, injury: 0 } : p));
  const byId = new Map(club.squad.map((p) => [p.id, p]));
  // Devuelve los jugadores reales (no las copias) para que los ids y referencias sigan siendo los del plantel.
  return usualXI({ ...club, squad }).map((x) => ({ ...x, player: x.player ? (byId.get(x.player.id) ?? x.player) : null }));
}

export function xiOvr(xi: XISlot[]): number {
  return xi.reduce((s, x) => s + x.eff, 0) / xi.length;
}

export function teamOvr(club: Club): number {
  return xiOvr(bestXI(club));
}

export function xiMorale(xi: XISlot[]): number {
  const ps = xi.filter((x) => x.player);
  if (ps.length === 0) return 50;
  return ps.reduce((s, x) => s + (x.player as Player).morale, 0) / ps.length;
}

/* ------------------------------------------------------------------ */
/* DT                                                                  */
/* ------------------------------------------------------------------ */
const STYLES: readonly Style[] = ['Posesión', 'Mixto', 'Directo'];

export function makeManager(rng: RngState, tier: Tier, quality = 0): Manager {
  const mean = MANAGER_MARKET.levelBase + (6 - tier) * MANAGER_MARKET.levelPerTier + quality;
  const attr = (): number => Math.max(1, Math.min(99, Math.round(mean + normal(rng) * 8)));
  const C = attr();
  const M = attr();
  const S = attr();
  return {
    name: personName(rng),
    age: int(rng, 34, 62),
    C,
    M,
    S,
    pot: Math.min(99, Math.max(C, M, S) + int(rng, 8, 30)),
    style: pick(rng, STYLES),
    confidence: 60,
    lastCourseSeason: 0,
    styleAdaptLeft: 0,
    years: MANAGER.contractYears,
  };
}

/* ------------------------------------------------------------------ */
/* Evolución anual                                                     */
/* ------------------------------------------------------------------ */
export function developPlayer(rng: RngState, p: Player, coachC: number, academy: number): void {
  p.age += 1;
  // El centro de entrenamiento puede sumar coaching al del DT, pero nunca pasa del tope (el DT solo llega a 99).
  const coach = DEVELOPMENT.coachBase + Math.min(coachC, FACILITIES.training.coachCap) / DEVELOPMENT.coachDiv;
  const band = DEVELOPMENT.curve.find((r) => p.age <= r.upTo) ?? DEVELOPMENT.curve[DEVELOPMENT.curve.length - 1]!;
  let d = range(rng, band.min, band.max);
  if (d > 0) {
    d *= coach * (p.youth ? 1 + academy * DEVELOPMENT.academyYouthK : 1);
    d = Math.min(d, Math.max(0, p.pot - p.ovr));
  }
  p.ovr = clampOvr(p.ovr + d);
  if (p.ovr > p.pot) p.pot = p.ovr;
}

export function retires(rng: RngState, p: Player): boolean {
  if (p.age >= PLAYERS.retireAlways) return true;
  if (p.age < PLAYERS.retireFrom) return false;
  return chance(rng, (p.age - PLAYERS.retireFrom + 1) * 0.25);
}

export function youthPlayer(g: Game, club: Club, pos: Pos): Player {
  const base = tierMid(club.tier) - 13 + academyYouthOvr(club.stadium.academy);
  const p = makePlayer(g, {
    pos,
    ovr: base + range(g.rng, -4, 4),
    age: int(g.rng, 16, 18),
    tier: club.tier,
    years: 3,
    squad: club.squad,
  });
  p.pot = clampOvr(p.ovr + int(g.rng, 8, 22) + club.stadium.academy);
  p.youth = true;
  p.wage = Math.round(wRef(p.ovr) * PLAYERS.youthWageShare);
  return p;
}

/** Posición más necesitada según la composición estándar. */
export function neededPosition(club: Club): Pos {
  const want: Record<Pos, number> = { POR: 2, DEF: 7, MED: 7, DEL: 4 };
  let best: Pos = 'MED';
  let gap = -Infinity;
  const keepers = club.squad.filter((p) => p.pos === 'POR').length;
  for (const pos of POSITIONS) {
    if (pos === 'POR' && keepers >= VISUAL_POLISH.startKeepers.max) continue;
    const g2 = (want[pos] - club.squad.filter((p) => p.pos === pos).length) / want[pos];
    if (g2 > gap) {
      gap = g2;
      best = pos;
    }
  }
  return best;
}

/**
 * Plantel inicial del usuario con 2–3 arqueros (nunca 4): los arqueros que sobran (los de menor OVR) pasan a la
 * posición más necesitada. Solo cambia la posición, sin tocar el azar ni el resto del plantel.
 */
export function capStartKeepers(club: Club): void {
  const keepers = club.squad.filter((p) => p.pos === 'POR' && !p.loanFrom).sort((a, b) => a.ovr - b.ovr || b.id - a.id);
  const extra = keepers.length - VISUAL_POLISH.startKeepers.max;
  for (let i = 0; i < extra; i++) (keepers[i] as Player).pos = neededPosition(club);
}
