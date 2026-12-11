import type { RngState } from './rng';
import type { ApprovalBandName, Tier } from './tiers.config';

export type { Tier } from './tiers.config';

export type Pos = 'POR' | 'DEF' | 'MED' | 'DEL';
export type Personality = 'Leal' | 'Profesional' | 'Ambicioso';
export type Style = 'Posesión' | 'Mixto' | 'Directo';
export type Directive = 'Formar y Vender' | 'Equilibrado' | 'Ganar Ya';
export type Result = 'G' | 'E' | 'P';
export type Comp = 'Liga' | 'Copa' | 'Playoff';

/* ------------------------------------------------------------------ */
/* Identidad de clubes y escudos                                       */
/* ------------------------------------------------------------------ */
export type CrestShape = 'escudo' | 'circulo' | 'rombo' | 'hexagono' | 'estandarte';
export type CrestPattern = 'liso' | 'franjas' | 'aros' | 'banda' | 'mitades' | 'chevron' | 'cuartos' | 'cruz';
export type CrestEmblem = 'ninguno' | 'estrella' | 'pelota' | 'corona' | 'torre';

export interface Crest {
  shape: CrestShape;
  pattern: CrestPattern;
  emblem: CrestEmblem;
  primary: string;
  secondary: string;
  initials: string;
}

export interface ClubIdentity {
  id: string;
  name: string;
  short: string;
  primary: string;
  secondary: string;
  crest: Crest;
}

const TOWNS = [
  'Larkworth', 'Kestrel Vale', 'Dunmere', 'Fernhall', 'Ashcombe', 'Brackenford', 'Coldmere', 'Thornwick',
  'Hollowmere', 'Ravensby', 'Elderfield', 'Marlwick', 'Saltmarsh', 'Ironholt', 'Grayhaven', 'Wexley',
  'Brindlecombe', 'Holmcastle', 'Calderwick', 'Penhallow', 'Stonemoor', 'Ashgrove', 'Redcastle', 'Westmarch',
  'Eastwold', 'Northcombe', 'Southmere', 'Kingsreach', 'Queensholt', 'Fallowmere', 'Briarwood', 'Copperton',
  'Millhaven', 'Oakhurst', 'Elmswick', 'Rookhaven', 'Sandholme', 'Harrowdene', 'Whitmoor', 'Blackmere',
  'Silverholt', 'Goldmoor', 'Cressford', 'Wyvernhurst', 'Lindenford', 'Mossbury', 'Heathwick', 'Pellingham',
  'Corringdale', 'Tamberley', 'Quarrydale', 'Rushcombe', 'Bellhaven', 'Fenmarsh', 'Gravemoor', 'Hawkmere',
  'Ivyholt', 'Juniper Vale', 'Kettlecombe', 'Lowmarsh', 'Midvale', 'Newmere', 'Oldmoor', 'Pinewold',
  'Ravenholt', 'Sheldwick', 'Tidewater', 'Underholt', 'Valemouth', 'Wraxford', 'Yarrowby', 'Amberholt',
  'Birchmoor', 'Cobbleford', 'Drayholt', 'Embervale', 'Foxbridge', 'Glenmarsh', 'Hillcrest', 'Inglemoor',
  'Jessingham', 'Kilnworth', 'Langholt', 'Morrowfield', 'Nethercombe', 'Orchardleigh', 'Penbrook', 'Quillford',
  'Riverstead', 'Stagmoor', 'Tollbridge', 'Umberford', 'Vintonby', 'Wolfhampton', 'Yewcastle', 'Alderbrook',
  'Barrowmere', 'Crowmere', 'Dovecombe', 'Eaglesford', 'Fairmoor', 'Greywick', 'Hartmere', 'Ingleworth',
  'Kestwick', 'Lanthorne', 'Marbrook', 'Norholt', 'Ostermoor', 'Piperstead', 'Ryecombe', 'Shalebridge',
  'Tarnwick', 'Upperfold', 'Wardleigh', 'Bramblegate', 'Cinderholt', 'Dewmarsh', 'Fernworth', 'Gannetby',
] as const;

const SUFFIXES = [
  'Town', 'United', 'City', 'Rovers', 'Athletic', 'Wanderers', 'Albion', 'FC', 'Borough', 'County', 'Rangers', 'Harriers',
] as const;

const PALETTE = [
  ['#C8102E', '#FFFFFF'], ['#1D428A', '#FFFFFF'], ['#00843D', '#FFD100'], ['#FFD100', '#111111'],
  ['#6CACE4', '#1D2D5C'], ['#7A263A', '#9BC4E2'], ['#F26722', '#111111'], ['#111111', '#FFFFFF'],
  ['#FFFFFF', '#C8102E'], ['#00205B', '#E03A3E'], ['#5B2A86', '#F2C230'], ['#00A3AD', '#FFFFFF'],
  ['#8B1E1E', '#F2C230'], ['#2E7D32', '#FFFFFF'], ['#E03A3E', '#111111'], ['#FFFFFF', '#1D428A'],
  ['#B0B7BC', '#C8102E'], ['#F2C230', '#1D428A'], ['#0B6E4F', '#F5F0E1'], ['#3A1F5D', '#FFFFFF'],
] as const;

const SHAPES: readonly CrestShape[] = ['escudo', 'circulo', 'rombo', 'hexagono', 'estandarte'];
const PATTERNS: readonly CrestPattern[] = ['liso', 'franjas', 'aros', 'banda', 'mitades', 'chevron', 'cuartos', 'cruz'];
const EMBLEMS: readonly CrestEmblem[] = ['ninguno', 'estrella', 'pelota', 'corona', 'torre'];

function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter((w) => w !== 'FC')
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

/** 120 clubes ingleses ficticios con colores y geometría de escudo. Determinístico. */
export const CLUBS: readonly ClubIdentity[] = TOWNS.map((town, i) => {
  const suffix = SUFFIXES[(i * 7 + 3) % SUFFIXES.length] as string;
  const name = suffix === 'FC' ? `${town} FC` : `${town} ${suffix}`;
  const pal = PALETTE[(i * 11 + 5) % PALETTE.length] as readonly [string, string];
  const short = town.replace(/\s+/g, '').slice(0, 3).toUpperCase();
  return {
    id: `c${String(i + 1).padStart(3, '0')}`,
    name,
    short,
    primary: pal[0],
    secondary: pal[1],
    crest: {
      shape: SHAPES[(i * 3) % SHAPES.length] as CrestShape,
      pattern: PATTERNS[(i * 5 + 1) % PATTERNS.length] as CrestPattern,
      emblem: EMBLEMS[(i * 2 + (i >> 3)) % EMBLEMS.length] as CrestEmblem,
      primary: pal[0],
      secondary: pal[1],
      initials: initialsOf(name),
    },
  };
});

/* ------------------------------------------------------------------ */
/* Personas                                                            */
/* ------------------------------------------------------------------ */
export interface Player {
  id: number;
  name: string;
  pos: Pos;
  age: number;
  ovr: number;
  pot: number;
  wage: number;
  years: number;
  bonuses: boolean;
  clause: number | null;
  relegationCut: boolean;
  morale: number;
  personality: Personality;
  injury: number;
  adaptDelta: number;
  adaptLeft: number;
  underpaid: boolean;
  noRenew: boolean;
  wantsOut: boolean;
  /** Fee pagado al ficharlo (0 si libre o cantera). */
  paid: number;
  /** Club de origen si está cedido. */
  loanFrom: string | null;
  loanShare: number;
  /** Club al que está cedido (solo jugadores en `Club.loanedOut`). */
  loanTo?: string | null;
  youth: boolean;
  apps: number;
  goals: number;
}

export interface Manager {
  name: string;
  age: number;
  C: number;
  M: number;
  S: number;
  pot: number;
  style: Style;
  confidence: number;
  lastCourseSeason: number;
  styleAdaptLeft: number;
}

/* ------------------------------------------------------------------ */
/* Club                                                                */
/* ------------------------------------------------------------------ */
export type SponsorKind = 'high1' | 'fixed3' | 'objective';

export interface Contract {
  name: string;
  kind: SponsorKind | 'naming';
  annual: number;
  yearsLeft: number;
  bonus: number;
  /** Puesto máximo para cobrar el bono (sponsor por objetivos). */
  target: number | null;
}

export type AiProfile = 'Agresivo' | 'Equilibrado' | 'Austero';

export interface Loan {
  principal: number;
  weekly: number;
  weeksLeft: number;
}

export type WorkKind = 'capacity' | 'comfort' | 'academy';
export interface Work {
  kind: WorkKind;
  weeksLeft: number;
  cost: number;
  amount: number;
}

export interface Stadium {
  capacity: number;
  comfort: number;
  academy: number;
  works: Work[];
}

export type LedgerKey =
  | 'tv'
  | 'tvMerit'
  | 'sponsor'
  | 'merch'
  | 'naming'
  | 'seasonTickets'
  | 'gate'
  | 'hospitality'
  | 'cup'
  | 'prizes'
  | 'transfersIn'
  | 'wages'
  | 'bonuses'
  | 'infra'
  | 'interest'
  | 'transfersOut'
  | 'signing'
  | 'severance'
  | 'loans'
  | 'fines'
  | 'works'
  | 'course'
  | 'continental';

export type Ledger = Partial<Record<LedgerKey, number>>;

export interface ClubStats {
  promotions: number;
  relegations: number;
  titles: number;
  cups: number;
  contagions: number;
  administrations: number;
  underpaidCapped: number;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  primary: string;
  secondary: string;
  crest: Crest;
  stature: number;
  tier: Tier;
  isUser: boolean;
  squad: Player[];
  manager: Manager;
  balance: number;
  fanbase: number;
  reputation: number;
  approval: number;
  boycottStreak: number;
  worksApproval: number;
  pricing: { p: number; d: number };
  seasonTickets: number;
  stadium: Stadium;
  sponsor: Contract | null;
  naming: Contract | null;
  loans: Loan[];
  directive: Directive;
  transferBudget: number;
  wageBudget: number;
  adminWeeksLeft: number | null;
  /** División anterior durante la temporada siguiente a un descenso (paracaídas del tope de deuda). */
  parachute: Tier | null;
  /** Perfil de riesgo del dueño (clubes IA). Partidas viejas sin perfil: Equilibrado. */
  aiProfile?: AiProfile;
  /** Juveniles cedidos a otros clubes: fuera del cupo del plantel, vuelven al cierre de la temporada. */
  loanedOut?: Player[];
  fatigue: number;
  form: Result[];
  ledger: Ledger;
  seasonNet: number[];
  pointsDeduction: number;
  contagionCooldown: number;
  expectedRank: number;
  stats: ClubStats;
}

/* ------------------------------------------------------------------ */
/* Competencias                                                        */
/* ------------------------------------------------------------------ */
export interface TableRow {
  id: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface SideFactors {
  base: number;
  moral: number;
  form: number;
  tactic: number;
  home: number;
  physical: number;
}

export interface Bars {
  /** Calidad Base XI. */
  base: number;
  /** Moral + Forma. */
  moraleForm: number;
  /** Táctica + Localía + Físico. */
  tacticHomePhysical: number;
  total: number;
  detail: SideFactors;
}

export interface MatchResult {
  comp: Comp;
  round: string;
  home: string;
  away: string;
  hg: number;
  ag: number;
  neutral: boolean;
  pens: { home: number; away: number } | null;
  winner: string | null;
  lambdas: [number, number];
  bars: { home: Bars; away: Bars };
  attendance: number | null;
}

export interface CupState {
  round: number;
  alive: string[];
  winner: string | null;
  eliminated: Record<string, string>;
}

export interface PlayoffState {
  seeds: string[];
  finalists: string[];
  winner: string | null;
}

/* ------------------------------------------------------------------ */
/* Decisiones                                                          */
/* ------------------------------------------------------------------ */
export interface DecisionOption {
  id: string;
  label: string;
  consequence: string;
}

export type ProposalKind = 'transfer' | 'free' | 'loan';

export interface TransferProposal {
  kind: ProposalKind;
  player: Player;
  fromClub: string | null;
  fee: number;
  wage: number;
  years: number;
  signingBonus: number;
  round: number;
}

export interface Bid {
  clubId: string;
  playerId: number;
  amount: number;
}

interface DecisionBase {
  id: number;
  title: string;
  body: string;
  options: DecisionOption[];
  defaultOption: string;
  expires: number;
}

export type Decision =
  | (DecisionBase & { kind: 'sponsor'; offers: Contract[] })
  | (DecisionBase & { kind: 'naming'; offer: Contract })
  | (DecisionBase & { kind: 'proposal'; proposal: TransferProposal })
  | (DecisionBase & { kind: 'bid'; bid: Bid })
  | (DecisionBase & { kind: 'renewal'; playerId: number; ask: number; years: number });

export interface NewsItem {
  season: number;
  week: number;
  text: string;
}

export interface SeasonSummary {
  season: number;
  year: number;
  tier: Tier;
  position: number;
  points: number;
  promoted: boolean;
  relegated: boolean;
  cup: string;
  net: number;
  balance: number;
  approval: number;
}

export interface WeekReport {
  season: number;
  week: number;
  matches: MatchResult[];
  news: string[];
  income: number;
  expense: number;
}

export interface GameOptions {
  userInCup: boolean;
}

export interface Game {
  version: 1;
  seed: number;
  rng: RngState;
  season: number;
  year: number;
  week: number;
  userId: string;
  clubs: Record<string, Club>;
  divisions: Record<Tier, string[]>;
  fixtures: Record<Tier, [string, string][][]>;
  tables: Record<Tier, Record<string, TableRow>>;
  cup: CupState;
  playoffs: Record<Tier, PlayoffState | null>;
  continental: string[];
  decisions: Decision[];
  news: NewsItem[];
  history: SeasonSummary[];
  lastReport: WeekReport | null;
  nextId: number;
  gameOver: { reason: string; season: number; week: number } | null;
  options: GameOptions;
}

export type { ApprovalBandName };
