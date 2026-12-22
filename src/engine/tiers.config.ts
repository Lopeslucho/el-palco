/**
 * Todas las anclas económicas y constantes de balance del juego.
 * Regla: ningún otro archivo del motor define números de economía.
 */

export type Tier = 1 | 2 | 3 | 4 | 5 | 6;
export const TIER_LIST: readonly Tier[] = [1, 2, 3, 4, 5, 6];
export const LOWEST_TIER: Tier = 6;

export interface TierConfig {
  tier: Tier;
  code: string;
  name: string;
  ovrMin: number;
  ovrMax: number;
  /** Ingreso total anual de referencia. */
  annualRevenue: number;
  /** Asistencia media de referencia (BaseDiv). */
  avgAttendance: number;
  /** Entrada de referencia P_ref. */
  refTicket: number;
  /** Consumo base por asistente (incluye palcos). */
  consumption: number;
  /** Bloque no-taquilla anual (TV + comercial). */
  nonGateBlock: number;
  weeklyWageBill: number;
  weeklyInfraStaff: number;
  sponsorShare: number;
  namingEnabled: boolean;
  paidTransfers: boolean;
  bankLoans: boolean;
  ffp: boolean;
  continental: boolean;
  contractYears: readonly [number, number];
}

export const TIERS: Record<Tier, TierConfig> = {
  6: {
    tier: 6, code: 'N6', name: 'National League North/South', ovrMin: 35, ovrMax: 44,
    annualRevenue: 120_000, avgAttendance: 400, refTicket: 7, consumption: 3, nonGateBlock: 44_000,
    weeklyWageBill: 1_500, weeklyInfraStaff: 700, sponsorShare: 0.35,
    namingEnabled: false, paidTransfers: false, bankLoans: false, ffp: false, continental: false, contractYears: [1, 3],
  },
  5: {
    tier: 5, code: 'N5', name: 'National League', ovrMin: 45, ovrMax: 54,
    annualRevenue: 500_000, avgAttendance: 1_200, refTicket: 10, consumption: 5, nonGateBlock: 158_000,
    weeklyWageBill: 6_200, weeklyInfraStaff: 3_200, sponsorShare: 0.35,
    namingEnabled: false, paidTransfers: false, bankLoans: false, ffp: false, continental: false, contractYears: [1, 3],
  },
  4: {
    tier: 4, code: 'N4', name: 'League Two', ovrMin: 55, ovrMax: 64,
    annualRevenue: 2_500_000, avgAttendance: 3_500, refTicket: 15, consumption: 7, nonGateBlock: 1_037_000,
    weeklyWageBill: 31_000, weeklyInfraStaff: 16_000, sponsorShare: 0.25,
    namingEnabled: true, paidTransfers: true, bankLoans: true, ffp: false, continental: false, contractYears: [2, 4],
  },
  3: {
    tier: 3, code: 'N3', name: 'League One', ovrMin: 65, ovrMax: 74,
    annualRevenue: 10_000_000, avgAttendance: 8_500, refTicket: 21, consumption: 9, nonGateBlock: 5_155_000,
    weeklyWageBill: 125_000, weeklyInfraStaff: 65_000, sponsorShare: 0.25,
    namingEnabled: true, paidTransfers: true, bankLoans: true, ffp: false, continental: false, contractYears: [2, 4],
  },
  2: {
    tier: 2, code: 'N2', name: 'Championship', ovrMin: 75, ovrMax: 84,
    annualRevenue: 35_000_000, avgAttendance: 18_000, refTicket: 28, consumption: 12, nonGateBlock: 21_320_000,
    weeklyWageBill: 450_000, weeklyInfraStaff: 225_000, sponsorShare: 0.25,
    namingEnabled: true, paidTransfers: true, bankLoans: true, ffp: true, continental: true, contractYears: [2, 4],
  },
  1: {
    tier: 1, code: 'N1', name: 'Premier League', ovrMin: 85, ovrMax: 95,
    annualRevenue: 120_000_000, avgAttendance: 38_000, refTicket: 40, consumption: 15, nonGateBlock: 80_290_000,
    weeklyWageBill: 1_600_000, weeklyInfraStaff: 750_000, sponsorShare: 0.25,
    namingEnabled: true, paidTransfers: true, bankLoans: true, ffp: true, continental: true, contractYears: [2, 4],
  },
};

export const tierMid = (t: Tier): number => (TIERS[t].ovrMin + TIERS[t].ovrMax) / 2;

/* ------------------------------------------------------------------ */
/* Calendario                                                          */
/* ------------------------------------------------------------------ */
export const CALENDAR = {
  weeks: 52,
  preseason: [1, 4] as const,
  leagueStart: 5,
  leagueEnd: 42,
  matchdays: 38,
  playoffSemis: 43,
  playoffFinal: 44,
  recessWeeks: 8,
  cupWeeks: [10, 16, 22, 28, 34, 40] as const,
  windows: [[1, 4], [24, 27]] as const,
  renewalFrom: 30,
  homeGames: 19,
  firstYear: 2026,
};

/* ------------------------------------------------------------------ */
/* Economía                                                            */
/* ------------------------------------------------------------------ */
export const ECONOMY = {
  /** Tope de la suba permanente del consumo por espectador (`Club.consumptionBoost`, palcos corporativos): +30 %. */
  consumptionBoostMax: 0.3,
  /** Demanda E(p): 1 + 0.35·(1 − p) si p ≤ 1; si no, p^−2.2. */
  elasticityBelow: 0.35,
  elasticityAbove: -2.2,
  /** Techo de hinchada: (0.70 + 0.60·Rep) × (0.85 + 0.30·Comodidad). */
  repBase: 0.7,
  repSlope: 0.6,
  comfortBase: 0.85,
  comfortSlope: 0.3,
  /** Los abonados no ocupan más que esta fracción del estadio. */
  seasonTicketCapShare: 0.95,
  /** Ruido de las ofertas comerciales (±). */
  offerNoise: 0.05,
  /** Costo de ampliar: butacas × entrada × este número de partidos equivalentes. */
  capacityCostGames: 25,
  /** Caja inicial de cada club, como fracción del ingreso anual. */
  startBalanceShare: 0.15,
  /** Margen inicial del presupuesto salarial sobre la masa real (IA / usuario). */
  startWageBudgetAi: 1.08,
  startWageBudgetUser: 1.1,
  startTransferShare: 0.3,
  /** Un gasto (fichaje, obra) no puede dejar la caja por debajo de esta fracción del tope de deuda. */
  spendFloorShare: 0.5,
  /** Tras la administración de un club IA, su caja queda en esta fracción del tope. */
  adminResetShare: 0.5,
  tvShare: 0.55,
  tvFixed: 0.6,
  tvMerit: 0.4,
  /**
   * Mérito por posición: lineal de (1 + spread) a (1 − spread), media 1.0 (el pozo de la división no cambia).
   * Bloque 5 · Premios: 0,75 (era 0,5) → el 1.º cobra 7 veces lo del 20.º (antes 3).
   */
  tvMeritSpread: 0.75,
  merchShare: 0.1,
  namingShare: 0.1,
  /** Aceptar un naming del estadio le cuesta este golpe único a la aprobación (a algunos hinchas no les gusta el nombre nuevo). */
  namingApprovalHit: 2,
  debtCapRatio: 0.35,
  /** Paracaídas: la temporada siguiente a un descenso, el tope de deuda es este % del ingreso de la NUEVA división. */
  parachuteDebtRatio: 0.5,
  weeklyInterest: 0.0022,
  adminAlertWeeks: 4,
  priceMin: 0.7,
  priceMax: 1.5,
  discountMin: 0,
  discountMax: 0.25,
  /**
   * Cuota de abonos: con el abono estándar (entrada de referencia y 10 % de descuento) saca abono
   * 0,40 × E(0,90) = 41,4 % de la hinchada. Lejos del estándar manda la curva propia de abonos (`SEASON_TICKET_CURVE`).
   */
  seasonTicketShare: 0.4,
  /** Convergencia anual de la hinchada hacia su techo: misma división, ascenso (euforia) y descenso (fuga). */
  fanConvergence: 0.25,
  fanConvergencePromoted: 0.45,
  fanConvergenceRelegated: 0.5,
  /** Reputación: objetivo por puesto final (±span), sobre-rendimiento, ascenso; velocidad anual. */
  reputation: { positionSpan: 0.3, overK: 0.01, promotion: 0.1, speed: 0.3 },
  comfortStd: 0.5,
  repStd: 0.5,
  /** Capacidad estándar = asistencia media × este factor (Fase 2 · Cancha llena: era 1,6). */
  stdCapacityFactor: 1.3,
  /** Piso de capacidad al armar el club: hinchada × este factor (IA y club del usuario). */
  capacityFloorAi: 1.2,
  capacityFloorUser: 1.3,
  defaultPrice: 1,
  defaultDiscount: 0.1,
  sponsorOffers: {
    high1: { mult: 1.15, years: 1 },
    fixed3: { mult: 1.0, years: 3 },
    objective: { mult: 0.8, bonus: 0.45, years: 2 },
    /** Más opciones: 2 años escalonado (sube `raise` si ascendés; en N1, si terminás entre los `topN1` primeros). */
    step2: { mult: 0.9, raise: 0.3, years: 2, topN1: 4 },
    /** Más opciones: sponsor local, más chico, con bono anual si la aprobación al cierre llega a `minApproval`. */
    local: { mult: 0.72, bonus: 0.38, years: 2, minApproval: 60 },
  },
  namingYears: 5,
  /**
   * Más opciones en el naming: la oferta 1 es la de siempre (`namingYears`, golpe `namingApprovalHit`).
   * `short`: más caro por año, 3 años, golpe fuerte y, si se desciende, el monto cae `relegationCut`.
   * `cash`: más barato por año, 5 años, sin golpe de aprobación y con un adelanto en caja al firmar (× monto anual).
   */
  namingOffers: {
    short: { mult: 1.25, years: 3, approvalHit: 4, relegationCut: 0.5 },
    cash: { mult: 0.8, years: 5, approvalHit: 0, upfront: 0.9 },
  },
  /** Rescisión: este % del sueldo por las semanas que restan (mínimo simbólico de semanas, nunca más del 100 %). */
  severanceShare: 0.6,
  severanceMinWeeks: 4,
  managerCourseCost: 0.02,
  /** Préstamo bancario: tope sobre ingreso anual, interés anual y plazo en semanas. */
  loanMaxRatio: 0.25,
  loanAnnualRate: 0.08,
  loanWeeks: 104,
  /** Premios de copa (absolutos, fuera de las anclas). Índice = ronda ganada. */
  cupPrizes: [5_000, 12_000, 30_000, 70_000, 160_000, 400_000, 1_200_000] as const,
  aiAdministrationPoints: 9,
  /** Obras: costo relativo al ingreso anual de la división y semanas. */
  works: {
    capacity: { costPerSeatFactor: 0.9, step: 0.25, minStep: 0.08, weeks: 12 },
    comfort: { cost: 0.06, step: 0.1, weeks: 10 },
    academy: { cost: 0.05, weeks: 12, max: 5 },
  },
  /** Upkeep: infra × (0.8 + 0.4·comodidad) × (fijo + (1 − fijo)·capacidad/capacidadStd). Estándar = 1.0x. */
  infraFixed: 0.55,
  /** Costo extra de infraestructura por nivel de cantera. */
  infraAcademy: 0.02,
  infraComfortBase: 0.8,
  infraComfortSlope: 0.4,
};

/* ------------------------------------------------------------------ */
/* FFP (N2–N1)                                                         */
/* ------------------------------------------------------------------ */
export const FFP = {
  /** Ventana móvil de temporadas evaluadas (solo las jugadas en N2–N1). */
  window: 3,
  /** Déficit permitido por temporada incluida: este % del ingreso anual de su división. */
  allowedShare: 0.1,
  /** Infracción leve: exceso hasta este % sobre el tope. */
  mildExcess: 0.2,
  mild: { fine: 0.3, points: 3 },
  severe: { fine: 0.5, points: 6 },
  /** Semáforo: 'warning' desde este % del tope consumido. */
  warningShare: 0.8,
};

/* ------------------------------------------------------------------ */
/* Copa Continental                                                    */
/* ------------------------------------------------------------------ */
export const CONTINENTAL = {
  /** Clasifican el Top 4 de N1 y el campeón de la Copa Nacional (o el 5° de N1 si el campeón ya entró). */
  leagueSlots: 4,
  /** Semanas fijas: octavos, cuartos, semifinal y final (sin choque con la Copa Nacional). */
  weeks: [13, 19, 25, 37] as const,
  rounds: ['Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'] as const,
  /** Cruces del cuadro de 16 por ronda: si hay más ingleses vivos que cruces, se enfrentan entre sí (derbis). */
  bracketTies: [8, 4, 2, 1] as const,
  /** OVR de los rivales continentales generados por ronda. */
  rivalOvr: [[87, 90], [90, 93], [92, 95], [94, 96]] as const,
  /** Premios: clasificación (semana 1) y un escalón por cada ronda ganada (octavos, cuartos, semis, final). Campeón: £26,5M. */
  prizeEntry: 4_000_000,
  prizes: [2_500_000, 4_000_000, 6_000_000, 10_000_000] as const,
  /** Desgaste físico extra en la fecha de liga de la misma semana. */
  fatigue: 0.5,
  approvalChampion: 20,
  approvalSemis: 8,
  reputationChampion: 0.05,
  reputationSemis: 0.02,
};

/* ------------------------------------------------------------------ */
/* Aprobación del dueño                                                */
/* ------------------------------------------------------------------ */
export type ApprovalBandName = 'Euforia' | 'Estable' | 'Crisis' | 'Boicot';
export interface ApprovalBand {
  name: ApprovalBandName;
  min: number;
  attendance: number;
  attendanceCap: number | null;
  seasonTickets: number;
  sponsors: number;
  wages: number;
  offers: number;
  home: number;
  merch: number;
}

export const APPROVAL_BANDS: readonly ApprovalBand[] = [
  { name: 'Euforia', min: 75, attendance: 1.1, attendanceCap: null, seasonTickets: 1, sponsors: 1.1, wages: 1, offers: 1, home: 2.5, merch: 1.1 },
  { name: 'Estable', min: 40, attendance: 1, attendanceCap: null, seasonTickets: 1, sponsors: 1, wages: 1, offers: 1, home: 1.8, merch: 1 },
  { name: 'Crisis', min: 20, attendance: 0.8, attendanceCap: null, seasonTickets: 0.75, sponsors: 0.75, wages: 1.2, offers: 0.85, home: 0.5, merch: 0.85 },
  { name: 'Boicot', min: 0, attendance: 1, attendanceCap: 0.4, seasonTickets: 0.45, sponsors: 0.55, wages: 1.35, offers: 0.75, home: 0, merch: 0.6 },
];

export const APPROVAL = {
  /** Puntos esperados por partido: media, pendiente por puesto esperado y localía. */
  expectedPtsMean: 1.37,
  expectedPtsPerRank: 0.05,
  expectedPtsHome: 0.17,
  start: 55,
  memory: 0.8,
  neutral: 50,
  worksCapPerSeason: 8,
  worksGain: 2,
  boycottLimit: 20,
  boycottMatches: 8,
  /** Delta por partido = resultK × (puntos − puntos esperados). */
  resultK: 1.1,
  /** Reversión semanal hacia la aprobación neutral (amortigua rachas). */
  weeklyReversion: 0.03,
  /** Penalización por partido de local cuando p > 1: −(p−1)·k. */
  priceAboveK: 5,
  priceBelowK: 1.5,
  /** Suma única en semana 1 por descuento de abono: d·k. */
  discountK: 12,
  promotion: 10,
  relegation: -12,
  title: 5,
  cupWin: 6,
  positionK: 0.8,
};

/* ------------------------------------------------------------------ */
/* Motor de partidos                                                   */
/* ------------------------------------------------------------------ */
export const MATCH = {
  baseLambda: 1.25,
  k: 0.055,
  lambdaHome: [0.25, 4.5] as const,
  lambdaAway: [0.2, 4.2] as const,
  moral: { center: 55, div: 12, min: -3, max: 2.5 },
  form: { max: 1.5, k: 1.1, avgPts: 1.37 },
  tactic: { max: 2, lowConfidence: 35, lowConfidencePenalty: 1, styleChangePenalty: 1, styleEdge: 0.3, leavingPenalty: 0.5 },
  physical: { min: -2.5, cupFatigue: 1, decay: 0.5, thinSquad: 16, thinPenalty: 0.3 },
  outOfPosition: 6,
  missingPlayer: 25,
  formation: { POR: 1, DEF: 4, MED: 4, DEL: 2 } as const,
  penalties: { base: 0.76, gkK: 0.004, moraleK: 0.0015, min: 0.55, max: 0.92, maxRounds: 40 },
};

/* ------------------------------------------------------------------ */
/* Jugadores, DT, fichajes                                             */
/* ------------------------------------------------------------------ */
export const PLAYERS = {
  /** Renovación a la baja: fracción de W_ref ofrecida. */
  lowballShare: 0.65,
  /** Sueldo de un juvenil de la cantera, como fracción de W_ref. */
  youthWageShare: 0.6,
  wageRefShare: 0.063,
  /** Plantel estándar de referencia: titulares y suplentes. */
  starters: 11,
  reserves: 9,
  /** Dispersión de OVR al generar un plantel estándar (titulares / suplentes). */
  starterSpread: 0.8,
  reserveSpread: 1.2,
  minSquad: 16,
  /**
   * Freno TÉCNICO del plantel (no es una regla de juego: nunca se ve jugando). Lo que limita el tamaño del plantel es la
   * plata (sueldos) y la moral de los que no juegan (`SQUAD.idle`). Ver `SQUAD`.
   */
  maxSquad: 40,
  /** Plantel estándar de referencia de la IA (ya no es un tope: lo fijan sus sueldos, ver `AI_SQUAD`). Lo usa el mercado entre clubes IA. */
  aiSquad: 22,
  youthIntake: [3, 5] as const,
  retireFrom: 34,
  retireAlways: 38,
  personality: [['Leal', 0.25], ['Profesional', 0.5], ['Ambicioso', 0.25]] as const,
  morale: {
    base: 60,
    drift: 0.3,
    starter: 4,
    unused: -6,
    formK: 6,
    underpaidRatio: 0.7,
    underpaidCap: 45,
    underpaidPull: -18,
    contagionThreshold: 40,
    contagionCount: 3,
    contagionHit: 8,
    contagionCooldown: 4,
    wantsOut: -10,
  },
  /** Varianza de adaptación de agentes libres en N4–N1. */
  adaptation: { range: 3, matches: 10 },
  freeAgent: { bonusMin: 0.2, bonusMax: 0.35, wageMin: 0.15, wageMax: 0.25 },
  noBonusesRaise: [0.07, 0.1] as const,
  relegationCutRaise: 0.03,
  relegationCut: 0.2,
  clauseFactor: 2.5,
  winBonusShare: 0.12,
  /** Probabilidad de que un Profesional acepte una oferta baja (>= ratio Leal). */
  reluctantAccept: 0.5,
  loanWageShare: 0.5,
  /** Cesiones entrantes simultáneas (cuentan en el plantel). */
  maxLoansIn: 2,
  /** Cesiones salientes simultáneas (cualquier edad), fuera del cupo de maxSquad. */
  maxLoansOut: 6,
  /** Edad máxima de un juvenil: el destino prioriza sus minutos (ver LOANS). */
  loanOutMaxAge: 22,
  /** Exigencia salarial por personalidad. */
  personalityWage: { Leal: 0.95, Profesional: 1, Ambicioso: 1.1 } as const,
  /** Aceptación de una oferta por debajo de lo exigido (ratio mínimo). */
  acceptRatio: { Leal: 0.6, Profesional: 0.9, Ambicioso: 1 } as const,
};

/**
 * Plantel sin tope (decisión del usuario, 2026-12-18): el club del usuario y la IA usan la misma regla. Cada jugador
 * cobra su sueldo y los que no juegan pierden moral semana a semana (los juveniles, la mitad) y pueden pedir irse.
 */
export const SQUAD = {
  /** Umbral (no tope): con jugadores + pedidos pendientes desde este número, el DT no pide más refuerzos. */
  longFrom: 28,
  /** Convocados por fecha: XI + banco. Quien queda afuera (sano y no cedido) acumula semanas sin entrar. */
  matchday: 18,
  idle: {
    /** Puntos que se restan por semana acumulada sin entrar en la convocatoria al objetivo de moral del jugador. */
    weeklyDrop: 1,
    /** Máximo que puede restar el desuso al objetivo de moral. */
    maxDrop: 30,
    /** Juveniles (<= esta edad) pierden la mitad de rápido. */
    youthMaxAge: 21,
    youthFactor: 0.5,
    /** Semanas acumuladas que se descuentan por cada semana que vuelve a la convocatoria. */
    recover: 2,
    /** Con la moral por debajo de esto, el jugador sin minutos pide irse. */
    wantsOutBelow: 40,
    /** Pide irse otra vez recién cuando recupera esta moral (histéresis: no oscila). */
    clearAbove: 55,
  },
  /** IA: umbral, no tope. Desde este plantel la IA solo ofrece por tus jugadores si le sirven y le alcanza el margen de sueldos (freno técnico en `PLAYERS.maxSquad`); la liquidación garantizada evita a los clubes con este plantel o más. */
  aiBuyMax: 25,
  /** Auto-DT (partidas automáticas): sube juveniles de la cantera solo hasta este plantel. */
  autoPromoteTo: 28,
} as const;

/**
 * Cesiones salientes a toda edad. La demanda se evalúa una vez por ventana (semilla por temporada + ventana + jugador)
 * y el club destino cubre una parte del sueldo según el perfil; el resto lo sigue pagando el club cada semana.
 */
export const LOANS = {
  /** Desde esta edad el jugador está en declive (perfil "carga"). */
  declineAge: 31,
  /** Declive fuerte: nadie lo pide. */
  strongDeclineAge: 34,
  /** Sobrepagado: sueldo por encima de este múltiplo de W_ref(OVR). */
  overpaidRatio: 1.3,
  /** Veterano caro (declive y sueldo por encima de este múltiplo de W_ref): nadie lo pide. */
  veteranToxicRatio: 1.6,
  /** Muy flojo para la división destino: OVR por debajo del mínimo menos este margen (adultos). */
  weakMargin: 4,
  /** Probabilidad de que aparezca un interesado, por perfil. */
  interest: { juvenil: 1, adulto: 0.85, carga: 0.5 },
  /** Parte del sueldo que cubre el club destino, por perfil. */
  cover: { juvenil: [0.3, 0.6], adulto: [0.5, 0.75], carga: [0.25, 0.45] },
  /** Confianza del DT que se pierde al ceder a un titular. */
  starterConfidenceHit: 6,
  /** Moral que pierde un mayor de 22 años al salir cedido. */
  adultMoraleHit: 10,
  /** Golpe a la aprobación por ceder a un ídolo, como fracción del de venderlo. */
  idolApprovalShare: 0.5,
} as const;

export const VALUATION = {
  base: 300_000,
  growth: 1.142,
  pivot: 60,
  age: [[19, 1.3], [21, 1.25], [24, 1.15], [28, 1], [30, 0.8], [32, 0.55], [99, 0.35]] as const,
  contract: [0.4, 0.75, 0.95, 1] as const,
  potentialK: 0.04,
  potentialMax: 1.6,
  /**
   * Precios por división (2026-12-20, decisión del usuario: "se venden muy muy caros"). Antes 1,3 / 1,1 / 1 / 0,9 / 0,8 / 0,7:
   * la oferta típica valía 11–20 % del ingreso anual en todas las divisiones (en el fútbol inglés real, ~1–5 %).
   * Ahora ÷1,7 en N1–N3 (en la Championship y la Premier vender sí es negocio), ÷3 en N4, ÷4 en N5 y ÷10 en N6.
   * Con ÷2,5 arriba el bot que compra y vende ascendía menos que el que no hace nada (Inv6).
   */
  division: { 1: 0.76, 2: 0.65, 3: 0.59, 4: 0.3, 5: 0.2, 6: 0.07 } as Record<Tier, number>,
};

export const MANAGER = {
  courseGain: [1, 2] as const,
  progressGain: [1, 3] as const,
  styleChangeConfidence: -10,
  styleAdaptMatches: 6,
  resignBelow: 15,
  ganarYaMin: 40,
  vetoConfidence: -3,
  approveConfidence: 1,
  confidenceK: 1.2,
  startConfidence: 60,
  /** Indemnización por despedir al DT, como fracción del ingreso anual de la división. */
  fireCost: 0.04,
  /** Confianza al cierre: por puesto respecto de la expectativa, y por ascenso / descenso. */
  seasonConfidenceK: 1.5,
  promotionConfidence: 10,
  relegationConfidence: 15,
  /** Contrato del DT: años al asumir y al renovar en el cierre. */
  contractYears: 3,
  renewYears: 2,
  /** Sueldo estándar del DT: fracción de `weeklyInfraStaff` (ya incluido en infraestructura y staff). */
  wageShareOfStaff: 0.2,
  /**
   * Primer DT elegido al crear la carrera (Día 0, sin prima). Equilibrado = el DT por defecto, sin cambios.
   * `step`: escalón de atributos (C/M/S) respecto del Equilibrado; `wage`: múltiplo del sueldo estándar;
   * `confidence`: confianza inicial; `patience`: multiplicador de las caídas de confianza por partido.
   */
  initial: {
    Austero: { step: -7, wage: 0.6, confidence: 65, patience: 0.75, age: [48, 64], potMargin: [4, 14], skew: [0, 0, 0] },
    Equilibrado: { step: 0, wage: 1, confidence: 60, patience: 1, age: [36, 50], potMargin: [10, 28], skew: [0, 0, 0] },
    Exigente: { step: 7, wage: 1.8, confidence: 55, patience: 1.35, age: [36, 50], potMargin: [10, 28], skew: [0, 0, 0] },
    /** Más opciones: «Formador» (joven, con techo alto: coaching fuerte y poco ojo para fichar) y «Veterano» (confianza alta, muy paciente y sin techo). `skew`: puntos que se mueven entre C / M / S (suma 0). */
    Formador: { step: -3, wage: 0.85, confidence: 60, patience: 1, age: [33, 41], potMargin: [18, 32], skew: [8, 0, -8] },
    Veterano: { step: -4, wage: 0.9, confidence: 75, patience: 0.6, age: [58, 70], potMargin: [0, 3], skew: [-4, 8, -4] },
  },
};

export const TRANSFERS = {
  /** Probabilidad de que el vendedor acepte una contraoferta por un traspaso. */
  counterSellerAccept: 0.45,
  /** Probabilidad de que el DT proponga una cesión (N6–N5) cuando hay cupo. */
  loanProposalChance: 0.35,
  /** El comprador IA necesita en caja esta fracción del monto ofertado. */
  bidBuyerCash: 0.5,
  /** Un solo fichaje no puede llevarse más de esta fracción del presupuesto salarial. */
  maxWageShare: 0.18,
  /** Techo de OVR de agentes libres: OVR medio de la división + este valor. */
  freeAgentCeiling: 10,
  /** Alcance del scouting: OVR por encima del XI actual, o por encima del medio de la división. */
  freeAgentReach: 6,
  freeAgentTierReach: 3,
  proposalsPerWindow: [1, 3] as const,
  maxCounterRounds: 2,
  /** Holgura (£/sem) al validar el tope de sueldos: las cesiones al 50 % redondean el sueldo del pedido hasta 0,5 por jugador. */
  wageBudgetSlack: 1,
  /** Aceptar la oferta por un titular que no quiere irse (y que el presidente no puso en venta): baja la confianza del DT (antes del multiplicador de paciencia). */
  starterSaleConfidenceHit: 3,
  /** Edad máxima de los candidatos del DT con la directiva «Formar y Vender» (mínimo 17): jóvenes y en edad de revalorizarse (antes 22: casi nunca alcanzaban el nivel del XI). */
  formarVenderMaxAge: 25,
  counterFee: 0.85,
  counterWage: 0.9,
  /**
   * Segunda ronda de la contraoferta (tras un rechazo): no es un clon de la primera. El presidente ya vio que el 85 % no
   * alcanzó, así que ofrece más cerca de lo pedido y el vendedor lo acepta con más probabilidad.
   */
  counterRound2: { fee: 0.93, wage: 0.95, sellerAccept: 0.6 },
  askMin: 1,
  askMax: 1.25,
  bidChance: 0.18,
  /** Cada jugador por encima del OVR máximo de la división suma esta fracción a la chance de oferta. */
  bidChanceAbove: 0.5,
  bidChanceMax: 0.8,
  bidMin: 0.85,
  bidMax: 1.3,
  /**
   * Liquidación justa (simétrica con la IA descendida): un jugador en venta y sobredimensionado para la división
   * recibe en la ventana de verano una oferta garantizada de un club de división superior, a este rango de su valor
   * en el mercado del comprador (con el descuento de Crisis/Boicot).
   */
  liquidationMin: 0.75,
  liquidationMax: 0.85,
};

/** IA de gestión conservadora: apunta su masa salarial a esta fracción del dinero libre. */
export const AI = {
  /** Banda de tolerancia de la homeostasis salarial (sobre / bajo el tope). */
  overTolerance: 1.04,
  underTolerance: 0.95,
  /** La IA amplía tribunas si la hinchada supera esta fracción de la capacidad y tiene caja para 1.5 obras. */
  expandAt: 0.95,
  expandCash: 1.5,
  wageShare: 0.6,
  debtRepayPerYear: 0.35,
  /**
   * Perfil de riesgo de cada dueño IA (asignado con el RNG al crear la partida, por división).
   * share: proporción de clubes; wageShare: % del dinero libre que va a sueldos; debtRepay: devolución anual de deuda.
   */
  profiles: {
    Agresivo: { share: 0.2, wageShare: 0.85, debtRepay: 0.15 },
    Equilibrado: { share: 0.6, wageShare: 0.6, debtRepay: 0.35 },
    Austero: { share: 0.2, wageShare: 0.45, debtRepay: 0.5 },
  },
  surplusSpend: 0.25,
  surplusFloor: 0.2,
  /** La IA no gasta reservas en sueldos; el excedente sobre este tope se retira como dividendo. */
  aiSurplusSpend: 0,
  reserveCap: 0.5,
  signingFee: 0.1,
  sellShare: 0.5,
  /** Un recién descendido vende a sus jugadores sobredimensionados a este % del valor de su división anterior. */
  relegatedSellShare: 0.85,
  maxChanges: 4,
  /** Por encima de este múltiplo del tope salarial, la IA ajusta sin límite de cambios. */
  overspendLimit: 1.25,
  /** Piso de la masa salarial de la IA, como fracción de la masa de referencia de su división. */
  minWageBill: 0.3,
};

/** Un valor por perfil de dueño IA (los mismos nombres que `AiProfile` de `types.ts`). */
type ProfileValues = Record<'Agresivo' | 'Equilibrado' | 'Austero', number>;

/**
 * Bloque 5 · «IA con las mismas reglas»: la IA construye gastronomía, tienda y las 4 instalaciones con las MISMAS cotizaciones
 * y costos que el usuario (`worksQuote`, `facilityQuoteFor`), pero solo con excedente: lo que hoy retira como dividendo
 * (caja por encima de `AI.reserveCap`). Decide una vez por temporada, al cierre, antes del dividendo; sin azar (nada de `g.rng`).
 * - `share`: parte del excedente que cada perfil de dueño invierte (el resto se retira como dividendo).
 * - `maxPayback`: temporadas máximas de recupero que acepta para lo que rinde en caja (gastronomía, tienda, museo, accesos).
 * - `sportingShare` / `sportingMaxLevel`: del excedente que sobra, parte que va al centro de entrenamiento y al área médica
 *   (no rinden en caja) y nivel máximo que cada perfil construye.
 * - `sportingFromTier`: solo los clubes de esta división o superior (N4 o más) construyen entrenamiento y área médica (en N5–N6 el mantenimiento pesa demasiado
 *   y un descenso lo deja pagando de más).
 * - `opexCap`: mantenimiento semanal máximo de todo lo construido, como fracción del ingreso semanal de la división.
 * - `maxLevel`: nivel máximo de gastronomía, tienda, museo y accesos que construye cada perfil. Calibrado para que el ingreso
 *   medio de la liga (ancla por división) suba poco: la IA construye solo con excedente y un nivel rinde ~+4 % del ingreso.
 * - `maxEarnerLevels`: niveles totales de gastronomía + tienda + museo + accesos que acumula cada perfil (con las obras en curso).
 * - `maxBuilds`: obras nuevas por temporada de cada perfil.
 */
export const AI_BUILD = {
  share: { Agresivo: 0.9, Equilibrado: 0.6, Austero: 0.3 } as ProfileValues,
  maxPayback: { Agresivo: 12, Equilibrado: 8, Austero: 5 } as ProfileValues,
  sportingShare: { Agresivo: 0.5, Equilibrado: 0.35, Austero: 0.15 } as ProfileValues,
  sportingMaxLevel: { Agresivo: 3, Equilibrado: 2, Austero: 1 } as ProfileValues,
  opexCap: { Agresivo: 0.05, Equilibrado: 0.035, Austero: 0.02 } as ProfileValues,
  sportingFromTier: 4,
  maxLevel: { Agresivo: 2, Equilibrado: 1, Austero: 1 } as ProfileValues,
  maxEarnerLevels: { Agresivo: 3, Equilibrado: 2, Austero: 1 } as ProfileValues,
  maxBuilds: { Agresivo: 2, Equilibrado: 1, Austero: 1 } as ProfileValues,
};

/**
 * Plantel de la IA sin tamaño fijo (misma regla que el usuario: lo limita la plata y la moral de los que no juegan).
 * `outsiderShare`: parte de la masa salarial objetivo que cada perfil puede gastar en jugadores fuera de la convocatoria
 * (los que no entran en el XI + `SQUAD.matchday − 11` suplentes); el resto se libera. `outsiderMin`: nunca baja de estos
 * jugadores de reserva de cantera (los juveniles cuestan casi nada y siguen creciendo).
 */
export const AI_SQUAD = {
  outsiderShare: { Agresivo: 0.2, Equilibrado: 0.14, Austero: 0.09 } as ProfileValues,
};

/** Umbrales de los logros del club. */
export const ACHIEVEMENT_RULES = {
  /** Paliza histórica: diferencia de goles en un partido. */
  bigWinMargin: 5,
  /** Caja fuerte: caja al cierre / ingreso anual de la división. */
  cashShare: 0.5,
  /** Estadio en llamas: aprobación al cierre. */
  approval: 75,
  /** Ídolo de la casa: temporadas en el club. */
  idolSeasons: 8,
} as const;

/* ------------------------------------------------------------------ */
/* Fase 3: capa de alma                                                */
/* ------------------------------------------------------------------ */
/**
 * Dilemas, clásicos, ídolos, premios y robo de DT. Todo afecta solo al club del usuario
 * (la IA no recibe dilemas ni ofertas por su DT), así la economía de la IA no cambia.
 */
export const SOUL = {
  dilemmas: {
    /** Dilemas por temporada (objetivo sorteado al empezar el año). Bloque 3: 6–9, tope duro 10 incluyendo los de contexto. */
    perSeason: [6, 9] as const,
    /** Objetivo de la primera temporada de la carrera (arranque protegido: entra más acotado). */
    firstSeasonPerSeason: [6, 8] as const,
    /** Tope duro por temporada, incluso con dilemas de contexto obligatorio. */
    hardCap: 10,
    /** Semanas mínimas entre dos dilemas (antifatiga). */
    gap: 3,
    /**
     * Ritmo propio del club chico (N6–N5): más dilemas y más juntos, para que no haya semanas y semanas sin nada que
     * decidir. `maxSpacing` es la separación máxima buscada: hasta ahí el dilema cede la semana si ya hay otra decisión
     * sobre la mesa; llegado ahí aparece igual. N4–N1 usan los valores de arriba, sin cambios.
     */
    smallClub: {
      tiers: [5, 6] as readonly number[],
      perSeason: [9, 11] as const,
      firstSeasonPerSeason: [9, 11] as const,
      hardCap: 13,
      gap: 2,
      maxSpacing: 5,
    },
    /** Ventana del calendario en la que pueden aparecer. */
    firstWeek: 2,
    lastWeek: 42,
    /**
     * Semanas de silencio (cargadas): pretemporada (Sem 1), cierre de cada ventana de mercado (Sem 4 y 27) y
     * play-offs (Sem 43 y 44). El cierre de temporada no admite dilemas (solo se juega semana a semana hasta la 42).
     */
    silentWeeks: [CALENDAR.preseason[0], CALENDAR.windows[0][1], CALENDAR.windows[1][1], CALENDAR.playoffSemis, CALENDAR.playoffFinal] as readonly number[],
    /** Chance semanal mínima de un dilema cuando no es obligatorio todavía y ya pasó el intervalo mínimo. */
    weeklyChance: 0.2,
    /** Peso de un dilema institucional neutral frente a uno de vestuario, prensa o DT (los conflictos pesan más). */
    institutionalWeight: 0.6,
    /** Peso de un dilema del estado de ánimo del momento (éxito o crisis) frente a uno neutral (1). */
    moodWeight: 3,
    /** Peso de un dilema que ya apareció la temporada anterior (preferencia blanda por los que no se vieron). */
    lastSeasonWeight: 0.5,
    /** Estado de ánimo del club (`dilemmaMood`): umbrales de éxito y crisis. */
    mood: {
      /** Partidos de liga jugados antes de que la tabla cuente para el ánimo. */
      minPlayed: 5,
      /** Éxito: puesto máximo (pelea arriba). */
      topZone: 3,
      /** Crisis: puestos de abajo (los últimos N de la tabla, zona de descenso). */
      bottomZone: 3,
      /** Éxito: victorias seguidas (de los últimos 5 partidos). */
      goodStreak: 3,
      /** Crisis: partidos seguidos sin ganar. */
      badWinless: 3,
    },
    /** Queja del DT por el césped: estado por debajo del cual aparece. */
    pitchComplaint: 0.5,
    /** Queja del DT por lesiones: jugadores del plantel lesionados a la vez. */
    injuryStreak: 3,
    /** Semanas para decidir antes de que se aplique la opción por defecto. */
    expiresIn: 2,
    /** Registro de dilemas que se conserva (aprox. 6 temporadas con el tope duro). */
    logMax: 90,
    /** Ultimátum: partidos de liga seguidos sin ganar para que aparezca. */
    winlessRun: 4,
    /** Despedir al DT respaldado antes de estas semanas: penalización por contradicción. */
    contradictionWeeks: 10,
    contradictionApproval: -10,
    /**
     * Primera temporada de la carrera (arranque protegido): no hay dilemas antes de esta semana
     * (fecha 9) y solo aparecen los que no castigan caja ni vestuario en su opción equilibrada.
     */
    firstSeasonWeek: 6,
    /** Umbral de "destructivo" en el arranque: costo como fracción del ingreso anual. */
    firstSeasonMaxCost: 0.01,
  },
  classic: {
    /** Empuje de demanda en la semana del clásico (sin penalización de Crisis/Boicot). */
    demand: 1.45,
    /** Multiplicador de los deltas de aprobación y moral al ganar o perder un clásico. */
    deltaMultiplier: 2.0,
    /** Delta base de moral del plantel por resultado de un clásico (antes del multiplicador). */
    morale: 2,
    /** Delta base de aprobación por un clásico de copa (antes del multiplicador). */
    cupApproval: 4,
    /** Premio por ganar el clásico: fracción de la masa salarial semanal. */
    bonusWageShare: 0.5,
    /** Moral inmediata del plantel al prometer el premio. */
    bonusMorale: 4,
    /** Más opciones: premio chico y grande (fracción de la masa semanal y moral inmediata). El medio es el de arriba. */
    bonusSmall: { share: 0.25, morale: 2 },
    bonusBig: { share: 1.0, morale: 6 },
    /** Rival deportivo: diferencia máxima de puntos al cierre y temporadas sin compartir división para enfriarse. */
    sportingPoints: 3,
    sportingCooldown: 3,
  },
  giantKilling: {
    /** Divisiones de diferencia mínimas. */
    tiers: 2,
    approval: 15,
    reputation: 0.04,
  },
  idols: {
    minSeasons: 4,
    /** Titular en una temporada: partidos jugados / fechas de liga. */
    starterShare: 0.6,
    keySuccesses: 2,
    /** Cantera: entre los récords del club, o con estas cifras en el club. */
    academyApps: 150,
    academyGoals: 50,
    merchPerIdol: 0.1,
    merchCap: 0.25,
    /** Fracción de las caídas de moral colectiva que se absorbe en malas rachas. */
    moraleDamping: 0.25,
    exitApproval: [15, 22] as const,
    exitMorale: -6,
    tributeApproval: 12,
    exManagerConfidence: 85,
    exManagerApproval: 8,
  },
  awards: {
    valueBoost: 1.15,
  },
  poaching: {
    /** Supera la expectativa salarial por esta cantidad de puestos. */
    overperform: 4,
    /** Chance semanal (semanas 14–36) cuando cumple la condición; tras un ascenso, chance en la semana 2. */
    weeklyChance: 0.06,
    promotedChance: 0.5,
    weeks: [14, 36] as const,
    /** Obsoleta (Fase 4.1): el blindaje usa el sueldo real del DT (`managerWage * semanas`). Queda solo por un test histórico. */
    salaryShare: 0.05,
    blockConfidence: -25,
    /** Bloqueado: no renueva hasta volver a esta confianza. */
    rebuildConfidence: 75,
    /** Blindaje: aumento único, como fracción del sueldo anual de referencia. */
    shieldRaise: 0.35,
    /** DT con 4+ temporadas en el club o ex-ídolo: blindaje más razonable. */
    loyalSeasons: 4,
    loyalDiscount: 0.6,
    shieldConfidence: 8,
    promiseKeptConfidence: 10,
    promiseBrokenConfidence: -15,
    /** La compensación por el DT sale de `MANAGER_MARKET.compensation` (sueldo real y semanas de contrato, con tope). */
    interimConfidence: 70,
    /** Más opciones · pedir un jugador a cambio: valor del jugador entre estas fracciones de la cláusula (se cobra en especie, algo menos). */
    swapValue: [0.4, 0.85] as const,
    /** El sueldo del jugador pedido entra si cabe en el tope de sueldos o no pasa de esta fracción de la masa semanal actual. */
    swapWageShare: 0.08,
    /** Más opciones · que se vaya a fin de temporada: confianza que pierde el DT y parte de la cláusula que se cobra al cierre. */
    laterConfidence: -12,
    laterShare: 0.6,
  },
  /** Siguiente paso · historia de temporada (`story.ts`): un relato por temporada con meta propia y premio o castigo único al cierre. */
  story: {
    /** Cumplida: aprobación y hinchada (%). Incumplida: aprobación. */
    metApproval: 4,
    metFanbase: 0.005,
    missedApproval: -3,
    /** Peso de cada relato cuando aplica más de uno (el sorteo usa `soulRng`). */
    weights: { ascendido: 3, descendido: 3, aniversario: 3, idolo: 2, revancha: 2, cantera: 1, copa: 1, lleno: 1 } as Record<string, number>,
    /** Recién ascendido: puesto máximo para sostenerse. */
    risenRank: 16,
    /** Recién descendido: puesto hasta el que se considera «en carrera» por el ascenso (3 directos + play-off). */
    relegatedChaseRank: 6,
    /** Último año del ídolo: edad mínima y partidos de liga a jugar. */
    idolAge: 33,
    idolApps: 20,
    /** Joya de la cantera: edad máxima y partidos de liga a jugar. */
    youthMaxAge: 21,
    youthApps: 12,
    /** Aniversario redondo: cada tantos años; el primero de la carrera cae entre estas temporadas; edades posibles al caer. */
    anniversaryEvery: 25,
    anniversaryFirstSeason: [3, 10] as const,
    anniversaryAges: [100, 125, 150] as const,
    /** Aniversario: terminar en la mitad de arriba (puesto máximo). */
    anniversaryRank: 6,
    /** Año de copa: aplica tras una eliminación temprana; la meta es ganar partidos de copa según la división (N1 → N6). */
    cupEarlyExits: ['Primera ronda', 'Segunda ronda', 'Tercera ronda'] as readonly string[],
    cupWins: { 1: 2, 2: 2, 3: 1, 4: 1 } as Record<number, number>,
    /** Solo desde esta división hacia arriba (en N6–N5 la copa casi siempre cruza con rivales de más arriba). */
    cupMaxTier: 4,
    /** Estadio lleno: partidos de local de liga a agotar y hinchada mínima (fracción de la capacidad) para que aplique. */
    soldOutMatches: 12,
    soldOutFanShare: 0.9,
  },
  /** Siguiente paso · periodista del club (`press.ts`): columnas en Noticias y memoria de decisiones. */
  press: {
    /** Crónica: diferencia de puestos frente a lo esperado que todavía cuenta como «en línea» (±). */
    chronicleLineBand: 2,
    /** Fechas de liga entre columnas (mín.–máx.): 6–7 columnas por temporada. */
    gap: [5, 6] as const,
    /** Decisiones recordadas (las más viejas se descartan) y cuántas recientes puede citar una columna. */
    memoryMax: 30,
    recallWindow: 6,
    /** Largo máximo de cada recuerdo. */
    memoryChars: 160,
    /** Tono: aprobación por debajo de la cual la tribuna «no perdona» y por encima de la cual «acompaña». */
    lowApproval: 35,
    highApproval: 65,
    /** Crónica de fin de temporada: oraciones mínimas y máximas, y racha mínima que se cuenta. */
    chronicleSentences: [2, 4] as const,
    chronicleStreak: 3,
  },
} as const;

/* ------------------------------------------------------------------ */
/* Presupuesto de la ventana del DT (Fase B)                           */
/* ------------------------------------------------------------------ */
export type BudgetTier = 'Austeridad' | 'Bajo' | 'Medio' | 'Alto';

export const WINDOW_BUDGET = {
  tiers: ['Austeridad', 'Bajo', 'Medio', 'Alto'] as readonly BudgetTier[],
  /** Techo de traspasos y primas de la ventana, como fracción del ingreso anual de la división (N6–N5: £0). */
  share: { Austeridad: 0, Bajo: 0.05, Medio: 0.12, Alto: 0.22 } as Record<BudgetTier, number>,
  /** Escala por división: los precios bajaron (VALUATION.division) y el techo baja casi igual; un poco menos, porque las primas de los libres dependen del sueldo y no bajaron. */
  divisionScale: { 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.5, 5: 1, 6: 1 } as Record<number, number>,
  /**
   * Margen de masa salarial que habilita el escalón elegido: tope = masa de REFERENCIA de la división × (1 + margen),
   * sin componerse ventana tras ventana. Nunca baja un tope mayor. Es lo único que diferencia los escalones en N6–N5.
   */
  wageRoom: { Austeridad: 0, Bajo: 0.1, Medio: 0.3, Alto: 0.45 } as Record<BudgetTier, number>,
  /** Cantidad de refuerzos que propone el DT (mín.–máx.; tope duro 4). */
  proposals: { Austeridad: [0, 1], Bajo: [1, 2], Medio: [2, 3], Alto: [3, 4] } as Record<BudgetTier, readonly [number, number]>,
  /** Escalón estándar (simulaciones automáticas, partidas viejas o si el presidente no elige): el más alto que la caja permite, sin pasar de este. */
  standard: 'Medio' as BudgetTier,
} as const;

/**
 * Bloque 5 · Fase 3 — Mercado vivo: tandas de pedidos del DT en toda la ventana, ofertas por necesidad del comprador,
 * contraoferta, tope de titulares vendidos, traspasos chicos de la IA en N6–N5 y la compensación por el DT.
 * El azar sale de sub-semillas (nunca de `g.rng`).
 */
export const MERCADO_VIVO = {
  /** Fracción del techo de la ventana que gasta la primera tanda (el resto se reparte en las siguientes). */
  firstBatchShare: 0.5,
  /** Fracción del margen salarial que puede usar la primera tanda (las siguientes, todo lo que quede). */
  firstBatchWageShare: 0.85,
  /**
   * Parte de lo cobrado por vender un jugador (oferta aceptada o cláusula) que vuelve al techo de la ventana en curso:
   * el DT puede reponer sin que vender lo deje con el techo viejo. Menos de 1: reponer nunca sale gratis.
   */
  saleToCeilingShare: 0.9,
  /** Pedidos esperados por tanda según el escalón (DT estándar). La primera tanda lleva `firstBatchWeight`; las demás, `laterBatchWeight`. */
  batchBase: { Austeridad: 0.45, Bajo: 1.6, Medio: 2.6, Alto: 3.6 } as Record<BudgetTier, number>,
  firstBatchWeight: 1,
  laterBatchWeight: 0.3,
  /** Factor del DT: scouting (por punto de S sobre el estándar de la división), confianza y perfil (por paciencia del DT). */
  scoutingK: 0.012,
  scoutingMin: 0.6,
  scoutingMax: 1.5,
  confidenceBase: 0.7,
  confidenceSlope: 0.6,
  /** Perfil: Exigente (impaciente) ×1,3 y Austero (paciente) ×0,7. */
  profile: { exigente: 1.3, austero: 0.7 },
  /** Vetos de la ventana a partir de los cuales el DT pide menos, y cuánto. */
  vetoesBeforeLess: 3,
  vetoFactor: 0.6,
  /** Plazo de un pedido: 1–2 semanas (siempre >= semana de generación + 1). */
  proposalWeeks: [1, 2] as const,
  /** Ofertas por tus jugadores. */
  bids: {
    /** Clubes compradores: misma división y hasta esta cantidad de divisiones por encima. */
    tiersAbove: 2,
    /** Máximo de ofertas nuevas por semana y de ofertas pendientes a la vez. */
    perWeek: 2,
    pending: 4,
    /** Probabilidad semanal por jugador = 1 − exp(−k × suma de la necesidad de los compradores). */
    interestK: 0.009,
    /** N6–N5 (sin traspasos pagos): solo vendés y los compradores son de N4+; el interés semanal se multiplica por esto. */
    unpaidBoost: 3,
    /** Multiplicador del interés: en venta, quiere irse, premiado. */
    listedBoost: 2.5,
    /** Necesidad: el jugador sería titular / mejora (escala por la mejora, 6 puntos de OVR = máxima), falta cobertura en el puesto, promesa. */
    starterNeedMin: 0.35,
    depthNeed: 0.4,
    prospectNeed: 0.35,
    /** Un comprador sin necesidad de al menos este valor no ofrece. */
    minNeed: 0.3,
    /** Máximo que paga el comprador sobre su oferta: 1 + (min..max) según necesidad y caja. */
    reserveExtra: [0.04, 0.3] as const,
    /**
     * Coherencia (Bloque 5, punto 8; solo vendedores de N6–N5, sin traspasos pagos: en N4–N2 las ofertas ya rondan 4–5 años
     * de sueldo y el arbitraje de la Invariante 6 vive de ellas): un comprador de división superior solo oferta por quien le sirve (OVR ≥ mínimo de su
     * división − `aboveMargin`, o ≤ `prospectAge` años con potencial ≥ ese mínimo). El precio parte del valor en la división
     * del vendedor, con `buyerQualityPlus` por cada división que el comprador está por encima, y tiene un tope: `revenueCap`
     * del ingreso anual del vendedor.
     */
    aboveMargin: 5,
    prospectAge: 21,
    buyerQualityPlus: 0.08,
    /** Tope por división del vendedor (N6–N5), fracción de su ingreso anual (antes 0,2 en ambas). */
    revenueCap: { 5: 0.06, 6: 0.1 } as Record<number, number>,
    /** Tope por años de sueldo de mercado (`wRef(OVR)`) del jugador. */
    maxWageYears: 5,
    /** Contraoferta: se pide este múltiplo del monto. Hasta `reserve` acepta; hasta `reserve × haggle` rebaja al máximo; más se va. */
    counterAsk: 1.2,
    haggle: 1.12,
    /** Tope de titulares vendidos por ventana y golpes por vender al clásico. */
    maxStartersSold: 3,
    classicSaleApprovalHit: 2,
  },
  /** N6–N5, clubes IA entre sí ("compensación"): tope por jugador como fracción del ingreso anual del comprador. */
  aiSwaps: {
    perWeek: 1,
    revenueCap: 0.012,
    /** Fracción del valor del jugador (en la división del comprador) que se paga, antes del tope. */
    valueShare: 0.5,
    /** La masa salarial de comprador y vendedor no sube más que este múltiplo de la propia por el intercambio. */
    wageTolerance: 1.03,
  },
} as const;

/**
 * Escenarios de ocupación de la pretemporada: aprobación representativa de cada campaña y, desde el Bloque 4, su
 * contexto de tribuna: racha típica (`streak`: victorias seguidas si es positiva, partidos sin ganar si es negativa) y
 * situación en la recta final (`stretch`). La ocupación es el promedio de la temporada (fechas normales + recta final).
 */
export const OCCUPANCY_SCENARIOS = {
  mala: { label: 'Mala campaña', approval: 30, streak: -3, stretch: 'abajo' },
  media: { label: 'Mitad de tabla', approval: 55, streak: 0, stretch: 'mitad' },
  arriba: { label: 'Pelea arriba', approval: 80, streak: 2, stretch: 'pelea' },
} as const;

/** Percepción del precio de la entrada (p = entrada / referencia): techo de cada etiqueta. */
export const PRICE_PERCEPTION = [
  { max: 0.85, label: 'Muy barata' },
  { max: 1.1, label: 'Justa' },
  { max: 1.3, label: 'Cara' },
  { max: Infinity, label: 'Abusiva' },
] as const;

/**
 * Efecto del precio de la entrada sobre la convergencia anual de la hinchada (multiplica la tasa 25/45/50 %).
 * Crecimiento (techo arriba de la hinchada): barato acompaña, caro frena. Caída (techo abajo, mala campaña):
 * caro la acelera, barato la amortigua. Justa = 1 (sin efecto).
 */
export const PRICE_FAN_EFFECT = {
  growth: { 'Muy barata': 1.2, Justa: 1, Cara: 0.6, Abusiva: 0.25 },
  decline: { 'Muy barata': 0.8, Justa: 1, Cara: 1.3, Abusiva: 1.6 },
} as const;

/**
 * Curva de conversión de abonos (elasticidad del descuento). El abono responde a su precio efectivo
 * x = p·(1 − d), nunca a d aislado, con una curva propia normalizada a 1 en el abono estándar (p = 1, d = 10 %).
 * Los abonados del estándar son de dos tipos:
 * - Núcleo duro (`coreShare`): saca abono casi a cualquier precio; gasta lo mismo (elasticidad `coreElasticity`).
 * - Por conveniencia: solo saca abono si ahorra claramente frente a la entrada de referencia. Logística centrada en
 *   `convenienceMidpoint` (5 % de ahorro) y de ancho `convenienceWidth`: sin descuento casi desaparece y con
 *   descuentos grandes se satura (rendimientos decrecientes).
 * Con p = 1: d = 0 → ×0,67 de abonados; 10 % → ×1; 20 % → ×1,23; 25 % → ×1,29 (con los cazadores de ofertas).
 *
 * Fidelidad (`loyalty`): el abonado va a todos los partidos de liga. Cada abonado de más (o de menos) frente a los
 * que habría con el descuento estándar, al mismo precio de entrada, suma (o resta) esta asistencia por partido: el
 * hincha que con abono va siempre y sin abono iría solo a algunos. Con el descuento estándar no cambia nada.
 * Con 0,3 y la parte de la entrada en lo que gasta cada asistente (entrada / (entrada + consumo) ≈ 0,7 en todas las
 * divisiones), el 10 % deja más caja en la temporada que el 0 % mientras el 0 % pierda más de ~24 % de abonados.
 */
export const SEASON_TICKET_CURVE = {
  coreShare: 0.7,
  coreElasticity: 1,
  convenienceMidpoint: 0.95,
  convenienceWidth: 0.025,
  /**
   * Cazadores de ofertas: solo aparecen con descuentos de más del 10 % (logística centrada en 15 % de descuento sobre la
   * referencia, ancho `dealWidth`) y se saturan cerca del 20 %. Hacen que un descuento alto deje más caja hoy que el
   * estándar, a cambio de cobrar menos por partido toda la temporada. Con p = 1: 20 % → ×1,23; 25 % → ×1,29.
   */
  dealShare: 0.11,
  dealMidpoint: 0.85,
  dealWidth: 0.015,
  /**
   * Fidelidad según la aprobación (puntos [aprobación, asistencia extra por abonado de más], interpolados y fijos fuera
   * del rango). En una mala campaña el abonado va igual y el que no tiene abono se queda en casa (0,5); a mitad de tabla
   * 0,3; peleando arriba el hincha va de todos modos, con o sin abono (0,1). Por eso el 0 % es la apuesta a una gran
   * campaña y el descuento alto es el seguro para una mala. Con el descuento estándar no cambia nada.
   */
  loyaltyByApproval: [
    [30, 0.5],
    [45, 0.3],
    [65, 0.3],
    [80, 0.1],
  ] as ReadonlyArray<readonly [number, number]>,
} as const;

/**
 * Pulido visual (cierre del rediseño "Estadio de noche"): reglas de generación que se ven en pantalla.
 * Arqueros del plantel inicial dentro de un rango realista y abreviaturas de división para vistas apretadas.
 */
export const VISUAL_POLISH = {
  /** Arqueros de un plantel recién generado: nunca menos de 2 ni más de 3. */
  startKeepers: { min: 2, max: 3 },
  /** Nombre abreviado de cada división, para cuando el oficial no entra en una línea. */
  tierShortName: {
    1: 'Premier League',
    2: 'Championship',
    3: 'League One',
    4: 'League Two',
    5: 'National League',
    6: 'National North/South',
  } as Record<Tier, string>,
} as const;

/* ------------------------------------------------------------------ */
/* Pedido del DT: sugerencia acotada de salidas                        */
/* ------------------------------------------------------------------ */
/**
 * El DT puede sugerir una salida (lista de transferibles o disponible para cesión) solo con un motivo real del motor.
 * Nunca vende ni cede: solo marca al jugador; la venta llega como oferta y la cesión se confirma en su ficha.
 */
export const EXIT_SUGGESTION = {
  /** Sugerencias como máximo por ventana de mercado (no cuentan como pedidos de fichaje). */
  perWindow: 1,
  /** Plantel largo: jugadores + pedidos de fichaje pendientes desde este número el DT sugiere una salida (igual al umbral `SQUAD.longFrom`). */
  fullSquadFrom: SQUAD.longFrom,
  /** Juvenil con potencial sin minutos: edad máxima, margen mínimo POT − OVR y partidos jugados (fracción de los del club). */
  youthMaxAge: 21,
  youthPotGap: 5,
  youthMaxAppsShare: 0.25,
  /** Suplente caro: sueldo desde este múltiplo de W_ref(OVR). */
  expensiveRatio: 1.3,
  /** Arqueros propios que el DT nunca propone dejar ir (se queda con al menos estos). */
  minKeepers: 2,
  /** Confianza del DT si el presidente bloquea un descarte necesario (plantel largo, desde `fullSquadFrom` contando pedidos). */
  keepConfidence: -2,
  /** Más opciones: «Bajarle el sueldo» (fracción que se recorta y moral que pierde; el Ambicioso pierde más y pide irse) y «Pedirle al DT que lo use más» (confianza del DT que cuesta y moral que gana). */
  cut: { share: 0.2, morale: -12, ambitiousMorale: -18 },
  use: { confidence: -4, morale: 8 },
} as const;

/* ------------------------------------------------------------------ */
/* Más opciones en las elecciones (tanda 2: ofertas, renovaciones)     */
/* ------------------------------------------------------------------ */
export const MAS_OPCIONES = {
  /**
   * Oferta por un jugador, «Vender con % de reventa»: se cobra `1 − discount` del monto ahora y `profitShare` de la
   * ganancia (precio de la reventa − lo que pagó el comprador) si ese club lo vende dentro de `seasons` temporadas,
   * con tope de `capShare` × el monto de la oferta. Si no lo vende, al vencer se tasa a su valor de mercado de entonces
   * (en la división del vendedor de aquel día): la plata llega igual. Va al renglón `transfersIn` (cuenta en el FFP).
   */
  resale: { discount: 0.15, profitShare: 0.3, capShare: 0.4, seasons: 3 },
  /**
   * Renovación a 1, 2 o 3 años: múltiplo del sueldo que pide por año de contrato (1 año más caro; 3 años más barato).
   * «Renovar con rebaja»: ofrece `wage` × lo que pide, por `years` años; moral que pierde si acepta o si rechaza.
   */
  renewal: {
    yearsWage: { 1: 1.08, 2: 1.0, 3: 0.94 } as Record<1 | 2 | 3, number>,
    discount: { wage: 0.85, years: 2, moraleAccepted: -10, moraleRejected: -8 },
  },
} as const;

/* ------------------------------------------------------------------ */
/* Mercado de DTs, interino, compensación y capacitación diferida      */
/* ------------------------------------------------------------------ */
/**
 * Solo el club del usuario. Los candidatos del mercado salen de una sub-semilla (partida + temporada + bloque de
 * semanas): mirar el mercado no consume el RNG de la partida y la lista solo cambia al pasar de bloque.
 */
export const MANAGER_MARKET = {
  /** Nivel estándar del DT de cada división (promedio de C/M/S): base + (6 − división) × paso. */
  levelBase: 34,
  levelPerTier: 7,
  /** Semanas que dura cada lista del mercado (se renueva al empezar el bloque siguiente). */
  refreshWeeks: 2,
  /** Candidatos visibles en total (el ex-ídolo, si hay, ocupa uno de los lugares). */
  candidates: [3, 4] as const,
  /** Más opciones: candidatos visibles en total (los de siempre más perfiles nuevos con sub-semilla propia, `extraProfiles`). */
  totalCandidates: 5,
  extraProfiles: ['formador', 'ojeador'] as const,
  /**
   * Perfiles del mercado. `level`: escalón respecto del nivel estándar; `wage`: múltiplo del sueldo estándar;
   * `years`: años de contrato con su club (0 = libre, sin compensación); `patience`: perfiles de paciencia posibles.
   */
  profiles: {
    consagrado: { level: [3, 7], wage: [1.25, 1.7], age: [42, 58], potMargin: [4, 12], years: [1, 3], patience: ['Normal', 'Impaciente'] },
    enAscenso: { level: [0, 4], wage: [1.0, 1.3], age: [36, 46], potMargin: [8, 18], years: [1, 2], patience: ['Normal', 'Impaciente'] },
    joven: { level: [-3, 1], wage: [0.8, 1.05], age: [34, 42], potMargin: [12, 25], years: [0, 0], patience: ['Normal', 'Impaciente'] },
    veterano: { level: [-4, -1], wage: [0.7, 0.95], age: [52, 66], potMargin: [2, 8], years: [0, 0], patience: ['Paciente', 'Normal'] },
    /** Más opciones. `skew`: puntos que pasan entre C / M / S sin cambiar el nivel (coaching fuerte y poco ojo; o ojo fuerte y poco grupo). */
    formador: { level: [-2, 2], wage: [0.85, 1.1], age: [34, 42], potMargin: [16, 28], years: [0, 0], patience: ['Paciente', 'Normal'], skew: [8, 0, -8] },
    ojeador: { level: [-1, 3], wage: [0.95, 1.25], age: [40, 54], potMargin: [4, 12], years: [1, 2], patience: ['Normal', 'Impaciente'], skew: [-4, -4, 8] },
  },
  /** Paciencia: multiplicador de las caídas de confianza y confianza con la que asume. */
  patience: {
    Paciente: { k: 0.75, confidence: 65 },
    Normal: { k: 1, confidence: 60 },
    Impaciente: { k: 1.35, confidence: 55 },
  },
  /**
   * Compensación por un DT con contrato (cuando otro club se lleva al del usuario o cuando el usuario contrata a uno
   * con club): `wageShare` × sueldo semanal real × semanas de contrato que le quedan (hasta `maxWeeks`), con tope de
   * `revenueCap` × ingreso anual de la división del usuario. Nunca más que lo que cuesta reemplazarlo.
   */
  compensation: { wageShare: 0.5, maxWeeks: 52, revenueCap: 0.03 },
  /**
   * Bloque 5 · Fase 3: lo que PAGA el club de arriba por llevarse al DT del usuario (robo y cláusula). Es la compensación
   * por contrato multiplicada por (ingreso del comprador / ingreso del usuario)^`buyerExponent` (entre 1 y `maxScale`), con tope de
   * `maxRevenueShare` del ingreso anual del usuario. Contratar un reemplazo de nivel parecido cuesta menos: vender deja saldo.
   * `continuityMatches`: partidos de adaptación del reemplazo (penalidad táctica de estilo) y su confianza máxima al asumir.
   */
  poach: { buyerExponent: 0.6, maxScale: 3, maxRevenueShare: 0.1, continuityMatches: 6, continuityConfidenceCap: 55 },
  /** Elección automática (bots, simulaciones y vencimiento del interinato): parte de la caja positiva que puede usar. */
  autoCashShare: 0.5,
  interim: {
    /** Nivel del interino respecto del estándar de la división. */
    level: [-8, -6] as const,
    /** Semanas sin castigo; desde la siguiente caen aprobación y moral, cada semana un escalón más. */
    graceWeeks: 2,
    approvalStep: 1.5,
    moraleStep: 1,
    /** Tope duro: en esta semana del interinato la elección es obligatoria (no se juega sin elegir; bots: mejor asequible). */
    maxWeeks: 5,
    /** Años de contrato al confirmarlo. */
    confirmYears: 2,
    /** Coaching máximo que cuenta para la evolución de los jugadores con el interino (50 = sin bonus de desarrollo). */
    devCoachCap: 50,
  },
  /** Capacitación diferida: se paga al empezar y termina en 1–2 semanas (si el DT se va antes, se pierde). */
  course: { weeks: [1, 2] as const },
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 2: lesiones, césped, gastronomía y tienda                    */
/* ------------------------------------------------------------------ */
/**
 * Lesiones (simétricas para toda la liga): por titular y partido,
 * `base × edad × (1 + fatigueK·fatiga del club) × (1 + pitchK·(pitchRef − césped)) × (1 − trainingK·(C − 50)/49)`.
 * Con césped y DT estándar, ~4–7 lesiones por plantel en una temporada. Las semanas son de baja real (partidos que
 * se pierde): leves 1–3 (75 %), medias 4–6 (19 %) y graves 8–16 (6 %).
 */
export const INJURIES = {
  base: 0.0115,
  /** [edad máxima del tramo, factor]: 31+ sube el riesgo. */
  age: [
    [23, 0.85],
    [30, 1],
    [33, 1.4],
    [99, 1.75],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Carga de partidos: fatiga del club (0–2,5 por copa y copa continental). */
  fatigueK: 0.2,
  /** Césped del estadio donde se juega (cancha neutral: factor 1). */
  pitchRef: 0.6,
  pitchK: 0.75,
  /** Entrenamiento: coaching del DT (C 99 → −20 %, C 1 → +20 %). */
  trainingK: 0.2,
  weeks: [
    [1, 30],
    [2, 25],
    [3, 20],
    [4, 8],
    [5, 6],
    [6, 5],
    [8, 3],
    [10, 1.5],
    [12, 1],
    [16, 0.5],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Arquero juvenil de emergencia (sin arqueros sanos): OVR mínimo de la división menos esto. */
  emergencyKeeperGap: 6,
  /** El DT y la IA planifican el plantel con los lesionados que vuelven en 6 semanas o menos (contador <= 7). */
  planningHorizon: 7,
} as const;

/* ------------------------------------------------------------------ */
/* Cansancio por jugador y rotación (todos los clubes por igual)       */
/* ------------------------------------------------------------------ */
/**
 * Cada jugador acumula cansancio (0–100) al jugar y lo descarga cada semana. Hasta `free` no pasa nada; de ahí a `full`
 * resta OVR efectivo hasta `maxPenalty`. Con un partido por semana un jugador de hasta 29 años se estabiliza apenas por
 * encima de `free`; dos partidos en la semana o 32+ años ya se notan.
 */
export const LOAD = {
  max: 100,
  free: 35,
  full: 80,
  maxPenalty: 4,
  /** Cansancio que suma un partido jugado, antes de la edad y el puesto. */
  matchGain: 31,
  /** [edad máxima del tramo, factor]: cuanto más grande, más cansa cada partido. */
  ageGain: [
    [23, 0.9],
    [29, 1],
    [31, 1.1],
    [33, 1.3],
    [99, 1.5],
  ] as ReadonlyArray<readonly [number, number]>,
  /** El arquero se cansa mucho menos. */
  keeperGain: 0.35,
  /** Parte del cansancio que queda tras una semana. */
  retention: 0.55,
  /** Lo que baja esa parte cada nivel del centro de entrenamiento (nivel 0 a 10). */
  trainingRecovery: [0, 0.012, 0.024, 0.036, 0.048, 0.06, 0.066, 0.072, 0.077, 0.082, 0.085],
  /** Riesgo de lesión: hasta `k` más (con cansancio `max`) a partir de `from`. */
  injury: { from: 25, k: 2.2 },
  /**
   * Pedido al DT: desde qué cansancio empieza a preferir un suplente (`restFrom`), cuántos puntos de OVR le «descuenta»
   * al titular por cada punto de más (`restK`) y el máximo (`restCap`). Eso solo pesa al ELEGIR el once, no en el
   * rendimiento. `injury` multiplica el riesgo de lesión de todo el que juega (cuidar incluye prácticas más livianas).
   * El canje: «titulares» rinde apenas más y se lesiona mucho más; «cuidar», al revés. La IA usa `default`.
   * Si «equilibrado» descansa de más (`restFrom` más bajo o `restCap` más alto), «titulares» pasa a convenir siempre.
   */
  rotation: {
    options: {
      titulares: { restFrom: 100, restK: 0, restCap: 0, injury: 1.4 },
      equilibrado: { restFrom: 23, restK: 0.3, restCap: 5, injury: 1 },
      cuidar: { restFrom: 24, restK: 0.35, restCap: 6, injury: 0.7 },
    },
    default: 'equilibrado',
    /** Confianza del DT que cuesta cambiar el pedido (la paciencia del DT la escala). */
    confidenceCost: 4,
    /** Semanas entre un cambio y el siguiente. */
    cooldownWeeks: 6,
    /** Jugadores cansados que muestra el selector. */
    tiredShown: 5,
  },
  /** Alineación en la Copa Nacional. */
  cup: {
    /** Cuánto pesa (en OVR) ser juvenil al armar el equipo de suplentes. */
    youthBias: 4,
    /** Moral de cada jugador del equipo de suplentes y juveniles. */
    benchMorale: 5,
    /** Aprobación que se pierde si el equipo de suplentes queda eliminado. */
    exitApproval: 3,
  },
} as const;

/**
 * Césped (0–1, todos los clubes): se gasta en cada partido de local y se recupera cada semana según el cuidado.
 * El cuidado estándar ya está dentro de infraestructura y staff (la IA siempre lo usa): con él, la cancha arranca en
 * 0,60 y se mantiene entre ~0,42 y su techo de 0,70 temporada tras temporada. Reducido ahorra y la cancha se hunde; intensivo cuesta
 * y la mejora. Costo del cuidado: fracción de la infraestructura estándar semanal de la división.
 */
export const PITCH = {
  start: 0.6,
  min: 0.1,
  max: 1,
  wearPerHomeMatch: 0.03,
  /**
   * Costo sobre infraestructura y staff semanal. El ahorro de `reducido` (≈0,6 % del ingreso anual) queda muy por
   * debajo de lo que cuesta reponer con resiembras la recuperación que pierde (≈1,3 %): nunca sale gratis.
   */
  care: {
    reducido: { recovery: 0.004, cost: -0.01875, cap: 1 },
    // Estándar recupera solo hasta `cap`: la IA queda estable en calendarios cargados y no trepa gratis.
    estandar: { recovery: 0.014, cost: 0, cap: 0.7 },
    intensivo: { recovery: 0.022, cost: 0.03125, cap: 1 },
  },
  /** Resiembra: costo sobre el ingreso anual de la división; suma `gain` (35 puntos) hasta `cap` (90 %). */
  reseed: { cost: 0.012, gain: 0.35, cap: 0.9 },
  /** Al tocar el piso (`min`), la liga obliga a resembrar a `costMult` veces el precio. */
  forcedReseedMult: 1.5,
  /** Aviso en Noticias al bajar de este estado. */
  warnBelow: 0.2,
  /** Localía completa desde `homeFull`; baja lineal hasta `homeMinFactor` en el piso. */
  homeFull: 0.35,
  homeMinFactor: 0.5,
} as const;

/**
 * Gastronomía y tienda (solo el usuario; la IA no construye: su economía queda exacta). El nivel 0 es la economía
 * actual: el consumo por asistente (gastronomía y palcos) y las camisetas. Cada nivel (hasta 3) suma `uplift` sobre
 * ese ingreso base del club, con una inversión y un OpEx semanal fijo anclados a la división en que se construye:
 * - Gastronomía: base de la división = asistencia media × consumo base × 19 partidos de local.
 * - Tienda: base de la división = 10 % del bloque no-taquilla (camisetas estándar).
 * OpEx = `opexFixed` + `opexShare` × base / 52 (se fija al construir: si el club desciende, lo sigue pagando).
 * En N6 dan pérdida; la tienda recién rinde de N4 para arriba (payback de 2,5–4 temporadas).
 */
export const VENUES = {
  catering: { levels: 3, uplift: 0.12, opexFixed: 100, opexShare: 0.05, investShare: 0.14, weeks: 6 },
  shop: { levels: 3, uplift: 0.4, opexFixed: 80, opexShare: 0.13, investShare: 0.75, weeks: 10 },
} as const;

/**
 * Bloque 5 · instalaciones del club (solo el usuario; la IA y los bots no construyen: ningún invariante se mueve). Cada
 * nivel nuevo es una obra con inversión (fracción del ingreso anual de la división, creciente por nivel) y un gasto
 * semanal fijo (`opexFixed` + `opexShare` × infraestructura y staff semanal) que se fija al construir y se suma a
 * infraestructura. Cerrar no existe: lo construido se queda. Nunca rinden más de lo que cuestan en una temporada:
 * el recupero es de varias temporadas desde N4 y en N6–N5 no se paga (el gasto fijo se come el ingreso).
 * - `training` (0–10): suma `coachBonus[nivel]` puntos de coaching a la evolución anual (tope `coachCap`) y baja el riesgo de
 *   lesión `injuryCut[nivel]` (acumulados, rendimiento decreciente desde el N6; el gasto fijo crece con `opexGrowth`).
 * - `medical` (0–10): las lesiones duran `durationCut[nivel]` menos (mínimo 1 semana).
 * - `museum` (0–6): ingreso fijo semanal = `incomeShare[nivel]` × ingreso anual × hinchada relativa (entre `fanMin` y
 *   `fanMax` veces el público medio de la división) × factor de reputación, repartido en 52 semanas.
 * - `parking` (0–6): `demandBonus[nivel]` más de demanda en los partidos de local (se nota solo si sobra lugar en la cancha).
 */
export const FACILITIES = {
  training: {
    levels: 10,
    invest: [0.04, 0.06, 0.09, 0.13, 0.18, 0.24, 0.31, 0.4, 0.51, 0.65],
    weeks: [8, 10, 12, 14, 16, 18, 20, 22, 24, 26],
    opexFixed: 60,
    opexShare: 0.018,
    opexGrowth: [1, 1, 1, 1, 1, 1.3, 1.6, 1.9, 2.2, 2.5],
    /** Coaching acumulado por nivel (0 = nivel 1) y recorte acumulado del riesgo de lesión; rendimiento decreciente desde el N6. */
    coachBonus: [5, 10, 15, 20, 25, 27, 29, 30.5, 32, 33],
    injuryCut: [...[1, 2, 3, 4, 5].map((n) => n * 0.05), 0.27, 0.29, 0.305, 0.315, 0.32],
    coachCap: 99,
  },
  medical: {
    levels: 10,
    invest: [0.03, 0.045, 0.07, 0.1, 0.14, 0.18, 0.23, 0.3, 0.38, 0.48],
    weeks: [6, 8, 10, 12, 14, 16, 18, 20, 22, 24],
    opexFixed: 50,
    opexShare: 0.014,
    opexGrowth: [1, 1, 1, 1, 1, 1.3, 1.6, 1.9, 2.2, 2.5],
    /** Recorte acumulado de la duración de las lesiones por nivel. */
    durationCut: [...[1, 2, 3, 4, 5].map((n) => n * 0.09), 0.475, 0.495, 0.51, 0.52, 0.525],
  },
  museum: {
    levels: 6,
    invest: [0.07, 0.09, 0.11, 0.14, 0.18, 0.23],
    weeks: [8, 10, 12, 14, 16, 18],
    opexFixed: 50,
    opexShare: 0.012,
    opexGrowth: [1, 1, 1, 1.4, 1.8, 2.2],
    /** Parte acumulada del ingreso anual por nivel (con techo: cada nivel suma menos que el anterior desde el N4). */
    incomeShare: [0.02, 0.04, 0.06, 0.075, 0.088, 0.1],
    fanMin: 0.4,
    fanMax: 1.6,
  },
  parking: {
    levels: 6,
    invest: [0.06, 0.09, 0.13, 0.18, 0.24, 0.31],
    weeks: [6, 8, 10, 12, 14, 16],
    opexFixed: 60,
    opexShare: 0.008,
    opexGrowth: [1, 1, 1, 1.4, 1.8, 2.2],
    /** Demanda de local acumulada por nivel. */
    demandBonus: [0.03, 0.06, 0.09, 0.11, 0.125, 0.14],
  },
  /** Más allá de estas temporadas el recupero se muestra como «no se recupera». */
  maxPaybackSeasons: 30,
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 4: asistencia viva, furor y entradas agotadas                */
/* ------------------------------------------------------------------ */
/**
 * Entradas agotadas (UI): un partido de local se considera lleno cuando la asistencia llega a esta fracción de la
 * capacidad física, o cuando la demanda sin tope la supera (los que se quedaron afuera).
 */
export const SOLD_OUT = {
  share: 0.98,
} as const;

/**
 * Asistencia viva (todos los clubes por igual, IA y usuario con la misma fórmula). La demanda de liga es
 * `hinchada × E(p) × curvaAprobación × furor`, más la fidelidad de los abonados. El furor solo mueve la entrada suelta:
 * los abonos se venden en la Sem 1 sin él.
 */
export const ATTENDANCE_LIVE = {
  /**
   * Curva continua de la aprobación (puntos [aprobación, multiplicador], interpolados y fijos fuera del rango). Reemplaza
   * los escalones de las bandas (0,8 / 1,0 / 1,1) sin saltos en 40 ni en 75: coincide con ellos en el centro de cada
   * banda (Crisis 30 → 0,8; Estable 45–65 → 1,0; Euforia 80+ → 1,1). El Boicot conserva su techo del 40 % de la hinchada.
   */
  approvalCurve: [
    [30, 0.8],
    [45, 1],
    [65, 1],
    [80, 1.1],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Racha (memoria de `Club.form`, últimos 5): victorias seguidas suman demanda de forma progresiva (tope +15 %). */
  winStreak: [
    [2, 0.08],
    [3, 0.12],
    [4, 0.15],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Partidos seguidos sin ganar restan demanda. */
  winless: [
    [3, -0.06],
    [4, -0.08],
    [5, -0.1],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Recta final: últimas fechas de liga en las que la tabla mueve a la tribuna. */
  stretch: {
    matchdays: 12,
    /** Zona de pelea: N1 el Top 4 (Copa Continental); N2–N6 los 6 primeros (ascenso directo y play-off). */
    zoneTop: 4,
    zonePromotion: 6,
    /**
     * Sigue en la pelea quien está a lo sumo max(gapMin, gapPerMatch × fechas que quedan, incluida la de hoy) puntos del
     * último de la zona: 3 puntos con 12 fechas por jugar, 2 en las últimas 8.
     */
    gapMin: 2,
    gapPerMatch: 0.25,
    /** Zona de descenso: los últimos N de la tabla. */
    bottomZone: 3,
    /**
     * Demanda extra o perdida según la pelea: arriba +18 %; mitad de tabla sin nada en juego y zona de descenso −12 %
     * (así el promedio de la liga queda en su lugar: medido −0,1 % a +0,4 % de asistencia).
     */
    fighting: 0.18,
    mid: -0.12,
    bottom: -0.12,
  },
  /** Topes de seguridad del multiplicador vivo total (racha × recta final: el rango real es 0,79–1,36). */
  min: 0.75,
  max: 1.4,
  /**
   * Bloque 5 · Fase 2 (cancha llena): factor de demanda por posición en la tabla, desde la fecha `fromMatchday`. Lineal
   * de `first` (1.º) a `last` (último), media exacta 1. Multiplica la demanda de liga de TODOS los clubes junto con el
   * furor; el clásico y la copa no lo usan.
   */
  position: { fromMatchday: 6, first: 1.24, last: 0.76 },
} as const;

/**
 * Tienda reactiva (solo con Tienda construida): el momento deportivo multiplica el extra de la tienda (no las camisetas
 * base). Arriba (Top 4) o en racha (3+ victorias): +15 % cada uno, tope +25 %. Mala racha (3+ sin ganar) o zona de
 * descenso: −10 %. La tabla cuenta desde la fecha 5.
 */
export const SHOP_MOMENT = {
  minPlayed: 5,
  topZone: 4,
  bottomZone: 3,
  goodStreak: 3,
  badWinless: 3,
  up: 0.15,
  maxUp: 0.25,
  down: 0.1,
} as const;

/**
 * Dilema de camisetas agotadas (Bloque 4, ánimo de éxito): aparece en la liga con el club en el Top 4 o con 3+
 * victorias seguidas. La tanda extra suma esta fracción a la venta de camisetas hasta el cierre de la temporada
 * (`Club.merchBoost`, con tope `maxBoost`): conviene si la compra llega temprano y la racha sigue.
 */
export const MERCH_SELLOUT = {
  topZone: 4,
  streak: 3,
  boost: 0.2,
  maxBoost: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 1: aviso previo de quiebra y rescates               */
/* ------------------------------------------------------------------ */
/** Niveles del aviso previo de quiebra, en semanas hasta cruzar el tope de deuda (rojo también si ya hay alerta de administración). */
export const SOLVENCY = {
  redWeeks: 4,
  yellowWeeks: 12,
} as const;

/**
 * Medidas de rescate (solo con aviso amarillo o rojo, una por temporada). Cada tabla se indexa por el ánimo del club:
 * buena racha / normal / mala racha o último. Los montos son fracciones del ingreso anual de la división.
 */
export const RESCUE = {
  /** Préstamo de emergencia: principal, tasa anual (interés simple) y cuotas semanales. Siempre se devuelve más de lo que entra. */
  prestamo: { principal: { buena: 0.2, normal: 0.16, mala: 0.12 }, rate: { buena: 0.12, normal: 0.15, mala: 0.18 }, weeks: 52 },
  /** Colecta: aprobación mínima, caja, multiplicador de las caídas de aprobación por derrota y moral de todo el plantel. */
  colecta: {
    minApproval: { buena: 40, normal: 45, mala: 55 },
    cash: { buena: 0.02, normal: 0.015, mala: 0.01 },
    pressure: { buena: 1.5, normal: 1.75, mala: 2 },
    morale: { buena: -2, normal: -4, mala: -6 },
  },
  /** Rebaja temporal de sueldos: porcentaje, semanas, moral de los que aceptan y probabilidad de pedir irse (Ambiciosos que se niegan, solo en mala). */
  rebaja: {
    pct: { buena: 0.2, normal: 0.15, mala: 0.1 },
    weeks: 8,
    morale: { buena: -2, normal: -5, mala: -8 },
    wantsOutChance: 0.3,
    /** Personalidades que aceptan según el ánimo. */
    accepts: { buena: ['Leal', 'Profesional', 'Ambicioso'], normal: ['Leal', 'Profesional'], mala: ['Leal'] },
  },
  /** Venta de urgencia: candidatos, monto como fracción del valor y confianza del DT que cuesta vender a un titular habitual. */
  venta: { maxPlayers: 5, valueShare: { buena: 0.75, normal: 0.7, mala: 0.65 }, starterConfidenceHit: 6 },
  /** Sponsor auxiliar: caja, aprobación que cuesta y parte de las camisetas que se cede hasta el cierre de la temporada. */
  sponsor: { cash: { buena: 0.03, normal: 0.02 }, approvalHit: 3, merchCut: 0.15 },
} as const;

/* ------------------------------------------------------------------ */
/* Objetivo de la temporada (`objective.ts`)                           */
/* ------------------------------------------------------------------ */
/**
 * Qué se le pide al presidente según el puesto esperado (`Club.expectedRank`, ranking salarial de la división).
 * Los cortes reflejan lo que ya hace el motor: ascenso directo al 1°–2°, play-off al 3°–6° (zona de pelea de la recta
 * final), Copa Continental al Top 4 de N1 y descenso desde el 18° (`movements` en `season.ts`).
 */
export const OBJECTIVE = {
  /** Puesto esperado hasta este: pelear el título (N1) o el ascenso directo (N2–N6). */
  direct: 2,
  /** Hasta este puesto esperado (N2–N6): entrar al play-off (3.º a 6.º). */
  playoff: ATTENDANCE_LIVE.stretch.zonePromotion,
  /** Hasta este puesto esperado (N1): Copa Continental (Top 4). */
  continental: CONTINENTAL.leagueSlots,
  /** Desde este puesto esperado: el objetivo es salvarse del descenso. */
  survive: 15,
  /** Primer puesto que desciende (`pos >= 18` en `movements`). */
  relegationFrom: 18,
  /** «En línea»: a lo sumo este número de puestos del esperado, para arriba o para abajo. */
  onLine: 2,
  /** Frases del objetivo (`{slots}`: plazas continentales; `{rank}`: puesto esperado). */
  phrases: {
    title: { long: 'Pelear el título', short: 'título' },
    promotion: { long: 'Pelear el ascenso directo', short: 'ascenso directo' },
    continental: { long: 'Clasificar a la Copa Continental (Top {slots})', short: 'Copa Continental' },
    playoff: { long: 'Entrar al play-off de ascenso', short: 'play-off' },
    mid: { long: 'Mitad de tabla, cerca del {rank}°', short: 'mitad de tabla' },
    survive: { long: 'Salvarse del descenso', short: 'salvarse' },
  },
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 2: ampliaciones de tribunas                         */
/* ------------------------------------------------------------------ */
/**
 * Cuatro ampliaciones (una a la vez). `share`: butacas que suma, sobre la capacidad base (sin tribuna temporal ni butacas
 * cerradas). `closed`: parte de la capacidad base que se cierra mientras dura la obra (vuelve al terminar). `costFactor`:
 * costo por butaca = entrada de referencia × `ECONOMY.capacityCostGames` × `ECONOMY.works.capacity.costPerSeatFactor` ×
 * este factor (más grande = más barata la butaca). La tribuna temporal se alquila: `rentPerHomeGame` × entrada de
 * referencia × cada partido de local que queda de la temporada, por butaca; se desarma al cerrar sin reintegro.
 * Las obras siguen avanzando durante el receso de 8 semanas.
 */
export const EXPANSION = {
  chica: { share: 0.15, weeks: 8, closed: 0.05, costFactor: 1 },
  mediana: { share: 0.35, weeks: 14, closed: 0.1, costFactor: 0.95 },
  grande: { share: 0.75, weeks: 24, closed: 0.2, costFactor: 0.9 },
  temporal: { share: 0.2, weeks: 2, closed: 0, rentPerHomeGame: 0.7 },
  /** Piso de butacas de una obra: esta fracción de la capacidad estándar de la división. */
  minShare: 0.02,
  /** Partidos de muestra de la taquilla para estimar los hinchas que quedan afuera (si no, se usa el modelo de demanda). */
  minSampleGames: 3,
  /** Un recupero mayor a esto (temporadas) se informa como «no se recupera». */
  maxPaybackSeasons: 40,
  /** IA: amplía (chica, `AI.expandAt`) si la hinchada supera la capacidad base; mediana y grande desde estos cocientes hinchada / capacidad. */
  ai: { mediana: 1.1, grande: 1.4 },
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 2: hinchada al ascender según el éxito              */
/* ------------------------------------------------------------------ */
/**
 * La convergencia de la hinchada al ascender ya no es 45 % fijo: va de `min` a `max` (18–38 %: medido con 25–45 % el promedio salía ×1,6 y N6→N5 ×1,9, sobre la meta) según cómo se ascendió (`how`:
 * campeón > 2.º > play-off) y los puntos contra lo esperado (`pointsK` por punto sobre/bajo `expectedPoints`,
 * acotado a ±`pointsSpan`). Meta: ×1,3–1,6 la primera temporada, el campeón arriba.
 */
export const PROMOTION_FANS = {
  min: 0.18,
  max: 0.38,
  how: { champion: 0.5, second: 0.25, playoff: 0 },
  pointsK: 0.004,
  pointsSpan: 0.25,
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 2: sponsor que sigue al éxito                       */
/* ------------------------------------------------------------------ */
/**
 * Una vez por temporada (semanas `weeks`), con sponsor principal, si el club va `overperform`+ puestos mejor que lo
 * esperado, está en el Top `topZone` o lleva `winStreak`+ victorias seguidas, otro sponsor quiere su lugar.
 * A (cambiar): paga la rescisión y ofrece `switchRaise` (más cuanto mejor va, escala en `refRank`→1.º) por `switchYears`
 * temporadas, con cláusula `relegationCut` si se desciende. B (renovar): el actual iguala `renewRaise` y se extiende
 * `renewYears` temporadas fijas, inmune a descensos. C (seguir): sin cambios. Vence a las `expiresWeeks` semanas con C.
 * Ninguna domina: A gana si el club sigue arriba sin ascender; B si hay riesgo de descenso; C si el ascenso es probable
 * (el contrato más corto se renegocia con las cifras de la división nueva).
 */
export const SPONSOR_POACH = {
  weeks: [12, 30] as const,
  weeklyChance: 0.12,
  overperform: 3,
  topZone: 4,
  winStreak: 4,
  expiresWeeks: 2,
  switchRaise: [0.25, 0.4] as const,
  renewRaise: [0.1, 0.15] as const,
  /** Puesto desde el cual el club no suma «éxito»; el 1.º suma todo. */
  refRank: 10,
  switchYears: 2,
  renewYears: 2,
  relegationCut: 0.4,
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Fase 4: rendimiento visible (Estado del equipo, impacto de opciones)           */
/* ------------------------------------------------------------------ */
export const READINESS = {
  /** Un efecto de moral "dura" hasta que le queda esta fracción (la moral vuelve a su objetivo `PLAYERS.morale.drift` por semana). */
  decayShare: 0.3,
  /** Cantidad de mejoras que se destacan arriba del Estado del equipo. */
  topImprovements: 3,
  /** Por debajo de esto (en puntos de rendimiento) un cambio se considera ruido y no se muestra. */
  noiseFloor: 0.05,
  /** Tope de goles al integrar la distribución de Poisson (la chance de ganar por punto). */
  goalsCap: 12,
  /** Fracción de los partidos de liga que se juegan de local (la localía pesa esa parte del rendimiento medio). */
  homeShare: 0.5,
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Premios: premio por ascenso y beneficios                 */
/* ------------------------------------------------------------------ */
/**
 * Premio por ascenso (al cierre, renglón propio `promoPrize`, igual para la IA): fracción del ingreso anual de la
 * división NUEVA según cómo se ascendió. "Ascender es hacerse rico de golpe": N6 → N5 = £125k–£175k (más que un año
 * entero de N6; con 40 % de campeón el bot competente subía de N6 a N1 en 11–13 temporadas, y Inv10 pide 14–24). Anti-abuso: si el club ya había bajado de esa división hace `repeatSeasons` temporadas o menos, el premio
 * y el bono del sponsor valen solo `repeatShare` (el ciclo ascenso/descenso nunca rinde más que mantenerse).
 * No cuenta en el FFP (es un premio único, no un resultado operativo).
 */
export const PROMOTION_PRIZE = {
  share: { champion: 0.35, second: 0.3, playoff: 0.25 },
  repeatSeasons: 3,
  repeatShare: 0.1,
} as const;

/**
 * Beneficios del ascenso (además de la aprobación, la confianza del DT y la hinchada que ya existían):
 * - `sponsorBonus`: bono único del sponsor principal vigente, fracción de su monto anual (ledger `sponsor`).
 * - `byKind` (campeón / 2.º / play-off), todo para la temporada siguiente (`Club.euphoria`, se borra al cierre):
 *   `tickets` suma a los abonados, `merch` a las camisetas, la moral del plantel sube de golpe (`bump`) y el equilibrio
 *   semanal queda `lift` puntos más alto, y `wage` es el descuento de sueldo que aceptan los jugadores para ir a un
 *   club recién ascendido. La moral se mide fuerte (pega directo en los resultados): con 6 de piso el bot competente
 *   subía de N6 a N1 en 11 temporadas (Inv10 pide 14–24).
 */
export const PROMOTION_BENEFITS = {
  sponsorBonus: 0.5,
  byKind: {
    champion: { tickets: 0.1, merch: 0.2, bump: 8, lift: 2, wage: 0.06 },
    second: { tickets: 0.08, merch: 0.15, bump: 6, lift: 1.5, wage: 0.05 },
    playoff: { tickets: 0.05, merch: 0.1, bump: 5, lift: 1, wage: 0.04 },
  },
} as const;

/* ------------------------------------------------------------------ */
/* Bloque 5 · Exigencias tras el ascenso y sponsor según la temporada   */
/* ------------------------------------------------------------------ */
/**
 * Exigencias del recién ascendido (`exigencias.ts`; usuario, 2026-12-20: ritmo de carrera ~14 temporadas SIN achicar los premios).
 * - `expectation.rank`: la primera temporada en la división nueva la hinchada espera, como mínimo, este puesto: el
 *   puesto esperado (`Club.expectedRank`) pasa a ser `min(ranking salarial, rank)`. Aprobación (por partido y al cierre),
 *   confianza del DT y reputación se miden contra esa expectativa.
 * - `wages`: los jugadores se comparan con el titular medio de la división nueva (`wRef(tierMid)`). Quien cobra menos
 *   de `tolerance` × ese promedio tiene una brecha (0–1) = 1 − sueldo / (tolerance × promedio). Los titulares con brecha
 *   bajan su equilibrio de moral `moralePull` × brecha puntos por semana (como la euforia, al revés) y al renovar piden
 *   `raiseK` × brecha más (tope `raiseCap`). Rige desde el cierre en que se asciende hasta el cierre siguiente.
 */
export const EXIGENCIAS = {
  expectation: { rank: 8 },
  wages: { tolerance: 1, moralePull: 6, raiseK: 0.5, raiseCap: 0.4 },
} as const;

/**
 * Sponsor de camiseta según la temporada anterior (`sponsorForma.ts`, usuario 2026-12-20): las 3 ofertas de la
 * pretemporada se multiplican por `1 + sensibilidad × puntaje`, con puntaje = `positionK` por puesto sobre la mitad de la tabla
 * (`midRank`, puesto ABSOLUTO; tope ±`positionSpan`) + ascenso (+`promotion`) o descenso (−`relegation`) + copa (`cup`: ronda alcanzada). El factor
 * va entre `min` y `max`. Sin azar: sale del cierre ya jugado (`Club.lastSeason`), igual para la IA.
 */
export const SPONSOR_FORM = {
  positionK: 0.02,
  midRank: 10.5,
  positionSpan: 9.5,
  promotion: 0.06,
  relegation: 0.12,
  cup: { Campeón: 0.08, Final: 0.05, Semifinal: 0.03 } as Readonly<Record<string, number>>,
  min: 0.8,
  max: 1.4,
  sensitivity: { high1: 1, fixed3: 0.6, objective: 0.8, step2: 0.6, local: 0.4 },
} as const;

/* ------------------------------------------------------------------ */
/* Auditoría · Fase 5: retiro de DTs y números mágicos                 */
/* ------------------------------------------------------------------ */
/** Retiro de DTs por edad: desde `retireFrom` retira con (edad − retireFrom + 1) × `perYear` de chance al cierre; desde `retireAlways`, siempre. */
export const MANAGER_AGING = { retireFrom: 68, retireAlways: 75, perYear: 0.2 } as const;

/** Evolución anual de los jugadores (`developPlayer`): rango por edad `[mín, máx]` y efecto del DT y la cantera. */
export const DEVELOPMENT = {
  /** Efecto del desarrollo del DT: `coachBase + C / coachDiv`. */
  coachBase: 0.8,
  coachDiv: 250,
  /** Cada nivel de cantera suma este % al crecimiento de los juveniles. */
  academyYouthK: 0.04,
  /** Hasta la edad `upTo` (inclusive) el cambio anual es uniforme en `[min, max]`; la última fila no tiene tope. */
  curve: [
    { upTo: 20, min: 2, max: 5.5 },
    { upTo: 23, min: 1, max: 4 },
    { upTo: 27, min: -0.5, max: 2 },
    { upTo: 30, min: -1.5, max: 1 },
    { upTo: 32, min: -3, max: -0.5 },
    { upTo: 99, min: -4.5, max: -1.5 },
  ] as const,
} as const;

/** Forma → moral semanal (`weeklyPlayers`): puntos por partido neutros (sin partidos jugados) y tope del ajuste. */
export const FORM_MORALE = { neutralPts: 1.37, adjCap: 8 } as const;

/** Cierre: el tope de sueldos nunca queda por debajo de la masa salarial actual × este margen. */
export const CLOSING_RULES = { wageBudgetRoom: 1.05 } as const;

/** Renovar sin bonos: el jugador pide el punto medio de `PLAYERS.noBonusesRaise` (1,085). */
export const NO_BONUSES_FACTOR = 1 + (PLAYERS.noBonusesRaise[0] + PLAYERS.noBonusesRaise[1]) / 2;

/**
 * Pendientes de cablear en archivos del mercado (`transfers.ts`, `ai.ts`): 1,085 de `transfers.ts:727` → `NO_BONUSES_FACTOR`;
 * 0,37 de `ai.ts:8` → `AI_EXPECTED_WIN_RATE`; divisores de scouting de `transfers.ts` (`/25`, `/12`, `/150`) → `SCOUTING_DIV`.
 */
export const AI_EXPECTED_WIN_RATE = 0.37;
export const SCOUTING_DIV = { freeAgentReach: 25, proposals: 12, adaptation: 150 } as const;

/* ------------------------------------------------------------------ */
/* Siguiente paso: hinchas por partido, campaña en la ciudad, promesa  */
/* ------------------------------------------------------------------ */
/**
 * Hinchas por partido (todos los clubes): tras cada partido de liga la hinchada se mueve `step` (victoria ×(1+step),
 * derrota ×(1−step), empate sin cambio) dentro de [`floor`, `cap`] × el techo de hinchada del club. No consume `g.rng`.
 */
export const FAN_MATCH = { step: 0.004, floor: 0.85, cap: 1.1 } as const;

/**
 * Campaña en la ciudad (solo el usuario). `costShare` (N1 → N6): costo de entrada, parte del ingreso anual de la
 * división; sube hacia abajo porque cada hincha vale menos sobre el ingreso total en las divisiones chicas (calibrado
 * para que, con la hinchada al 70 % del techo, se pague en ~2 temporadas en todas). Dura `weeks` semanas; cada una acerca
 * la hinchada al techo `pull` de la distancia (nunca lo supera). Una por temporada, entre `fromWeek` y `toWeek`; no
 * disponible con la hinchada en `maxFill` o más del techo.
 */
export const CITY_CAMPAIGN = {
  /** «Sumar hinchas» (`barrios`). */
  costShare: { 1: 0.03, 2: 0.034, 3: 0.038, 4: 0.042, 5: 0.05, 6: 0.047 } as Record<Tier, number>,
  weeks: 8,
  pull: 0.02,
  fromWeek: 1,
  toWeek: 36,
  maxFill: 0.95,
  /** Cómo varía la demanda entre fechas (para cotizar «Sumar hinchas» como pasa de verdad). Promedio ≈ 1. */
  demandSwing: [0.6, 0.8, 0.95, 1.15, 1.45],
  /**
   * «Llenar la cancha»: durante `weeks` semanas viene de entrada suelta un `pull` extra de la hinchada. Se cobra solo
   * si hay lugar; el costo se calibra para que con la ocupación típica y 4–5 partidos de local se recupere en la temporada.
   */
  cancha: { costShare: { 1: 0.0085, 2: 0.0095, 3: 0.012, 4: 0.0148, 5: 0.017, 6: 0.0155 } as Record<Tier, number>, pull: 0.15 },
  /**
   * «Vender la marca»: camisetas +`merch` × fuerza hasta el cierre y la próxima tanda de ofertas de sponsor +`sponsor` ×
   * fuerza. La fuerza (0–1) la dan el momento deportivo (`mood`: puesto o ascenso reciente, racha) y la cancha llena.
   */
  marca: {
    costShare: { 1: 0.0175, 2: 0.0145, 3: 0.0128, 4: 0.0105, 5: 0.0085, 6: 0.0118 } as Record<Tier, number>,
    merch: 0.25,
    sponsor: 0.08,
    /** [puesto máximo, momento]: el primero que alcanza. Más abajo, 0. */
    mood: [[3, 1], [6, 0.8], [10, 0.5], [14, 0.25]] as ReadonlyArray<readonly [number, number]>,
    promotedMood: 0.8,
    newMood: 0.25,
    streak: 3,
    streakMood: 0.25,
    minPlayed: 5,
    moodWeight: 0.7,
    fillWeight: 0.4,
    /** Ocupación desde la que la cancha llena empieza a sumar, y cuánto más hace falta para el máximo. */
    fillFrom: 0.6,
    fillSpan: 0.35,
  },
} as const;

/**
 * Promesa pública (solo el usuario). `weeks`: pretemporada en que se puede prometer (después de vender los abonos).
 * Por nivel: `now` = aprobación al prometer, `kept` = aprobación al cierre si se cumple, `broken` = aprobación que
 * se pierde si no. `keptTrust`: confianza del DT al cumplir (cualquier nivel).
 */
export const PROMISE = {
  weeks: { from: 1, to: 4 },
  keptTrust: 3,
  levels: {
    cumplir: { now: 3, kept: 2, broken: 6 },
    superar: { now: 6, kept: 4, broken: 12 },
    maxima: { now: 10, kept: 6, broken: 20 },
  },
} as const;

/* ------------------------------------------------------------------ */
/* Contrapesos del juego tardío (usuario, 2026-12-21)                  */
/* ------------------------------------------------------------------ */
/**
 * La bola de nieve es deseada (ganar → más plata → ganar más): nada de esto la frena; sube lo que se espera del que
 * domina y hay más en qué gastar. Misma fórmula para el usuario y la IA. Sin azar (nunca toca `g.rng`).
 * - `heat`: «racha de títulos» del club (`Club.titleHeat`). Solo cuentan los títulos de liga de N2–N1 (`fromTier`):
 *   cada título suma 1 (tope `cap`), cada temporada sin título resta `decay`; descender la borra.
 * - `react`: los clubes IA de la división donde sigue el campeón (si no ascendió, hoy solo N1) suben su tope salarial
 *   `base + perHeat × (racha − 1)` (tope `max`); reaccionan los que pelean arriba (los `contenders` mejores de la temporada
 *   que termina, sin contar a los recién ascendidos: la zona baja no se encarece). Solo si tienen caja (`minReserve`–`fullReserve` × ingreso anual de su
 *   división, proporcional): sin caja no se endeudan para perseguirlo.
 * - `raise`: sueldo extra que piden los jugadores al renovar `perHeat` × racha (tope `cap`); los titulares que aún cobran lo
 *   de antes bajan su equilibrio de moral `moralePull` × brecha puntos (`lateMoraleDrag`).
 * - `fans`: la hinchada espera títulos: no ganarlo resta `missK` × racha pts de aprobación al cierre (× fracción según
 *   cuánto se aleja: llega al total a `farRank` puestos de distancia). Con racha ≥ `expectFrom` la meta del objetivo es el título.
 * - `manager`: el DT pide `perHeat` × racha más de sueldo al renovar (tope `cap`).
 * - `relegation`: al bajar, de la caja que supera `keep` × ingreso anual de la división nueva se va `rate` en sueldos,
 *   indemnizaciones y gastos del club; nunca toca la caja por debajo de ese piso ni deja al club en rojo.
 */
export const LATE_GAME = {
  heat: { fromTier: 2, cap: 5, decay: 1 },
  react: { base: 0.6, perHeat: 0.1, max: 0.9, contenders: 8, extraChanges: 8, minReserve: 0.3, fullReserve: 0.5 },
  raise: { perHeat: 0.08, cap: 0.4, moralePull: 6 },
  fans: { missK: 2, farRank: 4, expectFrom: 2 },
  manager: { perHeat: 0.12, cap: 0.6 },
  relegation: { keep: 0.5, rate: 0.6 },
  /**
   * Destino para la caja acumulada (3): cantera de élite. En N2–N1 la cantera sigue más allá de `ECONOMY.works.academy.max`
   * con un nivel por cada renglón de `cost` (fracción del ingreso anual de la división, cada vez más caro) que suma `ovr`
   * al OVR base de los juveniles (cada vez menos que los 1,5 de los niveles comunes) y el costo fijo de infraestructura
   * de siempre por nivel (`ECONOMY.infraAcademy`).
   */
  academy: { fromTier: 2, cost: [0.12, 0.2, 0.3, 0.42], ovr: [0.9, 0.6, 0.4, 0.3] },
} as const;

/* ------------------------------------------------------------------ */
/* Las 4 mejoras · agenda semanal del presidente (solo el usuario)     */
/* ------------------------------------------------------------------ */
/**
 * Agenda semanal (`agenda.ts`): `perWeek` opciones por semana de la 1 a la `lastWeek`, una o ninguna. Una acción hecha
 * no vuelve por `cooldown` semanas. Las que vienen al caso (para bien o para mal) pesan `relevantWeight`. Montos en
 * parte del ingreso anual de la división; efectos chicos a propósito.
 */
export const AGENDA = {
  perWeek: 3,
  lastWeek: 42,
  cooldown: 4,
  relevantWeight: 3,
  /** Recuerdos de la agenda que guarda el periodista (los más viejos se descartan para no tapar el resto). */
  memoryKeep: 3,
  /** Diferencia de OVR (con localía `homeEdge`) desde la que un rival es accesible o difícil. */
  homeEdge: 2,
  gapOvr: 2.5,
  entreno: { confidenceCost: 1, winless: 2, streak: 2, shakyBelow: 45, good: 3, bad: -3, shakyHit: -3 },
  capitan: { confidenceCost: 1, lowBelow: 59, highFrom: 68, good: 3, bad: -3 },
  dt: { cost: 0.0002, lowBelow: 55, highFrom: 75, good: 6, neutral: 2, bad: -3 },
  nota: { win: { approval: 1.5, morale: 3 }, draw: { approval: -0.5, morale: 0 }, loss: { approval: -2, morale: -3 } },
  bajar: { approvalCost: 0.5, winless: 3, streak: 2, morale: 4, confidence: 4, badMorale: -3 },
  sponsor: { cost: 0.0008, good: 0.0016, neutral: 0.0008, goodPosition: 6, badPosition: 15, streak: 2, winless: 3, badApproval: -1 },
  escuela: { cost: 0.0003, moraleCost: 1, winless: 3, lowApproval: 35, approval: 0.5, fans: 0.002, badApproval: -1 },
  juveniles: { confidenceCost: 1, maxAge: 21, winless: 3, youthMorale: 8, potGap: 6, badApproval: -1 },
  gastos: { confidenceCost: 2, moraleCost: 1, tightBelow: 0.1, richFrom: 0.4, saveTight: 0.0015, save: 0.0006, saveRich: 0.0003, badMorale: -2 },
  entradas: { cost: 0.0008, emptyBelow: 0.7, fullFrom: 0.95, fans: 0.002, neutralFans: 0.001, approval: 0.5, badApproval: -1.5 },
  descontento: { confidenceCost: 1, lowBelow: 48, fineFrom: 58, good: 18, neutral: 6, bad: -1 },
  informe: { cost: 0.0004, badGap: 3.5, morale: 3, neutralMorale: 1, confidence: 2, badConfidence: -4 },
} as const;
