import type { RngState } from './rng';
import type { ApprovalBandName, Tier } from './tiers.config';

export type { Tier } from './tiers.config';

export type Pos = 'POR' | 'DEF' | 'MED' | 'DEL';
export type Personality = 'Leal' | 'Profesional' | 'Ambicioso';
export type Style = 'Posesión' | 'Mixto' | 'Directo';
export type Directive = 'Formar y Vender' | 'Equilibrado' | 'Ganar Ya';
export type Result = 'G' | 'E' | 'P';
export type Comp = 'Liga' | 'Copa' | 'Playoff' | 'Continental';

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

/**
 * 120 identidades ficticias con colores y geometría de escudo. Determinístico.
 * Al crear la partida, los clubes de la IA toman su identidad real de `clubs.catalog.ts`;
 * el club del usuario conserva esta identidad ficticia.
 */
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
  /** Parte del sueldo que cubre el club destino de una cesión saliente (partidas viejas: sin campo = PLAYERS.loanWageShare). */
  loanCover?: number;
  /** Puesto en venta por el presidente. */
  transferListed?: boolean;
  /** Temporada en que ya se castigó poner en venta a este ídolo (el castigo se aplica una sola vez por temporada). */
  idolListedSeason?: number;
  /** Semanas acumuladas sin entrar en la convocatoria (sano y no cedido): le bajan la moral (`SQUAD.idle`). */
  idleWeeks?: number;
  /** Pidió irse por falta de minutos (se le baja la marca solo cuando vuelve a jugar y recupera la moral). */
  idleOut?: boolean;
  /** Cansancio (0–100, ausente = 0): sube al jugar, baja cada semana (`LOAD`). */
  load?: number;
  /** Sueldo de la renovación aceptada en plena temporada: rige desde la próxima (se aplica en la transición). */
  pendingWage?: number;
  /** Disponible para cesión (marca del presidente): la cesión se confirma desde su ficha, nunca sola. */
  loanListed?: boolean;
  youth: boolean;
  /** Partidos de la temporada en todas las competiciones (liga, copa, play-off y continental). */
  apps: number;
  goals: number;
  /** Partidos y goles de liga de la temporada (premios e ídolos). Opcionales: una partida vieja cae a `apps`/`goals`. */
  leagueApps?: number;
  leagueGoals?: number;
  /** Partidos oficiales jugados en el club actual (solo se cuentan en el club del usuario). */
  careerApps: number;
  /** Goles oficiales en el club actual (solo se cuentan en el club del usuario). */
  careerGoals: number;
  /** Temporadas completas en el club actual (+1 en cada cierre). */
  seasonsAtClub: number;
  /** Fase 3: ídolo del club (se gana al cierre por mérito). */
  isIdol?: boolean;
  /** Fase 3: temporadas en el club como titular (>= 60 % de las fechas de liga). */
  starterSeasons?: number;
  /** Fase 3: ascensos o títulos ganados como titular clave. */
  keySuccesses?: number;
  /** Fase 3: premios de fin de temporada ganados en el club. */
  awards?: PlayerAward[];
  /** Fase 3: multiplicador del valor de mercado por un premio (vale la temporada siguiente). */
  valueBoost?: number;
  /** Más opciones: acuerdo de reventa de una venta del club del usuario (ver `reventa.ts`). */
  resale?: ResaleDeal;
}

/** «Vender con % de reventa»: el club `to` cobra `share` de la ganancia (hasta `cap`) si el comprador vende al jugador antes de `until`. */
export interface ResaleDeal {
  /** Club que cobra (el del usuario que vendió). */
  to: string;
  /** Fracción de la ganancia que cobra. */
  share: number;
  /** Lo que pagó el comprador (ya con el descuento). */
  base: number;
  /** Valor de mercado del jugador en la división del vendedor el día de la venta (referencia para tasar). */
  ref: number;
  /** División en la que se tasa. */
  tier: Tier;
  /** Tope de lo que se puede cobrar. */
  cap: number;
  /** Cierre de esa temporada: si no lo vendieron, se tasa a su valor de mercado. */
  until: number;
}

export type AwardKind = 'Goleador de la División' | 'Mejor Jugador de la División' | 'Jugador de la Hinchada';

export interface PlayerAward {
  kind: AwardKind;
  season: number;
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
  /** Años de contrato que le quedan (0 al vencer en el cierre). */
  years: number;
  /** Fase 3: temporadas completas en el club. */
  seasonsAtClub?: number;
  /** Fase 3: ex-ídolo del club como jugador. */
  exIdol?: boolean;
  /** Primer DT elegido: múltiplo del sueldo estándar de la división. Sin campo = estándar (incluido en staff). */
  wageFactor?: number;
  /**
   * Fase 4.5: sueldo semanal fijado al firmar (o renovar) con el club del usuario, en libras. Mientras dure el contrato no
   * sigue a la división (sube y baja de categoría sin cambiarle el sueldo); solo se reprecia al renovar o cambiar de DT.
   * Sin campo (partidas viejas, DT de la IA): sueldo estándar de la división × `wageFactor`.
   */
  contractWage?: number;
  /** Primer DT elegido: multiplicador de las caídas de confianza por partido. Sin campo = 1. */
  patience?: number;
  /** Mercado de DTs: interino a cargo mientras el presidente elige (solo el club del usuario). */
  interim?: boolean;
  /** Robo de DT · «que se vaya a fin de temporada»: se queda hasta el cierre, resta en el banco y al cierre se va. */
  leaving?: { suitorId: string; clause: number };
  /** Capacitación en curso: ya pagada; se completa al terminar sus semanas (se pierde si el DT se va antes). */
  course?: ManagerCourse;
}

export interface ManagerCourse {
  season: number;
  /** Semanas que faltan para completarla (1 = termina al cerrar la semana actual). */
  weeksLeft: number;
  cost: number;
  /** Mejora que suma al completarla (sorteada al inscribirlo; se topea en el potencial al aplicarla). */
  gain: { C: number; M: number; S: number };
}

/** Club sin DT: el interino asumió y corre el plazo para elegir reemplazo (solo el club del usuario). */
export interface ManagerSearch {
  /** Temporada y primera semana con el interino a cargo (si asumió en el cierre: semana 1 de la temporada siguiente). */
  season: number;
  firstWeek: number;
}

/* ------------------------------------------------------------------ */
/* Club                                                                */
/* ------------------------------------------------------------------ */
export type SponsorKind = 'high1' | 'fixed3' | 'objective' | 'step2' | 'local';

export interface Contract {
  name: string;
  kind: SponsorKind | 'naming';
  annual: number;
  yearsLeft: number;
  bonus: number;
  /** Puesto máximo para cobrar el bono (sponsor por objetivos). */
  target: number | null;
  /** Bloque 5 · Fase 2: cláusula de descenso del sponsor que sigue al éxito (fracción que se pierde del anual si se desciende). */
  relegationCut?: number;
  /** Más opciones: pago único al firmar (naming con adelanto en caja). Ausente = 0. */
  upfront?: number;
  /** Más opciones: golpe de aprobación al firmar el naming (ausente: `ECONOMY.namingApprovalHit`). */
  approvalHit?: number;
}

export type AiProfile = 'Agresivo' | 'Equilibrado' | 'Austero';

/** Resultado FFP de una temporada: neto operativo + traspasos, sin obras de infraestructura ni cantera. */
export interface FfpSeason {
  season: number;
  tier: Tier;
  net: number;
}

export interface ClubRecords {
  biggestWin: { gf: number; ga: number; opponent: string; season: number } | null;
  recordAttendance: { attendance: number; opponent: string; season: number } | null;
  recordSale: { player: string; amount: number; season: number } | null;
  recordSigning: { player: string; amount: number; season: number } | null;
  allTimeTopScorer: { playerId: number; name: string; goals: number } | null;
  allTimeTopApps: { playerId: number; name: string; apps: number } | null;
  /** Fase 3: eliminaciones en Copa Nacional de clubes 2+ divisiones arriba. */
  giantKillings: GiantKilling[];
}

export interface GiantKilling {
  season: number;
  round: string;
  opponent: string;
  opponentTier: Tier;
  ourTier: Tier;
  score: string;
}

/**
 * Préstamo bancario de cuota fija. Cada cuota (`weekly`) se separa en capital (`principal / ECONOMY.loanWeeks`) e
 * interés (el resto): ver `loanWeeklyCapital`. Sin campos nuevos: las partidas viejas se separan igual.
 */
export interface Loan {
  principal: number;
  weekly: number;
  weeksLeft: number;
  /** Plazo total en semanas (ausente = `ECONOMY.loanWeeks`, el préstamo bancario). El de rescate dura `RESCUE.prestamo.weeks`. */
  weeks?: number;
}

export type WorkKind = 'capacity' | 'comfort' | 'academy' | 'catering' | 'shop' | FacilityKind;

/** Bloque 5 · instalaciones del club (solo el usuario): centro de entrenamiento, área médica, museo y estacionamiento. */
export type FacilityKind = 'training' | 'medical' | 'museum' | 'parking';
export interface Work {
  kind: WorkKind;
  weeksLeft: number;
  cost: number;
  amount: number;
  /** Gastronomía y tienda: OpEx semanal del nivel que se suma al terminar. */
  opex?: number;
  /** Bloque 5 · Fase 2: tamaño de la ampliación de tribunas (ausente = obra vieja de paso único). */
  size?: ExpansionSize;
  /** Bloque 5 · Fase 2: butacas cerradas mientras dura la obra (vuelven al terminar). */
  closed?: number;
}

export type PitchCare = 'reducido' | 'estandar' | 'intensivo';
export type VenueKind = 'catering' | 'shop';
/** Gastronomía o tienda: nivel (0–3) y OpEx semanal fijo acumulado. */
export interface Venue {
  level: number;
  opex: number;
}

export interface Stadium {
  capacity: number;
  comfort: number;
  academy: number;
  works: Work[];
  /** Estado del césped (0–1). Partidas viejas: sin campo = `PITCH.start`. */
  pitch?: number;
  /** Cuidado del césped (partidas viejas: estándar). */
  pitchCare?: PitchCare;
  /** Ya se avisó que el césped bajó de `PITCH.warnBelow` (se limpia al volver a subir). */
  pitchLow?: boolean;
  /** Gastronomía / cantina (solo el usuario; ausente = nivel 0). */
  catering?: Venue;
  /** Tienda / merchandising (solo el usuario; ausente = nivel 0). */
  shop?: Venue;
  /** Bloque 5 · instalaciones (solo el usuario; ausente = nivel 0): nivel construido y mantenimiento semanal fijado al construir. */
  training?: Venue;
  medical?: Venue;
  museum?: Venue;
  parking?: Venue;
  /** Bloque 5 · Fase 2: butacas de la tribuna temporal (se desarma al cerrar la temporada; ausente = 0). */
  tempSeats?: number;
}

/** Nivel de la promesa pública sobre la escalera del objetivo. */
export type PromiseLevel = 'cumplir' | 'superar' | 'maxima';

export type LedgerKey =
  | 'tv'
  | 'tvMerit'
  /** Bloque 5 · Premios: premio por ascenso (ingreso único del cierre, fuera del FFP). */
  | 'promoPrize'
  | 'sponsor'
  | 'merch'
  | 'naming'
  | 'seasonTickets'
  | 'gate'
  | 'hospitality'
  /** Bloque 5 · instalaciones: ingreso semanal fijo del museo y tour del estadio. */
  | 'museum'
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
  /** Intereses de los préstamos bancarios (gasto operativo: cuenta en el resultado y en el FFP). */
  | 'loans'
  | 'fines'
  | 'works'
  | 'course'
  | 'continental'
  /** Fase 3: cláusula cobrada cuando otro club se lleva al DT. */
  | 'managerIn'
  /** Bloque 5: colecta de la afición (rescate), ingreso operativo. */
  | 'fanFund'
  /** Campaña en la ciudad (gasto operativo: cuenta en el resultado y en el FFP). */
  | 'campaign'
  | 'agenda'
  /** Fase 3: gestión del DT (blindaje y contratación de un reemplazo). */
  | 'managerOut'
  /** Contrapesos: sueldos e indemnizaciones que se lleva el descenso (gasto único, fuera del FFP: es caja propia, no deuda). */
  | 'relegationCost'
  /** Financiación (fuera de ingresos, egresos, resultado y FFP): capital recibido de un préstamo bancario. */
  | 'loanIn'
  /** Financiación (fuera de ingresos, egresos, resultado y FFP): capital devuelto en las cuotas del préstamo. */
  | 'loanCapital';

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

/** Presupuesto de una ventana de mercado del usuario: techo real de gasto en traspasos y primas. */
export interface WindowBudget {
  season: number;
  /** 0: verano (Sem 1–4); 1: invierno (Sem 24–27). */
  window: 0 | 1;
  tier: import('./tiers.config').BudgetTier;
  total: number;
  /** Elegido por el presidente (false: escalón estándar automático). */
  chosen: boolean;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  /** Nombre corto para vistas apretadas (clubes reales). Ausente en partidas viejas: se usa `name`. */
  displayName?: string;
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
  /** Presupuesto de la ventana actual (solo el club del usuario; ausente en partidas viejas). */
  windowBudget?: WindowBudget;
  /** Sugerencias de salida del DT en la ventana en curso (máx. `EXIT_SUGGESTION.perWindow`; ausente en partidas viejas). */
  exitSuggestions?: { season: number; window: 0 | 1; count: number };
  wageBudget: number;
  adminWeeksLeft: number | null;
  /** División anterior durante la temporada siguiente a un descenso (paracaídas del tope de deuda). */
  parachute: Tier | null;
  /** Perfil de riesgo del dueño (clubes IA). Partidas viejas sin perfil: Equilibrado. */
  aiProfile?: AiProfile;
  /** Juveniles cedidos a otros clubes: fuera del cupo del plantel, vuelven al cierre de la temporada. */
  loanedOut?: Player[];
  /** Rival clásico histórico (simétrico, toda la carrera). */
  rivalClubId: string;
  /** Fase 3: rival deportivo dinámico (solo el club del usuario). */
  sportingRivalId: string | null;
  /** Fase 3: temporada en que nació la rivalidad deportiva. */
  sportingRivalSince: number | null;
  /** Fase 3: temporadas seguidas sin compartir división con el rival deportivo. */
  sportingRivalApart: number;
  /** Fase 3: suba permanente del consumo por espectador (palcos corporativos). */
  consumptionBoost?: number;
  /**
   * Bloque 4: venta extra de camisetas hasta el cierre de la temporada (tanda extra del dilema de camisetas agotadas),
   * como fracción del merchandising. Ausente = 0; se borra al empezar la temporada siguiente.
   */
  merchBoost?: number;
  /**
   * Bloque 5 · Premios: euforia del ascenso para la temporada siguiente (abonados, camisetas, moral y descuento de sueldo
   * que aceptan los jugadores). Se fija en el cierre en que se asciende y se borra en el cierre siguiente.
   */
  euphoria?: { tickets: number; merch: number; morale: number; wage: number };
  /** Campaña en la ciudad (solo el usuario): temporada en que se lanzó y semanas que le quedan (0 = terminada; frena una segunda). */
  campaign?: { season: number; weeksLeft: number; kind?: CampaignKind; merch?: number };
  /** Campaña «Vender la marca»: mejora (fracción) de las próximas ofertas de sponsor; se borra al generarlas. */
  brandPull?: number;
  /** Promesa pública (solo el usuario): una por temporada; se evalúa una sola vez al cierre (`kept` ausente hasta entonces). */
  promise?: { season: number; level: PromiseLevel; kept?: boolean };
  /**
   * Exigencias tras el ascenso (`exigencias.ts`): división a la que subió, primera temporada que juega en ella y el
   * puesto que le tocaba por masa salarial antes de subir la expectativa. Se fija en el cierre en que se asciende y
   * se borra al empezar la segunda temporada en la división nueva.
   */
  risen?: { tier: Tier; season: number; wageRank?: number };
  /** Cómo terminó la última temporada (la lee el sponsor de la pretemporada, `sponsorForma.ts`). Se pisa en cada cierre. */
  lastSeason?: { position: number; expected: number; promoted: boolean; relegated: boolean; cup: string };
  /** Contrapesos del juego tardío (`lateGame.ts`): racha de títulos de liga de N2–N1 (ausente = 0). */
  titleHeat?: number;
  /** Contrapesos del juego tardío: aumento del tope salarial de un rival IA contra el campeón vigente de su división (se fija al cierre; ausente = 0). */
  rivalBoost?: number;
  /** Bloque 5 · Premios: última vez que el club bajó de división (anti-abuso del premio de ascenso repetido). */
  lastRelegation?: { tier: Tier; season: number };
  /** Bloque 5 · Fase 1: medidas de rescate ya usadas esta temporada (se vacía al empezar la siguiente). */
  rescueUsed?: RescueKind[];
  /** Bloque 5: presión de la hinchada por la colecta (múltiplo ≥ 1 de las caídas de aprobación por derrota) hasta el cierre. */
  fanPressure?: number;
  /** Bloque 5: parte de las camisetas cedida por el sponsor auxiliar (0–1) hasta el cierre. */
  merchCut?: number;
  /** Bloque 5: rebaja temporal de sueldos en curso: porcentaje, semanas que quedan y jugadores que aceptaron. */
  wageCut?: { pct: number; weeksLeft: number; ids: number[] };
  /** Cansancio: pedido al DT sobre la rotación (solo el usuario; ausente = equilibrado). */
  rotation?: Rotation;
  /** Cansancio: última vez que se cambió el pedido (para la espera entre cambios). */
  rotationChange?: { season: number; week: number };
  /** Historial FFP (últimas temporadas). */
  ffpHistory: FfpSeason[];
  /** Temporada en la que rige la restricción de mercado por FFP grave (gasto neto en traspasos <= £0). */
  ffpRestrictionSeason: number | null;
  records: ClubRecords;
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
  /** Hinchas por partido (liga): cuántos hinchas sumó o perdió la hinchada de cada club con este resultado. Ausente en partidas viejas. */
  fanDelta?: { home: number; away: number };
  /**
   * Bloque 4: capacidad física del estadio en ese partido (solo partidos de local con taquilla: liga, clásico y copa).
   * Partidas viejas: ausente (`soldOutInfo` responde «no agotado»).
   */
  capacity?: number;
  /** Bloque 5 · Fase 2: taquilla del partido para el local (entradas sueltas + consumo + palcos). Ausente en partidas viejas. */
  gate?: number;
  /** Bloque 4: demanda sin tope de capacidad (redondeada, incluye a los abonados). Ausente en partidas viejas. */
  demand?: number;
  /** Línea de tiempo (solo partidos del usuario): la suma de goles por lado coincide con el marcador. */
  events?: MatchEvent[];
}

export type MatchEventType = 'goal' | 'own_goal' | 'injury';

export interface MatchEvent {
  /** 1..90, o 91..94 en algún gol tardío. */
  minute: number;
  type: MatchEventType;
  /** Lado al que suma el evento (en un gol en contra, el equipo beneficiado). */
  side: 'home' | 'away';
  playerId: number;
  playerName: string;
}

export interface GoalMinutes {
  home: number[];
  away: number[];
}

export interface LiveFixture {
  home: string;
  away: string;
  hg: number;
  ag: number;
  goalMinutes: GoalMinutes;
}

/** Fecha en vivo (fechas 34–38 de la división del usuario): tabla previa + minutos de gol de los 10 partidos. */
export interface LiveMatchday {
  tier: Tier;
  matchday: number;
  preTable: TableRow[];
  fixtures: LiveFixture[];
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
  /** Bloque 5 · Fase 3: máximo que paga el comprador (según su necesidad y su caja). Ausente en ofertas viejas. */
  reserve?: number;
  /** Bloque 5 · Fase 3: por qué ofrece el comprador. */
  need?: 'titular' | 'cobertura' | 'promesa';
  /** Bloque 5 · Fase 3: ya se contraofertó (una sola vez). */
  countered?: boolean;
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
  /** `offer` = la oferta de siempre ('accept'); `offers` = las 3 (ids 'accept', 'accept1', 'accept2'). Ausente en decisiones viejas. */
  | (DecisionBase & { kind: 'naming'; offer: Contract; offers?: Contract[] })
  | (DecisionBase & { kind: 'proposal'; proposal: TransferProposal })
  | (DecisionBase & { kind: 'bid'; bid: Bid })
  | (DecisionBase & { kind: 'renewal'; playerId: number; ask: number; years: number })
  | (DecisionBase & { kind: 'dilemma'; dilemmaId: string; playerId: number | null; rivalId: string | null; amounts: Record<string, number> })
  | (DecisionBase & { kind: 'classicBonus'; rivalId: string; classic: ClassicKind; week: number; amount: number; amounts?: { small: number; medium: number; big: number } })
  | (DecisionBase & { kind: 'cupLineup'; week: number; round: string })
  | (DecisionBase & { kind: 'poaching'; suitorId: string; clause: number; shield: number; swapPlayerId?: number })
  | (DecisionBase & { kind: 'managerPick'; candidates: ManagerCandidate[]; search?: boolean })
  | (DecisionBase & { kind: 'exitSuggestion'; playerId: number; reason: ExitReason; route: ExitRoute })
  /** Bloque 5 · Fase 2: otro sponsor quiere el lugar del actual (paga la rescisión); el actual puede igualar en parte. */
  | (DecisionBase & { kind: 'sponsorPoach'; offer: Contract; counter: Contract | null });

/** Motivo real de una sugerencia de salida del DT. */
export type ExitReason = 'plantelLleno' | 'juvenilSinMinutos' | 'suplenteCaro';
/** Lo que propone el DT: lista de transferibles o disponible para cesión. */
export type ExitRoute = 'transfer' | 'loan';

export type ClassicKind = 'historico' | 'deportivo';

/** Cansancio: cuánto cuida el DT del usuario a los titulares al elegir el once. */
export type Rotation = 'titulares' | 'equilibrado' | 'cuidar';
/** Alineación en una ronda de Copa Nacional. */
export type CupLineup = 'titulares' | 'mixto' | 'suplentes';
export interface CupPlan {
  season: number;
  week: number;
  choice: CupLineup;
}

/** Candidato a DT: del mercado (libre o con club), el interino o un ex-ídolo del club. */
export interface ManagerCandidate {
  id: string;
  kind: 'mercado' | 'interino' | 'exIdolo';
  manager: Manager;
  /** Compensación a su club (0 si está libre). */
  fee: number;
  approval: number;
  /** Mercado de DTs: club con el que tiene contrato (ausente o null = libre). */
  clubId?: string | null;
  /** Mercado de DTs: años de contrato que le quedan con su club. */
  clubYears?: number;
}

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
  /** Bloque 5 · Premios: parte de `net` que fue el premio único de ascenso (ausente si no se ascendió). */
  promoPrize?: number;
  balance: number;
  approval: number;
  /** Siguiente paso · crónica de la temporada (2–4 oraciones en texto plano; ausente en partidas viejas). */
  chronicle?: string;
}

export interface WeekReport {
  season: number;
  week: number;
  matches: MatchResult[];
  news: string[];
  income: number;
  expense: number;
  /** Capital de préstamos devuelto en la semana (sale de la caja, fuera de ingresos y egresos). Ausente = £0. */
  loanCapital?: number;
  /** Fechas 34–38: datos para la tabla en vivo. */
  live?: LiveMatchday | null;
  /** Partido continental del usuario en la semana. */
  continental?: ContinentalTie | null;
  /** La semana no se jugó: falta una decisión obligatoria del presidente (motivo). */
  blocked?: string;
}

/* ------------------------------------------------------------------ */
/* Copa Continental                                                    */
/* ------------------------------------------------------------------ */
export interface ContinentalTie {
  clubId: string;
  rival: string;
  /** Derbi inglés: id del club rival real (ausente = rival generado). */
  rivalClubId?: string;
  rivalOvr: number;
  home: boolean;
  neutral: boolean;
  gf: number;
  ga: number;
  pens: { for: number; against: number } | null;
  won: boolean;
  /** Línea de tiempo del partido (solo el usuario). */
  events?: MatchEvent[];
}

export interface ContinentalState {
  season: number;
  /** Clubes de la liga clasificados (Top 4 de N1 + campeón de Copa, o el 5°). */
  entrants: string[];
  /** Siguen en carrera. */
  alive: string[];
  /** Rondas jugadas (0..4). */
  round: number;
  ties: ContinentalTie[];
  /** Ronda alcanzada por club (texto). */
  reached: Record<string, string>;
  winner: string | null;
}

/* ------------------------------------------------------------------ */
/* Cierre de temporada (máquina de estados) y pretemporada            */
/* ------------------------------------------------------------------ */
export type ClosingStep = 'STEP_1_VERDICT' | 'STEP_2_SQUAD' | 'STEP_3_YOUTH' | 'STEP_4_SUMMARY';

export interface ClosingMovement {
  next: Tier;
  promoted: boolean;
  relegated: boolean;
  position: number;
}

/** Bloque 5 · Premios: lo cobrado y lo que viene al ascender (veredicto del cierre). */
export interface PromotionReport {
  kind: 'champion' | 'second' | 'playoff';
  /** División nueva. */
  next: Tier;
  /** Premio por ascenso cobrado (ya con la reducción si repite). */
  prize: number;
  /** Bono único del sponsor principal vigente (0 sin sponsor). */
  sponsorBonus: number;
  /** El club ya había bajado de esa división hace pocas temporadas: premio reducido. */
  repeat: boolean;
}

export interface ClosingState {
  /** Paso ya aplicado (sus efectos ocurrieron una sola vez). */
  step: ClosingStep;
  season: number;
  movements: Record<string, ClosingMovement>;
  /** Paso 1: veredicto del usuario. */
  verdict: {
    tier: Tier;
    position: number;
    points: number;
    promoted: boolean;
    relegated: boolean;
    tvMerit: number;
    /** Bloque 5 · Premios: premio y bono del sponsor del ascenso (ausente si no se ascendió). */
    promotion?: PromotionReport;
    /** Movimiento de caja de las 8 semanas del receso (incluye el capital de préstamos devuelto). */
    recess: number;
    ffp: FfpVerdict | null;
    /** Promesa pública del presidente: nivel, si se cumplió y lo que movió (aprobación y confianza del DT). Ausente sin promesa. */
    promise?: { level: PromiseLevel; kept: boolean; approval: number; confidence: number };
    /** Siguiente paso · cómo terminó la historia de la temporada (ausente si no hubo). */
    story?: StoryVerdict;
  } | null;
  /** Paso 2: contratos vencidos del usuario a la espera de decisión. */
  expired: Player[];
  /** Paso 2: el contrato del DT venció. */
  managerExpired: boolean;
  /** Paso 3: juveniles candidatos a la espera de decisión. */
  youth: Player[];
  /** Fase 3: premios de la temporada (Paso 1). */
  awards?: SeasonAwards | null;
  /** Fase 3: ídolos que se retiraron en el Paso 2 (partido homenaje). */
  retiredIdols?: RetiredIdol[];
}

export interface AwardWinner {
  playerId: number;
  name: string;
  clubId: string;
  goals: number;
  apps: number;
}

export interface SeasonAwards {
  season: number;
  tier: Tier;
  topScorer: AwardWinner | null;
  best: AwardWinner | null;
  fans: AwardWinner | null;
}

export interface RetiredIdol {
  playerId: number;
  name: string;
  personality: Personality;
  age: number;
  tribute: boolean;
}

/** Leyenda del club: ídolo que se retiró o se fue. */
export interface Legend {
  playerId: number;
  name: string;
  pos: Pos;
  seasons: number;
  apps: number;
  goals: number;
  since: number;
  until: number | null;
  exit: 'activo' | 'retiro' | 'venta' | 'libre';
  tribute: boolean;
  awards: PlayerAward[];
}

/** Ex-ídolo que puede volver como DT. */
export interface FormerIdolManager {
  playerId: number;
  name: string;
  age: number;
  personality: Personality;
  season: number;
}

/** Estado de la capa de alma (Fase 3). */
export interface SoulState {
  /** Dilema → última temporada en que apareció. */
  dilemmaSeen: Record<string, number>;
  /** Dilemas por temporada (para el ritmo y el enfriamiento). */
  dilemmaLog: { season: number; week: number; id: string }[];
  dilemmaTarget: number;
  dilemmaTargetSeason: number;
  /** Ultimátum: el presidente respaldó al DT. */
  backedManager: { season: number; week: number; name: string } | null;
  /** Premio prometido para el clásico de la semana. */
  classicBonus: { season: number; week: number; amount: number } | null;
  /** Robo de DT: última temporada con oferta. */
  poachingSeason: number | null;
  /** Bloque 5 · Fase 3: se vendió al DT (robo o cláusula): el reemplazo llega con adaptación y menos confianza. */
  dtSold?: boolean;
  /** Bloque 5 · Fase 2: última temporada con oferta de otro sponsor (una por temporada; ausente = ninguna). */
  sponsorPoachSeason?: number;
  /** El DT bloqueado no renueva hasta reconstruir la relación. */
  managerRenewBlocked: boolean;
  /** Promesa de aprobar al menos un pedido en la próxima ventana. */
  shieldPromise: { season: number; from: number; to: number; kept: boolean; proposals: number } | null;
  /** Infiltración: riesgo de lesión larga después del partido de esa semana. */
  delayedInjury: { season: number; week: number; playerId: number; chance: number; weeks: number } | null;
  formerIdolManagers: FormerIdolManager[];
  legends: Legend[];
  awardsHistory: SeasonAwards[];
  /** Siguiente paso · historia de la temporada en curso (ausente = partida vieja o sin relato). */
  story?: StoryState;
  /** Siguiente paso · decisiones que recuerda el periodista (tope `SOUL.press.memoryMax`). */
  memory?: MemoryEntry[];
  /** Siguiente paso · última fecha de liga con columna del periodista en la temporada. */
  press?: { season: number; last: number };
  /** Siguiente paso · cuaderno de la temporada para la crónica: mejor racha y clásicos. */
  seasonLog?: SeasonLog;
  /** Siguiente paso · último clásico perdido (para la historia de revancha). */
  lastClassicLoss?: { season: number; rivalId: string };
  /** Agenda semanal del presidente (`agenda.ts`; ausente = todavía no se usó). */
  agenda?: AgendaState;
}

/* ------------------------------------------------------------------ */
/* Siguiente paso: historia de la temporada, periodista y crónica      */
/* ------------------------------------------------------------------ */
export type StoryId = 'ascendido' | 'descendido' | 'idolo' | 'revancha' | 'cantera' | 'aniversario' | 'copa' | 'lleno' | 'objetivo';
export type StoryStatus = 'active' | 'met' | 'missed';

/** Estado persistido de la historia de la temporada. Los efectos se aplican una sola vez (`applied`). */
export interface StoryState {
  id: StoryId;
  season: number;
  /** Meta numérica: puesto máximo (relatos de tabla), partidos a jugar o ganar, 1 en la copa. */
  target: number;
  /** Avance: puesto actual (relatos de tabla) o contador (relatos de conteo). */
  progress: number;
  status: StoryStatus;
  applied?: boolean;
  rivalId?: string;
  playerId?: number;
  playerName?: string;
  playerAge?: number;
  /** Aniversario: años que cumple el club y año de fundación. */
  years?: number;
  founded?: number;
}

export type MemoryKind = 'dilema' | 'veto' | 'venta' | 'dt' | 'clasico' | 'promesa' | 'campana' | 'agenda';

export interface MemoryEntry {
  season: number;
  week: number;
  kind: MemoryKind;
  /** Cláusula en tercera persona que sigue a «que» (p. ej. «el presidente vetó el pedido de X»). */
  text: string;
  /** Ya la citó una columna. */
  seen?: boolean;
}

export interface SeasonLog {
  season: number;
  /** Racha actual y mejor racha de victorias de liga. */
  run: number;
  best: number;
  clasicos: { rival: string; result: 'G' | 'E' | 'P'; cup: boolean }[];
}

/** Resultado de la historia al cierre (Paso 1 del veredicto). */
export interface StoryVerdict {
  id: StoryId;
  title: string;
  met: boolean;
  approval: number;
  /** Cambio porcentual de la hinchada (0 si no se cumplió). */
  fanbase: number;
}

export interface FfpVerdict {
  accumulatedDeficit: number;
  allowedLimit: number;
  excess: number;
  level: 'ok' | 'leve' | 'grave';
  fine: number;
  points: number;
}

export interface PreseasonState {
  season: number;
  sponsorDone: boolean;
  pricingDone: boolean;
  directiveDone: boolean;
}

export interface SeasonRecord {
  season: number;
  year: number;
  tier: Tier;
  position: number;
  points: number;
  goalDiff: number;
  net: number;
  finalBalance: number;
  approval: number;
  manager: string;
  cupRound: string;
  continentalRound: string;
  titles: string[];
}

export type TrophyKind = 'Liga' | 'Ascenso' | 'Play-off' | 'Copa Nacional' | 'Copa Continental';

export interface Trophy {
  kind: TrophyKind;
  season: number;
  tier: Tier;
  name: string;
}

export interface AchievementUnlock {
  season: number;
  week: number;
}

export interface GameOptions {
  userInCup: boolean;
}

export interface Game {
  version: 2;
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
  /** Cierre de temporada en curso (null durante la temporada). */
  closing: ClosingState | null;
  preseason: PreseasonState;
  continentalCup: ContinentalState | null;
  seasonHistory: SeasonRecord[];
  trophies: Trophy[];
  achievements: Record<string, AchievementUnlock>;
  /** Fase 3: capa de alma. */
  soul: SoulState;
  /** Mercado de DTs: club sin DT con el interino a cargo (ausente si hay DT). */
  managerSearch?: ManagerSearch;
  /** Cansancio: alineación elegida para la ronda de Copa Nacional de esa semana (solo el usuario). */
  cupPlan?: CupPlan;
  /** Bloque 5 · Fase 3: estado del mercado de la ventana en curso (tandas, vetos, titulares vendidos). */
  mercado?: MercadoVivoState;
  /** Bloque 5 · Fase 2: taquilla de cada partido de local del usuario en la temporada en curso (se vacía al empezar la temporada). */
  gateLog?: GateLine[];
}

/** Bloque 5 · Fase 3: estado del mercado vivo de una ventana (se reinicia al empezar otra). */
export interface MercadoVivoState {
  season: number;
  window: 0 | 1;
  /** Tandas del DT ya hechas (la primera es la del presupuesto) y las previstas (una por semana de ventana). */
  tandas: number;
  totalTandas: number;
  /** Semana en que se ve la última tanda generada. */
  lastVisible?: number;
  /** Vetos de la ventana y puestos liberados una semana (no se piden hasta pasada `week`). */
  vetoes: number;
  freed: { pos: Pos; week: number }[];
  /** Titulares vendidos en la ventana y puestos que el DT todavía debe reponer. */
  startersSold: number;
  replace: Pos[];
  /** Traspasos entre clubes IA de N6–N5 en la ventana (para Noticias y pruebas). */
  aiSwaps: number;
}

export type { ApprovalBandName };

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 1: aviso previo de quiebra y rescates (contrato)    */
/* ------------------------------------------------------------------ */
export type SolvencyLevel = 'ok' | 'amarillo' | 'rojo';

export interface SolvencyForecast {
  /** ok: no cruza el tope en el horizonte; amarillo: lo cruza en ≤ 12 semanas; rojo: en ≤ 4 o ya en alerta. */
  level: SolvencyLevel;
  /** Semanas hasta cruzar el tope de deuda al ritmo actual (0 = ya está debajo); null si no lo cruza en el horizonte. */
  weeksToCap: number | null;
  /** Saldo mínimo proyectado en el horizonte (hasta el cierre + receso). */
  minBalance: number;
  /** Tope de deuda expresado como saldo (negativo, p. ej. −175000). */
  capBalance: number;
  /** El cruce cae dentro del receso de 8 semanas. */
  crossesInRecess: boolean;
  /** Semanas de la Alerta de Administración en curso (null si no hay alerta). */
  adminWeeksLeft: number | null;
  /** Una línea para la UI, texto plano (p. ej. "Al ritmo actual cruzás el tope en 6 semanas."). */
  summary: string;
}

export type RescueKind = 'prestamo' | 'colecta' | 'rebaja' | 'venta' | 'sponsor';
/** Ánimo del club para los rescates: buena racha / normal / mala racha o último. */
export type RescueMood = 'buena' | 'normal' | 'mala';

export interface RescueOption {
  kind: RescueKind;
  /** "Préstamo de emergencia", "Colecta de la afición", "Rebaja de sueldos", "Venta de urgencia", "Sponsor auxiliar". */
  title: string;
  available: boolean;
  /** Motivo corto si no está disponible ("Desde la League Two", "Ya usada esta temporada", "Mercado cerrado"…). */
  reason?: string;
  /** Plata exacta que entra (o que deja de salir, en la rebaja). En 'venta', la del mejor candidato. */
  cash: number;
  /** Cláusulas con números, texto plano, ≤ 90 caracteres cada una. */
  clauses: string[];
  /** Solo 'venta': candidatos con el monto exacto que pagarían. */
  players?: { id: number; name: string; amount: number }[];
}

export interface RescueState {
  mood: RescueMood;
  /** true solo con aviso amarillo/rojo o alerta de administración. */
  open: boolean;
  options: RescueOption[];
}

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 2: cancha llena, ampliaciones y taquilla (contrato)  */
/* ------------------------------------------------------------------ */
export type ExpansionSize = 'chica' | 'mediana' | 'grande' | 'temporal';

export interface ExpansionQuote {
  size: ExpansionSize;
  /** Butacas que suma al terminar. */
  seats: number;
  weeks: number;
  /** Pago al iniciar (temporal: alquiler por lo que queda de la temporada). */
  cost: number;
  /** Butacas cerradas mientras dura la obra. */
  closedSeats: number;
  /** Mantenimiento semanal extra una vez terminada. */
  upkeepWeekly: number;
  /** Hinchas que quedaron afuera esta temporada en los partidos ya jugados. */
  turnedAwaySeason: number;
  /** Temporadas estimadas para recuperar el costo (null = no se recupera). */
  paybackSeasons: number | null;
  available: boolean;
  reason?: string;
}

/** Un partido de local de la temporada con su taquilla. */
export interface GateLine {
  week: number;
  rivalId: string;
  comp: Comp;
  attendance: number;
  capacity: number;
  turnedAway: number;
  gate: number;
}

/* ------------------------------------------------------------------ */
/* Las 4 mejoras · campaña por tipos y agenda semanal del presidente    */
/* ------------------------------------------------------------------ */
/** Tipo de campaña en la ciudad (ausente en partidas viejas = `barrios`). */
export type CampaignKind = 'barrios' | 'cancha' | 'marca';

export type AgendaId =
  | 'entreno'
  | 'capitan'
  | 'dt'
  | 'nota'
  | 'bajar'
  | 'sponsor'
  | 'escuela'
  | 'juveniles'
  | 'gastos'
  | 'entradas'
  | 'descontento'
  | 'informe';

/** Apuesta de la agenda que se resuelve al jugarse el partido de liga de la semana en que se hizo. */
export interface AgendaBet {
  id: 'nota' | 'informe';
  season: number;
  week: number;
}

export interface AgendaState {
  /** Temporada y semana a la que corresponde `offer`. */
  season: number;
  week: number;
  /** Las acciones ofrecidas esta semana (se fijan al empezar la semana). */
  offer: AgendaId[];
  /** Lo hecho: semana y resultado en una línea. */
  done?: { season: number; week: number; id: AgendaId; text: string };
  /** Última vez (temporada × 52 + semana) que se hizo cada acción: no vuelve por `AGENDA.cooldown` semanas. */
  used: Partial<Record<AgendaId, number>>;
  pending?: AgendaBet;
  /** Última apuesta resuelta. */
  last?: { season: number; week: number; id: AgendaId; text: string };
  /** Temporada en que «Ver a los juveniles» ya subió el potencial de un pibe (una vez por temporada). */
  youthSeason?: number;
}
