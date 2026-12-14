/**
 * Fase 3 + Bloque 3: catálogo de dilemas contextuales del presidente.
 *
 * Tono serio y realista. Cada dilema tiene 2 o 3 opciones (ninguna gratis): un monto exacto en £
 * escalado al ingreso anual de la división y 2–3 etiquetas cualitativas. Los efectos humanos
 * (moral, confianza, aprobación) solo se muestran como etiquetas.
 *
 * Contexto: cada plantilla pertenece a un estado de ánimo (`dilemmaMood`: éxito, crisis o neutral).
 * En racha buena salen pedidos y rumores de la bonanza; en crisis, choques y presión; el resto es
 * institucional. Ritmo (SOUL.dilemmas): 6–9 por temporada, 3 semanas entre dos, silencio en las
 * semanas cargadas y ningún dilema se repite dentro de la misma temporada. Todo el azar sale de
 * sub-semillas aisladas (`soulRng`), nunca de `g.rng`.
 */
import { chance, int, pick, weighted, type RngState } from './rng';
import { CALENDAR, MERCH_SELLOUT, PITCH, SOUL, TIERS, type Tier } from './tiers.config';
import type { Club, Decision, Game, LedgerKey, Player } from './types';
import { INCOME_KEYS, credit, debit, pitchOf } from './economy';
import { bestXI } from './players';
import { addDecision, clamp, club as getClub, fmtExact, fmtExactWeekly, fmtOrdinal, positionOf, standings, userClub, winStreak, winlessRun } from './util';
import { soulRng } from './soulRng';
import { roundMoney } from './valuation';

export type DilemmaBand = 'N6–N5' | 'N4–N3' | 'N2–N1' | 'Transversal';

/** Rótulo de contexto de la tarjeta (Bloque 3). */
export type DilemmaCategory = 'VESTUARIO' | 'PRENSA' | 'DIRECCIÓN TÉCNICA' | 'INSTITUCIONAL';

/** Estado de ánimo del club en el momento: de él depende qué dilemas pueden aparecer. */
export type DilemmaMood = 'exito' | 'crisis' | 'neutral';

/** Id de una opción (2 o 3 por dilema). */
export type DilemmaOptionId = 'A' | 'B' | 'C';

/** Jugador que protagoniza el dilema. */
type Needs = 'starter' | 'key' | 'captain' | 'youth' | 'veteran' | 'substitute';

export interface DilemmaEffects {
  approval?: number;
  /** Confianza del DT. */
  confidence?: number;
  /** Moral de todo el plantel. */
  squadMorale?: number;
  /** Moral del protagonista. */
  playerMorale?: number;
  /** Desgaste físico del plantel (escala del motor: 0 a 2.5). */
  fatigue?: number;
  /** Semanas sin el protagonista. */
  playerOut?: number;
  /** Riesgo de lesión del protagonista ahora: [probabilidad, semanas]. */
  injuryRisk?: readonly [number, number];
  /** Riesgo de lesión larga después del próximo partido (infiltración): [probabilidad, semanas]. */
  injuryAfterMatch?: readonly [number, number];
  /** Riesgo de quedarse afuera (sanción): [probabilidad, semanas]. */
  outRisk?: readonly [number, number];
  /** Aumento de sueldo del protagonista (fracción). */
  wageRaise?: number;
  /** Extiende un año el contrato del protagonista. */
  extendYear?: boolean;
  /** Probabilidad de que el protagonista pida irse. */
  wantsOutChance?: number;
  /** Suba permanente del consumo por espectador. */
  consumption?: number;
  /** Riesgo de protesta: [probabilidad, golpe de aprobación]. */
  protest?: readonly [number, number];
  /** Costo extra posible: [probabilidad, fracción del ingreso anual]. */
  costRisk?: readonly [number, number];
  reputation?: number;
  /** Ultimátum: el presidente respalda al DT (penalización si lo despide pronto). */
  backManager?: boolean;
  /** Mejora del césped (fracción de estado, 0–1; tope de una resiembra). */
  pitch?: number;
  /** Bloque 4: venta extra de camisetas hasta el cierre de la temporada (fracción del merchandising). */
  merchBoost?: number;
}

export interface DilemmaOptionDef {
  id: DilemmaOptionId;
  label: string;
  /** Fracción del ingreso anual: positiva = gasto, negativa = ingreso. */
  cost: number;
  ledger: LedgerKey;
  tags: readonly string[];
  effects: DilemmaEffects;
}

export interface DilemmaDef {
  id: string;
  /** Rótulo de contexto que muestra la tarjeta. */
  category: DilemmaCategory;
  band: DilemmaBand;
  /** Divisiones en las que puede aparecer: de la mejor a la peor (1 = Premier, 6 = Regional). */
  tiers: readonly [Tier, Tier];
  title: string;
  /**
   * Estado de ánimo al que pertenece: 'exito' solo con el club arriba o en racha, 'crisis' solo abajo o sin ganar,
   * 'neutral' (institucional y de vestuario cotidiano) sirve en cualquier momento.
   */
  mood: DilemmaMood;
  /**
   * Situación en 1–2 líneas. Interpola {playerName}, {managerName}, {rival}, {winless}, {position} ("3.º"),
   * {streak} (victorias seguidas) e {injured} (lesionados).
   */
  text: string;
  needs?: Needs;
  /** Disparador de contexto. */
  when?: (ctx: DilemmaContext) => boolean;
  /** Solo aparece con su contexto (no sirve de relleno para completar el ritmo). */
  strict?: boolean;
  /** Dilema estricto: probabilidad de que dispare cada semana que su contexto está presente (por defecto, 1). */
  odds?: number;
  /** Opción equilibrada (la que eligen los bots headless y la que se aplica si vence). */
  balanced: DilemmaOptionId;
  /** 2 o 3 opciones. */
  options: readonly [DilemmaOptionDef, DilemmaOptionDef, ...DilemmaOptionDef[]];
}

export interface DilemmaContext {
  g: Game;
  club: Club;
  tier: Tier;
  week: number;
  position: number;
  winless: number;
  /** Victorias seguidas (máx. 5, la memoria de `Club.form`). */
  streak: number;
  /** Jugadores del plantel lesionados ahora. */
  injured: number;
  /** Estado del césped (0–1). */
  pitch: number;
  mood: DilemmaMood;
  player: Player | null;
}

const opt = (
  id: DilemmaOptionId,
  label: string,
  cost: number,
  ledger: LedgerKey,
  tags: readonly string[],
  effects: DilemmaEffects = {},
): DilemmaOptionDef => ({ id, label, cost, ledger, tags, effects });

const inLeague = (c: DilemmaContext): boolean => c.week >= CALENDAR.leagueStart && c.week <= CALENDAR.leagueEnd;

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */
export const DILEMMAS: readonly DilemmaDef[] = [
  /* ---------------- N6–N5 ---------------- */
  {
    id: 'drenaje',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Drenaje colapsado',
    text: 'Las lluvias rompieron el drenaje de la cancha. La liga exige repararlo antes de la próxima localía.',
    needs: 'starter',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Reparar ya', 0.03, 'works', ['Cancha en condiciones', 'Caja resentida']),
      opt('B', 'Parche provisorio', 0, 'works', ['Riesgo de lesiones', 'Hinchas molestos'], { approval: -3, injuryRisk: [0.35, 3] }),
    ],
  },
  {
    id: 'turno-laboral',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [5, 6],
    title: 'Turno laboral de un titular',
    text: '{playerName} no consigue el franco en su trabajo para el sábado. Pide que el club compense el jornal.',
    needs: 'starter',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Compensar el jornal', 0.005, 'wages', ['Juega el titular', 'Precedente en el vestuario'], { playerMorale: 6, squadMorale: -1 }),
      opt('B', 'Jugar sin él', 0, 'wages', ['Un titular menos', 'Jugador dolido'], { playerOut: 1, playerMorale: -8 }),
    ],
  },
  {
    id: 'alquiler-predio',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Aumento en el alquiler del predio',
    text: 'El dueño del predio de entrenamiento sube el alquiler a mitad de temporada.',
    balanced: 'B',
    options: [
      opt('A', 'Pagar el aumento', 0.02, 'infra', ['Rutina intacta', 'Caja ajustada']),
      opt('B', 'Mudarse a una cancha municipal', 0, 'infra', ['Entrenamiento reducido este mes', 'Plantel incómodo'], { fatigue: 0.75, squadMorale: -2 }),
    ],
  },
  {
    id: 'micro-averiado',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Micro averiado antes del viaje',
    text: 'El micro contratado para jugar de visitante se rompió. El partido es mañana, a 200 km.',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Alquilar un micro privado', 0.006, 'infra', ['Viaje en condiciones', 'Gasto no previsto']),
      opt('B', 'Viajar en autos particulares', 0, 'infra', ['Plantel cansado', 'Malestar en el vestuario'], { fatigue: 1, squadMorale: -4 }),
    ],
  },
  {
    id: 'amistoso-premier',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [5, 6],
    title: 'Amistoso con un club de Premier',
    text: 'Un club de la Premier League quiere jugar un amistoso en nuestra cancha a mitad de semana. La recaudación sería histórica, pero el plantel llega cargado.',
    needs: 'starter',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Aceptar el amistoso', -0.04, 'gate', ['Recaudación histórica', 'Plantel cargado', 'Riesgo de lesión'], { fatigue: 1, injuryRisk: [0.25, 3] }),
      opt('B', 'Rechazarlo', 0, 'gate', ['Plantel descansado', 'Ingreso que se pierde', 'Hinchas decepcionados'], { approval: -2 }),
    ],
  },
  {
    id: 'campana-fabrica',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Una fábrica pide jugadores para publicidad',
    text: 'Una fábrica de la zona ofrece patrocinar la ropa de entrenamiento si el plantel graba su campaña los lunes, el día de recuperación.',
    balanced: 'A',
    options: [
      opt('A', 'Aceptar la campaña', -0.025, 'sponsor', ['Ingreso comercial', 'Recuperación recortada', 'DT molesto'], { fatigue: 0.5, confidence: -5 }),
      opt('B', 'Rechazarla', 0, 'sponsor', ['Semana de trabajo intacta', 'Ingreso que se pierde']),
    ],
  },
  {
    id: 'medico-voluntario',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Se retira el médico voluntario',
    text: 'El médico que atendía al plantel sin cobrar se jubila y no aparece un reemplazo voluntario.',
    needs: 'starter',
    balanced: 'A',
    options: [
      opt('A', 'Contratar un kinesiólogo', 0.008, 'infra', ['Atención profesional', 'Costo fijo nuevo']),
      opt('B', 'Arreglarse con un botiquín', 0, 'infra', ['Riesgo de lesión', 'Recuperaciones lentas'], { injuryRisk: [0.4, 3], fatigue: 0.5 }),
    ],
  },
  {
    id: 'escuelita',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'El barrio pide la cancha',
    text: 'La escuelita del barrio pide usar la cancha tres tardes por semana para sus categorías infantiles.',
    balanced: 'A',
    options: [
      opt('A', 'Prestar la cancha', 0.003, 'infra', ['Barrio agradecido', 'Césped más gastado'], { approval: 4, fatigue: 0.5 }),
      opt('B', 'Negarse', 0, 'infra', ['Relación con el barrio dañada', 'Cancha protegida'], { approval: -4 }),
    ],
  },
  {
    id: 'sponsor-mora',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Sponsor local en mora',
    text: 'El comercio que auspicia la camiseta adeuda tres cuotas y pide más tiempo para pagar.',
    balanced: 'A',
    options: [
      opt('A', 'Reclamar por vía legal', 0.003, 'infra', ['Costos legales', 'Vínculo local roto'], { approval: -2 }),
      opt('B', 'Condonar la deuda', 0.012, 'sponsor', ['Ingreso perdido', 'Gesto con el barrio'], { approval: 2 }),
    ],
  },
  {
    id: 'incidentes-tribuna',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N6–N5',
    tiers: [4, 6],
    title: 'Incidentes en la tribuna local',
    text: 'La liga investiga una agresión a un asistente del árbitro desde la tribuna local.',
    balanced: 'B',
    options: [
      opt('A', 'Invertir en seguridad', 0.015, 'works', ['Tribuna controlada', 'Gasto alto'], { reputation: 0.01 }),
      opt('B', 'Aceptar la sanción', 0.006, 'fines', ['Multa de la liga', 'Reputación dañada'], { approval: -2, reputation: -0.02 }),
    ],
  },

  /* ---------------- N4–N3 ---------------- */
  {
    id: 'palcos-corporativos',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [3, 5],
    title: 'Popular o palcos corporativos',
    text: 'Una empresa ofrece construir palcos sobre la tribuna popular, la más fiel del estadio.',
    balanced: 'B',
    options: [
      opt('A', 'Construir los palcos', -0.07, 'hospitality', ['Consumo por partido en alza', 'Riesgo alto de protesta'], {
        consumption: 0.06,
        protest: [0.6, -10],
      }),
      opt('B', 'Mantener la popular', 0, 'hospitality', ['Hinchada fiel', 'Ingreso que se pierde'], { approval: 2 }),
    ],
  },
  {
    id: 'filtracion-representante',
    category: 'PRENSA',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 5],
    title: 'Filtración del representante',
    text: 'El representante de {playerName} filtró a la prensa que hay clubes interesados en él.',
    needs: 'key',
    balanced: 'B',
    options: [
      opt('A', 'Mejorarle el sueldo', 0, 'wages', ['Jugador conforme', 'Masa salarial en alza'], { wageRaise: 0.15, playerMorale: 8 }),
      opt('B', 'No ceder', 0, 'wages', ['Moral del jugador en baja', 'Mensaje de firmeza'], { playerMorale: -10 }),
    ],
  },
  {
    id: 'capitan-cuerpo-tecnico',
    category: 'VESTUARIO',
    mood: 'crisis',
    band: 'N4–N3',
    tiers: [1, 6],
    title: 'Choque entre capitán y cuerpo técnico',
    text: 'En plena mala racha, {playerName} discutió con {managerName} en el entrenamiento, delante de todo el plantel. El vestuario espera tu postura.',
    needs: 'captain',
    when: inLeague,
    balanced: 'C',
    options: [
      opt('A', 'Respaldar al DT: multa y una fecha afuera', 0, 'wages', ['Autoridad del DT', 'Capitán sancionado'], { playerOut: 1, playerMorale: -8, confidence: 6 }),
      opt('B', 'Respaldar al capitán', 0, 'wages', ['Autoridad del DT dañada', 'Vestuario dividido'], { confidence: -12, squadMorale: -2, playerMorale: 4 }),
      opt('C', 'Reunión de los tres para bajar el tono', 0.003, 'infra', ['Conflicto contenido', 'Ninguno queda conforme'], { confidence: -3, playerMorale: -3 }),
    ],
  },
  {
    id: 'ayudante-tentado',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 6],
    title: 'Tientan al ayudante de campo',
    text: 'Un club de una división superior quiere llevarse a la mano derecha de {managerName}.',
    balanced: 'A',
    options: [
      opt('A', 'Retenerlo con un aumento', 0.004, 'infra', ['Cuerpo técnico estable', 'Costo de staff']),
      opt('B', 'Dejarlo ir', 0, 'infra', ['DT molesto', 'Entrenamientos resentidos'], { confidence: -8, squadMorale: -2 }),
    ],
  },
  {
    id: 'juvenil-tentado',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 6],
    title: 'Un grande tienta al juvenil',
    text: '{playerName}, surgido de la cantera, recibió un llamado de un club grande. La familia duda.',
    needs: 'youth',
    balanced: 'A',
    options: [
      opt('A', 'Primer contrato profesional', 0.003, 'signing', ['El juvenil se queda', 'Masa salarial en alza'], { wageRaise: 0.3, playerMorale: 10, extendYear: true }),
      opt('B', 'Que decida él', 0, 'signing', ['Puede pedir irse', 'Cantera inquieta'], { playerMorale: -10, wantsOutChance: 0.5 }),
    ],
  },
  {
    id: 'convenio-academia',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [2, 5],
    title: 'Convenio con una academia del exterior',
    text: 'Una academia del exterior ofrece pagar para que tres de sus juveniles entrenen con el primer equipo durante la temporada.',
    balanced: 'B',
    options: [
      opt('A', 'Firmar por toda la temporada', -0.025, 'sponsor', ['Ingreso por convenio', 'Entrenamientos recargados', 'DT molesto'], { confidence: -8, squadMorale: -2 }),
      opt('B', 'Solo un mes de prueba', -0.006, 'sponsor', ['Ingreso menor', 'Molestia acotada'], { confidence: -2 }),
    ],
  },
  {
    id: 'demanda-exjugador',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 5],
    title: 'Demanda de un exjugador',
    text: 'Un exjugador reclama premios impagos de su última temporada en el club.',
    balanced: 'A',
    options: [
      opt('A', 'Arreglar fuera de juicio', 0.008, 'severance', ['Tema cerrado', 'Gasto seguro']),
      opt('B', 'Ir a juicio', 0, 'severance', ['Puede salir más caro', 'Imagen en juego'], { costRisk: [0.5, 0.016], reputation: -0.005 }),
    ],
  },
  {
    id: 'concentracion',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 6],
    title: 'Concentración antes del partido clave',
    text: '{managerName} pide concentrar al plantel en un hotel antes del partido más importante del mes.',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Pagar el hotel', 0.004, 'infra', ['Plantel enfocado', 'Gasto extra'], { squadMorale: 5, confidence: 3 }),
      opt('B', 'Cada uno en su casa', 0, 'infra', ['DT molesto', 'Preparación normal'], { confidence: -5 }),
    ],
  },
  {
    id: 'gira-pretemporada',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [2, 4],
    title: 'Gira de pretemporada en el exterior',
    text: 'Un organizador ofrece una gira de amistosos en el exterior durante la pretemporada.',
    when: (c) => c.week <= CALENDAR.preseason[1],
    strict: true,
    odds: 0.2,
    balanced: 'A',
    options: [
      opt('A', 'Aceptar la gira', -0.015, 'prizes', ['Ingreso extra', 'Plantel cansado al arrancar'], { fatigue: 1 }),
      opt('B', 'Pretemporada en casa', 0, 'prizes', ['Preparación tranquila', 'Ingreso que se pierde'], { squadMorale: 2 }),
    ],
  },
  {
    id: 'streaming-horarios',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N4–N3',
    tiers: [1, 5],
    title: 'Una plataforma pide adelantar los horarios',
    text: 'Una plataforma de streaming ofrece pagar por transmitir nuestros partidos de local si se juegan los domingos a las 11.',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Aceptar el horario', -0.03, 'tv', ['Ingreso por derechos', 'Hinchas molestos', 'Plantel incómodo'], { approval: -3, squadMorale: -1 }),
      opt('B', 'Mantener el horario', 0, 'tv', ['Horario tradicional', 'Ingreso que se pierde']),
    ],
  },

  /* ---------------- N2–N1 ---------------- */
  {
    id: 'figura-semifinal',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 4],
    title: 'Figura tocada antes de la semifinal',
    text: '{playerName} arrastra una molestia muscular. El médico avisa que infiltrarlo para la semifinal es un riesgo.',
    needs: 'key',
    when: (c) => semifinalAhead(c),
    strict: true,
    balanced: 'B',
    options: [
      opt('A', 'Infiltrarlo', 0.002, 'infra', ['Juega la figura', 'Riesgo alto de lesión larga'], { injuryAfterMatch: [0.45, 8] }),
      opt('B', 'Que descanse', 0, 'infra', ['Llega sano al resto', 'Se pierde la semifinal'], { playerOut: 1, playerMorale: -4 }),
    ],
  },
  {
    id: 'sponsor-apuestas',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 3],
    title: 'Sponsor de apuestas cuestionado',
    text: 'Una casa de apuestas ofrece un patrocinio en la manga. Socios y prensa lo critican.',
    balanced: 'B',
    options: [
      opt('A', 'Firmar el acuerdo', -0.035, 'sponsor', ['Ingreso alto', 'Aprobación muy golpeada'], { approval: -12 }),
      opt('B', 'Rechazarlo', 0, 'sponsor', ['Imagen cuidada', 'Ingreso que se pierde'], { approval: 2 }),
    ],
  },
  {
    id: 'tv-horario',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 2],
    title: 'Presión de la TV por el horario',
    text: 'La televisora quiere pasar nuestro próximo partido al lunes, dos días después de jugar por copa.',
    when: inLeague,
    balanced: 'B',
    options: [
      opt('A', 'Aceptar el cambio', -0.007, 'tv', ['Fatiga alta', 'DT muy molesto'], { fatigue: 2, confidence: -15 }),
      opt('B', 'Mantener el horario', 0, 'tv', ['Plantel descansado', 'Relación con la TV tensa'], { reputation: -0.01 }),
    ],
  },
  {
    id: 'figura-critica',
    category: 'PRENSA',
    mood: 'crisis',
    band: 'N2–N1',
    tiers: [1, 4],
    title: 'La figura critica a la directiva',
    text: 'Con el equipo {position} en la tabla, {playerName} cuestionó en una entrevista la gestión del club y el armado del plantel.',
    needs: 'key',
    balanced: 'C',
    options: [
      opt('A', 'Multarlo y apartarlo', 0, 'wages', ['Autoridad presidencial', 'Figura enojada', 'Una fecha sin él'], {
        playerOut: 1,
        playerMorale: -15,
        approval: 2,
      }),
      opt('B', 'Dejarlo pasar', 0, 'wages', ['Vestuario tranquilo', 'Autoridad dañada'], { approval: -3, confidence: -4 }),
      opt('C', 'Charla a solas y disculpa interna', 0, 'wages', ['Conflicto contenido', 'Figura incómoda'], { playerMorale: -5, confidence: -2 }),
    ],
  },
  {
    id: 'gira-asiatica',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 2],
    title: 'Gira asiática a mitad de temporada',
    text: 'Un promotor ofrece dos amistosos en Asia durante la pausa por fechas de selecciones.',
    needs: 'starter',
    when: inLeague,
    balanced: 'B',
    options: [
      opt('A', 'Viajar', -0.02, 'prizes', ['Ingreso alto', 'Fatiga alta', 'Riesgo de lesión'], { fatigue: 2, injuryRisk: [0.3, 3] }),
      opt('B', 'Quedarse', 0, 'prizes', ['Plantel descansado', 'Ingreso que se pierde'], { confidence: 2 }),
    ],
  },
  {
    id: 'reventa',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 4],
    title: 'Reventa de entradas descontrolada',
    text: 'Las entradas para los partidos grandes aparecen en redes a tres veces su precio.',
    balanced: 'A',
    options: [
      opt('A', 'Entradas nominadas', 0.012, 'works', ['Hinchas protegidos', 'Inversión en sistemas'], { approval: 3 }),
      opt('B', 'Tolerarlo', 0, 'works', ['Hinchas indignados', 'Imagen dañada'], { approval: -4 }),
    ],
  },
  {
    id: 'positivo-medicamento',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 5],
    title: 'Positivo por un medicamento recetado',
    text: 'El control antidopaje dio positivo para {playerName} por un medicamento que le habían recetado.',
    needs: 'starter',
    balanced: 'A',
    options: [
      opt('A', 'Defenderlo con abogados', 0.006, 'infra', ['Costos legales', 'Puede zafar'], { outRisk: [0.5, 4] }),
      opt('B', 'Aceptar la suspensión', 0, 'infra', ['Cuatro semanas sin él', 'Tema cerrado'], { playerOut: 4, playerMorale: -6 }),
    ],
  },
  {
    id: 'insultos-tribuna',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 6],
    title: 'Insultos discriminatorios desde la tribuna',
    text: 'Un grupo de la tribuna local insultó a un jugador rival por su origen. La liga abrió una investigación.',
    balanced: 'A',
    options: [
      opt('A', 'Identificarlos y prohibirles el ingreso', 0.01, 'works', ['Reputación protegida', 'Malestar en la barra'], { approval: -2, reputation: 0.02 }),
      opt('B', 'Un comunicado y nada más', 0.008, 'fines', ['Multa de la liga', 'Reputación dañada'], { reputation: -0.03 }),
    ],
  },
  {
    id: 'nombre-centro-entrenamiento',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 3],
    title: 'El nombre del centro de entrenamiento',
    text: 'Una aseguradora ofrece pagar por ponerle su marca al centro de entrenamiento. La hinchada pide que lleve el nombre de un ídolo histórico.',
    balanced: 'A',
    options: [
      opt('A', 'Vender el nombre', -0.02, 'sponsor', ['Ingreso comercial', 'Hinchada molesta'], { approval: -4 }),
      opt('B', 'Homenajear a un ídolo', 0.001, 'works', ['Hinchada orgullosa', 'Ingreso que se pierde'], { approval: 3 }),
    ],
  },
  {
    id: 'veterano-extension',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'N2–N1',
    tiers: [1, 6],
    title: 'El capitán veterano pide un año más',
    text: '{playerName} pide extender su contrato un año más, antes de que se abra la renovación.',
    needs: 'veteran',
    balanced: 'B',
    options: [
      opt('A', 'Extenderle un año', 0, 'wages', ['Vestuario agradecido', 'Sueldo comprometido'], { extendYear: true, squadMorale: 3 }),
      opt('B', 'Esperar al final de la temporada', 0, 'wages', ['Capitán dolido', 'Decisión postergada'], { playerMorale: -10 }),
    ],
  },

  /* ---------------- Transversales ---------------- */
  {
    id: 'ultimatum-conferencia',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Ultimátum en conferencia',
    text: 'Tras {winless} partidos sin ganar, la prensa pregunta si {managerName} sigue en el cargo.',
    when: (c) => inLeague(c) && c.winless >= SOUL.dilemmas.winlessRun,
    strict: true,
    balanced: 'A',
    options: [
      opt('A', 'Respaldar al DT', 0, 'fines', ['Confianza del DT en alza', 'Compromiso público', 'Hinchada escéptica'], { confidence: 15, approval: -3, backManager: true }),
      opt('B', 'Todos bajo evaluación', 0, 'fines', ['Plantel con urgencia', 'Confianza del DT en picada'], { squadMorale: 5, confidence: -20 }),
      opt('C', 'Plazo de tres fechas, sin respaldo total', 0, 'fines', ['DT en la cuerda floja', 'Plantel atento'], { squadMorale: 2, confidence: -6 }),
    ],
  },
  {
    id: 'bandera-dt',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'La hinchada pide la salida del DT',
    text: 'Una bandera en la tribuna local pide la renuncia de {managerName}.',
    when: (c) => inLeague(c) && c.club.approval < 45 && c.winless >= 2,
    strict: true,
    balanced: 'B',
    options: [
      opt('A', 'Respaldarlo en público', 0, 'fines', ['DT fortalecido', 'Hinchada molesta'], { confidence: 10, approval: -4 }),
      opt('B', 'Silencio de la directiva', 0, 'fines', ['DT debilitado', 'Hinchada expectante'], { confidence: -8 }),
      opt('C', 'Recibir a los hinchas y escucharlos', 0, 'fines', ['Hinchada contenida', 'DT desautorizado'], { approval: 3, confidence: -6 }),
    ],
  },
  {
    id: 'premios-atrasados',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'El vestuario reclama premios atrasados',
    text: 'Los referentes del plantel reclaman premios por objetivos que se prometieron la temporada pasada.',
    balanced: 'C',
    options: [
      opt('A', 'Pagar los premios', 0.006, 'bonuses', ['Vestuario unido', 'Gasto extra'], { squadMorale: 5 }),
      opt('B', 'Negarse', 0, 'bonuses', ['Moral del plantel en baja', 'Caja intacta'], { squadMorale: -7 }),
      opt('C', 'Pagar la mitad y pactar el resto', 0.003, 'bonuses', ['Acuerdo parcial', 'DT incómodo'], { squadMorale: 1, confidence: -2 }),
    ],
  },
  {
    id: 'aniversario',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Aniversario de la fundación',
    text: 'Se cumple un nuevo aniversario del club. La comisión propone un acto con exjugadores en el estadio.',
    balanced: 'B',
    options: [
      opt('A', 'Gran celebración', 0.008, 'infra', ['Hinchada emocionada', 'Gasto alto'], { approval: 6 }),
      opt('B', 'Acto sencillo', 0.001, 'infra', ['Hinchada fría', 'Gasto mínimo'], { approval: 1 }),
    ],
  },
  {
    id: 'robo-sede',
    category: 'INSTITUCIONAL',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Robo en la sede del club',
    text: 'Entraron a la sede durante la noche y se llevaron equipos y la recaudación de la cantina.',
    balanced: 'B',
    options: [
      opt('A', 'Instalar seguridad', 0.007, 'infra', ['Sede protegida', 'Gasto extra']),
      opt('B', 'Solo la denuncia', 0.003, 'gate', ['Pérdida asumida', 'Puede repetirse'], { costRisk: [0.4, 0.004] }),
    ],
  },
  {
    id: 'documental',
    category: 'PRENSA',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Documental sobre el vestuario',
    text: 'Con el equipo {position} en la tabla, una productora quiere filmar la intimidad del plantel durante toda la temporada.',
    balanced: 'B',
    options: [
      opt('A', 'Aceptar la filmación', -0.008, 'sponsor', ['DT incómodo', 'Vestuario expuesto'], { confidence: -6, squadMorale: -3, reputation: 0.01 }),
      opt('B', 'Rechazarla', 0, 'sponsor', ['Vestuario protegido', 'Ingreso que se pierde'], { approval: -1 }),
      opt('C', 'Tres episodios, sin entrar al vestuario', -0.004, 'sponsor', ['Ingreso menor', 'DT con reservas'], { confidence: -2, reputation: 0.005 }),
    ],
  },

  /* ---------------- Bloque 3: éxito (racha buena o pelea arriba) ---------------- */
  {
    id: 'referente-pide-aumento',
    category: 'VESTUARIO',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'El referente pide un aumento anticipado',
    text: 'Con el equipo {position} en la tabla, {playerName} pide mejorar su contrato ya, sin esperar a la renovación. Dice que el club está cosechando lo que él siembra.',
    needs: 'key',
    when: inLeague,
    balanced: 'C',
    options: [
      opt('A', 'Subirle el sueldo ahora', 0, 'wages', ['Referente conforme', 'Masa salarial en alza', 'Precedente en el vestuario'], { wageRaise: 0.12, playerMorale: 8, squadMorale: -1 }),
      opt('B', 'Pedirle que espere a la renovación', 0, 'wages', ['Caja intacta', 'Referente dolido', 'Puede pedir irse'], { playerMorale: -7, wantsOutChance: 0.12 }),
      opt('C', 'Premio extra por los objetivos', 0.004, 'bonuses', ['Gesto sin tocar el sueldo', 'Gasto único', 'El DT no fue consultado'], { playerMorale: 3, confidence: -2 }),
    ],
  },
  {
    id: 'suplente-reclama-minutos',
    category: 'VESTUARIO',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Un suplente reclama minutos',
    text: 'El equipo suma {streak} victorias seguidas, pero {playerName} no quiere seguir en el banco y pide minutos o una salida.',
    needs: 'substitute',
    balanced: 'B',
    options: [
      opt('A', 'Pedirle al DT que lo ponga', 0, 'wages', ['Suplente contento', 'DT molesto por la intromisión'], { playerMorale: 8, confidence: -7 }),
      opt('B', 'Pedirle paciencia', 0, 'wages', ['Equipo que gana no se toca', 'Suplente inconforme'], { playerMorale: -6, wantsOutChance: 0.15 }),
      opt('C', 'Prometerle un premio por partido jugado', 0.003, 'bonuses', ['Suplente más tranquilo', 'Gasto fijo'], { playerMorale: 3, confidence: -2 }),
    ],
  },
  {
    id: 'rumor-dt-grande',
    category: 'PRENSA',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Rumores: un grande quiere al DT',
    text: 'Con el club {position}, la prensa vincula a {managerName} con un equipo más grande. Él no desmiente nada.',
    balanced: 'B',
    options: [
      opt('A', 'Blindarlo con un aumento', 0.008, 'infra', ['DT leal', 'Costo de staff'], { confidence: 12 }),
      opt('B', 'Dejar pasar el rumor', 0, 'infra', ['Caja intacta', 'DT con dudas'], { confidence: -3 }),
      opt('C', 'Recordarle el contrato en público', 0, 'fines', ['Hinchada tranquila', 'DT incómodo'], { approval: 3, confidence: -9 }),
    ],
  },
  {
    id: 'declarar-objetivo',
    category: 'PRENSA',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Piden declarar el objetivo',
    text: 'El equipo es {position} y la prensa te reclama que digas en público si van por el ascenso o el título. La gente ya sueña.',
    when: inLeague,
    balanced: 'B',
    options: [
      opt('A', 'Declarar que van por todo', 0, 'fines', ['Hinchada ilusionada', 'Plantel presionado'], { approval: 5, squadMorale: -2, confidence: -3 }),
      opt('B', 'Pedir prudencia', 0, 'fines', ['Cabeza fría', 'Hinchada tibia'], { approval: -1, confidence: 3 }),
      opt('C', 'Fijar un premio por el objetivo', 0.01, 'bonuses', ['Plantel motivado', 'Gasto alto'], { squadMorale: 5, approval: 2 }),
    ],
  },
  {
    id: 'oferta-comercial-polemica',
    category: 'INSTITUCIONAL',
    mood: 'exito',
    band: 'N4–N3',
    tiers: [1, 5],
    title: 'Oferta comercial polémica',
    text: 'En el mejor momento, una marca polémica ofrece auspiciar la camiseta. La hinchada se divide.',
    balanced: 'C',
    options: [
      opt('A', 'Firmar toda la temporada', -0.03, 'sponsor', ['Ingreso alto', 'Hinchada molesta'], { approval: -6 }),
      opt('B', 'Rechazarla', 0, 'sponsor', ['Imagen cuidada', 'Ingreso que se pierde'], { approval: 2 }),
      opt('C', 'Solo un mes de prueba', -0.01, 'sponsor', ['Ingreso menor', 'Riesgo acotado'], { approval: -2 }),
    ],
  },

  /* ---------------- Bloque 4: éxito en la tribuna ---------------- */
  {
    id: 'camisetas-agotadas',
    category: 'INSTITUCIONAL',
    mood: 'exito',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Camisetas agotadas',
    text: 'Con el equipo {position} en la tabla, la camiseta de {playerName} se agotó en la tienda y en los puestos de la cancha. El proveedor ofrece una tanda extra y el área comercial propone una edición limitada más cara.',
    needs: 'key',
    when: (c) => inLeague(c) && (c.position <= MERCH_SELLOUT.topZone || c.streak >= MERCH_SELLOUT.streak),
    balanced: 'C',
    options: [
      opt('A', 'Encargar una tanda extra', 0.004, 'merch', ['Camisetas en toda la tribuna', 'Más venta hasta el cierre si la racha sigue', 'Plata por adelantado'], {
        merchBoost: MERCH_SELLOUT.boost,
        approval: 1,
      }),
      opt('B', 'Edición limitada más cara', -0.005, 'merch', ['Ingreso extra hoy', 'Hinchada molesta por el precio'], { approval: -4 }),
      opt('C', 'Esperar la reposición normal', 0.001, 'merch', ['Sin riesgo de stock', 'Venta que se pierde', 'Hinchas sin camiseta'], { approval: -1 }),
    ],
  },

  /* ---------------- Bloque 3: crisis (zona baja o sin ganar) ---------------- */
  {
    id: 'declaraciones-dt',
    category: 'PRENSA',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'El DT culpa al plantel en conferencia',
    text: 'Tras la última derrota, {managerName} dijo que "algunos no están a la altura" sin dar nombres. El club es {position} y el vestuario está caliente.',
    when: inLeague,
    balanced: 'C',
    options: [
      opt('A', 'Pedirle que se retracte', 0, 'fines', ['Plantel aliviado', 'DT desautorizado'], { squadMorale: 4, confidence: -9 }),
      opt('B', 'Respaldarlo sin matices', 0, 'fines', ['DT fortalecido', 'Vestuario resentido'], { confidence: 8, squadMorale: -5 }),
      opt('C', 'Dejar que se enfríe', 0, 'fines', ['Sin escándalo extra', 'Tensión que sigue'], { confidence: -2 }),
    ],
  },
  {
    id: 'critica-tactica',
    category: 'PRENSA',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Un jugador critica la táctica',
    text: '{playerName} dijo en una nota que "así no se puede jugar" y que {managerName} no encuentra el equipo. Con {winless} sin ganar, la frase corre por todos lados.',
    needs: 'key',
    when: (c) => c.winless >= 2,
    balanced: 'B',
    options: [
      opt('A', 'Multarlo y dejarlo afuera una fecha', 0, 'wages', ['Autoridad del DT', 'Jugador dolido'], { playerOut: 1, playerMorale: -12, confidence: 6 }),
      opt('B', 'Que lo aclare con el DT', 0, 'wages', ['Conflicto contenido', 'DT todavía molesto'], { playerMorale: -3, confidence: -3 }),
      opt('C', 'Darle parte de la razón', 0, 'wages', ['Jugador respaldado', 'DT desautorizado'], { playerMorale: 6, confidence: -10, approval: 1 }),
    ],
  },
  {
    id: 'filtracion-vestuario',
    category: 'VESTUARIO',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Filtración del vestuario',
    text: 'Tras la derrota se filtraron a la prensa los gritos de una discusión interna. Nadie sabe quién fue.',
    balanced: 'B',
    options: [
      opt('A', 'Abrir una investigación interna', 0.003, 'infra', ['Busca al responsable', 'Clima de sospecha'], { squadMorale: -3, confidence: 3 }),
      opt('B', 'Reunión de plantel a puertas cerradas', 0, 'infra', ['Vestuario más unido', 'DT incómodo'], { squadMorale: 3, confidence: -3 }),
      opt('C', 'Negar el conflicto en público', 0, 'fines', ['Imagen protegida', 'Vestuario sin respuesta'], { approval: -2, squadMorale: -2 }),
    ],
  },
  {
    id: 'hinchas-piden-reaccion',
    category: 'INSTITUCIONAL',
    mood: 'crisis',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'La hinchada exige una reacción',
    text: 'Los hinchas esperan al plantel a la salida del entrenamiento. El equipo es {position} y el clásico con {rival} se acerca.',
    when: inLeague,
    balanced: 'C',
    options: [
      opt('A', 'Recibir a los referentes de la barra', 0, 'fines', ['Hinchada escuchada', 'DT desautorizado'], { approval: 5, confidence: -6 }),
      opt('B', 'Entrenar a puertas cerradas y reforzar seguridad', 0.004, 'works', ['Plantel resguardado', 'Hinchada más enojada'], { approval: -3, squadMorale: 3 }),
      opt('C', 'Salir a dar la cara en público', 0, 'fines', ['Compromiso público', 'DT incómodo por la exposición'], { approval: 1, confidence: -3 }),
    ],
  },

  /* ---------------- Bloque 3: neutrales (institucional y cotidiano) ---------------- */
  {
    id: 'cantera-vs-refuerzos',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Cantera o refuerzos',
    text: '{managerName} quiere más refuerzos para el plantel, mientras {playerName}, surgido de la cantera, reclama un lugar en el equipo.',
    needs: 'youth',
    balanced: 'C',
    options: [
      opt('A', 'Apostar por la cantera', 0, 'wages', ['Juvenil motivado', 'DT molesto'], { playerMorale: 8, confidence: -6, approval: 2 }),
      opt('B', 'Respaldar al DT y sus refuerzos', 0, 'wages', ['DT conforme', 'Cantera inquieta'], { confidence: 6, playerMorale: -8, wantsOutChance: 0.2 }),
      opt('C', 'Minutos de copa y un refuerzo puntual', 0.005, 'infra', ['Equilibrio entre ambos', 'Gasto moderado'], { playerMorale: 2, confidence: -1 }),
    ],
  },
  {
    id: 'disciplina-fuera-cancha',
    category: 'VESTUARIO',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Indisciplina fuera de la cancha',
    text: '{playerName} salió de madrugada dos días antes del partido y las fotos ya circulan.',
    needs: 'starter',
    when: inLeague,
    balanced: 'B',
    options: [
      opt('A', 'Multa y una fecha afuera', 0, 'fines', ['Mensaje de disciplina', 'Jugador dolido'], { playerOut: 1, playerMorale: -9, squadMorale: 2, confidence: 4 }),
      opt('B', 'Charla privada y multa interna', 0, 'fines', ['Tema encaminado', 'Vestuario atento'], { playerMorale: -2, confidence: -3 }),
      opt('C', 'Dejar que lo resuelva el DT', 0, 'fines', ['DT con autoridad', 'Presidente ausente'], { confidence: 3, approval: -2 }),
    ],
  },
  {
    id: 'dt-queja-cesped',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'El DT se queja del césped',
    text: '{managerName} dice que el campo está en pésimo estado y que así no se puede jugar ni entrenar sin lesiones.',
    when: (c) => c.pitch < SOUL.dilemmas.pitchComplaint,
    strict: true,
    balanced: 'B',
    options: [
      opt('A', 'Resembrar la cancha ya', 0.012, 'works', ['Cancha en condiciones', 'Caja resentida'], { pitch: PITCH.reseed.gain, confidence: 4 }),
      opt('B', 'Reparación parcial', 0.005, 'works', ['Mejora a medias', 'Gasto moderado'], { pitch: 0.15 }),
      opt('C', 'Seguir con el campo como está', 0, 'works', ['Caja intacta', 'DT molesto', 'Más desgaste'], { confidence: -8, fatigue: 0.5 }),
    ],
  },
  {
    id: 'dt-queja-lesiones',
    category: 'DIRECCIÓN TÉCNICA',
    mood: 'neutral',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Racha de lesiones',
    text: 'Ya son {injured} los lesionados y {managerName} señala la carga de trabajo y el cuerpo médico.',
    when: (c) => c.injured >= SOUL.dilemmas.injuryStreak,
    strict: true,
    balanced: 'B',
    options: [
      opt('A', 'Reforzar el cuerpo médico', 0.008, 'infra', ['Recuperaciones más rápidas', 'Costo fijo nuevo'], { confidence: 6, fatigue: -0.5 }),
      opt('B', 'Bajar la carga y rotar más', 0, 'infra', ['Plantel más descansado', 'DT con menos variantes'], { fatigue: -0.5, confidence: -3 }),
      opt('C', 'Pedirle al DT que se arregle', 0, 'infra', ['Caja intacta', 'DT molesto', 'Más desgaste'], { confidence: -8, fatigue: 0.5 }),
    ],
  },
];

export const DILEMMA_BY_ID: Readonly<Record<string, DilemmaDef>> = Object.fromEntries(DILEMMAS.map((d) => [d.id, d]));

/* ------------------------------------------------------------------ */
/* Contexto                                                            */
/* ------------------------------------------------------------------ */
const CUP_SEMI_ROUND = 5;

function semifinalAhead(c: DilemmaContext): boolean {
  const g = c.g;
  const cupSemi = g.cup.round === CUP_SEMI_ROUND && g.cup.alive.includes(c.club.id) && c.week < (CALENDAR.cupWeeks[CUP_SEMI_ROUND] ?? 99);
  const playoffSemi = c.tier > 1 && c.week >= CALENDAR.leagueEnd - 3 && c.position >= 3 && c.position <= 6;
  return cupSemi || playoffSemi;
}

export function inTiers(d: DilemmaDef, tier: Tier): boolean {
  return tier >= d.tiers[0] && tier <= d.tiers[1];
}

/** Protagonista del dilema, determinístico con la sub-semilla. */
function protagonist(rng: RngState, c: Club, needs: Needs | undefined): Player | null {
  if (!needs) return null;
  const xi = bestXI(c)
    .map((x) => x.player)
    .filter((p): p is Player => p !== null && !p.loanFrom && p.injury <= 0);
  const own = c.squad.filter((p) => !p.loanFrom && p.injury <= 0);
  switch (needs) {
    case 'starter':
      return xi.length ? pick(rng, xi) : null;
    case 'key': {
      const top = [...xi].sort((a, b) => b.ovr - a.ovr).slice(0, 3);
      return top.length ? pick(rng, top) : null;
    }
    case 'captain':
      return [...xi].sort((a, b) => b.seasonsAtClub - a.seasonsAtClub || b.age - a.age)[0] ?? null;
    case 'youth': {
      const ys = own.filter((p) => p.youth && p.age <= 21).sort((a, b) => b.pot - a.pot);
      return ys[0] ?? null;
    }
    case 'veteran': {
      const vs = xi.filter((p) => p.age >= 32).sort((a, b) => b.seasonsAtClub - a.seasonsAtClub);
      return vs[0] ?? null;
    }
    case 'substitute': {
      // El mejor del banco (fuera del XI), sano y propio: el que más justifica reclamar minutos.
      const inXi = new Set(xi.map((p) => p.id));
      const bench = own.filter((p) => !inXi.has(p.id)).sort((a, b) => b.ovr - a.ovr).slice(0, 3);
      return bench.length ? pick(rng, bench) : null;
    }
  }
}

function fill(text: string, ctx: DilemmaContext): string {
  const rival = getClub(ctx.g, ctx.club.rivalClubId);
  return text
    .replaceAll('{playerName}', ctx.player?.name ?? 'Un titular')
    .replaceAll('{managerName}', ctx.club.manager.name)
    .replaceAll('{rival}', rival.name)
    .replaceAll('{winless}', String(ctx.winless))
    .replaceAll('{position}', fmtOrdinal(ctx.position))
    .replaceAll('{streak}', String(ctx.streak))
    .replaceAll('{injured}', String(ctx.injured));
}

/**
 * Estado de ánimo del club del usuario (puro, sin azar). Umbrales en `SOUL.dilemmas.mood`.
 * - crisis: sin ganar `badWinless` partidos seguidos, o en la zona de descenso, con la tabla ya en juego.
 * - éxito: `goodStreak` victorias seguidas, o en la pelea de arriba (`topZone`), sin estar en crisis.
 * - neutral: el resto, y toda la pretemporada.
 */
export function dilemmaMood(g: Game): DilemmaMood {
  const c = userClub(g);
  const M = SOUL.dilemmas.mood;
  const table = standings(g, c.tier);
  const row = table.find((r) => r.id === c.id);
  const played = row?.p ?? 0;
  const position = table.findIndex((r) => r.id === c.id) + 1;
  const tableCounts = played >= M.minPlayed;
  const top = tableCounts && position <= M.topZone;
  const bottom = tableCounts && position > table.length - M.bottomZone;
  const winless = winlessRun(c) >= M.badWinless;
  const streak = winStreak(c) >= M.goodStreak;
  // El puesto en la tabla manda: una racha contraria solo lo neutraliza, nunca lo invierte.
  if (top) return winless ? 'neutral' : 'exito';
  if (bottom) return streak ? 'neutral' : 'crisis';
  if (winless) return 'crisis';
  if (streak) return 'exito';
  return 'neutral';
}

/** Contexto de la semana para disparadores y textos. */
function buildContext(g: Game, player: Player | null): DilemmaContext {
  const u = userClub(g);
  return {
    g,
    club: u,
    tier: u.tier,
    week: g.week,
    position: positionOf(g, u.id),
    winless: winlessRun(u),
    streak: winStreak(u),
    injured: u.squad.filter((p) => !p.loanFrom && p.injury > 0).length,
    pitch: pitchOf(u),
    mood: dilemmaMood(g),
    player,
  };
}

/* ------------------------------------------------------------------ */
/* Montos                                                              */
/* ------------------------------------------------------------------ */
export function dilemmaAmount(o: DilemmaOptionDef, tier: Tier): number {
  return roundMoney(Math.abs(o.cost) * TIERS[tier].annualRevenue);
}

function moneyText(o: DilemmaOptionDef, tier: Tier, p: Player | null): string {
  const e = o.effects;
  if (e.wageRaise && p) {
    const extra = o.cost !== 0 ? `${fmtExact(dilemmaAmount(o, tier))} + ` : '';
    return `${extra}+${fmtExactWeekly(Math.round(p.wage * e.wageRaise))}`;
  }
  if (e.extendYear && p) return `${fmtExactWeekly(p.wage)} un año más`;
  const amount = dilemmaAmount(o, tier);
  const base = o.cost < 0 ? `+${fmtExact(amount)}` : fmtExact(amount);
  if (e.costRisk) return `${base} (riesgo de ${fmtExact(roundMoney(e.costRisk[1] * TIERS[tier].annualRevenue))} más)`;
  return base;
}

export function optionConsequence(o: DilemmaOptionDef, tier: Tier, p: Player | null): string {
  return [moneyText(o, tier, p), ...o.tags].join(' · ');
}

/* ------------------------------------------------------------------ */
/* Ritmo                                                               */
/* ------------------------------------------------------------------ */
/** El mismo dilema no se repite dentro de la temporada. */
export function seenThisSeason(g: Game, id: string): boolean {
  return g.soul.dilemmaLog.some((l) => l.season === g.season && l.id === id);
}

/** Dilemas que pueden rellenar el ritmo en una división (sin contexto obligatorio). */
export function fillerPool(tier: Tier): DilemmaDef[] {
  return DILEMMAS.filter((d) => inTiers(d, tier) && !d.strict);
}

/** Semana en la que no aparece ningún dilema (pretemporada, cierre de ventanas, play-offs). */
export const isSilentWeek = (week: number): boolean => SOUL.dilemmas.silentWeeks.includes(week);

/** Semana del calendario en la que puede nacer un dilema (sin contar el intervalo mínimo entre dos). */
function dilemmaWeek(g: Game, week: number): boolean {
  const S = SOUL.dilemmas;
  return week >= (isFirstSeason(g) ? S.firstSeasonWeek : S.firstWeek) && week <= S.lastWeek && !isSilentWeek(week);
}

/** Máximo de dilemas que todavía entran desde `from` respetando el intervalo mínimo (llenado temprano, óptimo). */
function slotsFrom(g: Game, from: number): number {
  let n = 0;
  for (let w = from; w <= SOUL.dilemmas.lastWeek; w++) {
    if (!dilemmaWeek(g, w)) continue;
    n++;
    w += SOUL.dilemmas.gap - 1;
  }
  return n;
}

/**
 * Chance de que hoy nazca un dilema: la mínima (`weeklyChance`) o la que reparte los que faltan en las semanas que
 * quedan (intervalo medio = semanas útiles / faltantes), así se esparcen por el año en vez de apretarse al final.
 */
function weeklyHazard(g: Game, need: number): number {
  const S = SOUL.dilemmas;
  let left = 0;
  for (let w = g.week; w <= S.lastWeek; w++) if (dilemmaWeek(g, w)) left++;
  const spacing = left / Math.max(1, need);
  return clamp(1 / Math.max(1, spacing - S.gap + 1), S.weeklyChance, 1);
}

/** Objetivo de la temporada, sorteado con una sub-semilla aislada (nunca consume `g.rng`). */
function seasonTarget(g: Game): number {
  const S = SOUL.dilemmas;
  const [lo, hi] = isFirstSeason(g) ? S.firstSeasonPerSeason : S.perSeason;
  return int(soulRng(g, 'dilemma-target'), lo, hi);
}

/** Primera temporada de la carrera: arranque protegido. */
export const isFirstSeason = (g: Game): boolean => g.history.length === 0;

/**
 * Un dilema castiga el arranque si su opción equilibrada (la que se aplica si vence) cuesta más del 1 % del
 * ingreso anual o daña al plantel: bajas, lesiones, moral colectiva o desgaste.
 */
export function harshOnStart(def: DilemmaDef): boolean {
  const o = def.options.find((x) => x.id === def.balanced) ?? def.options[0];
  const e = o.effects;
  return (
    o.cost > SOUL.dilemmas.firstSeasonMaxCost ||
    (e.squadMorale ?? 0) < 0 ||
    (e.fatigue ?? 0) > 0 ||
    !!e.playerOut ||
    !!e.injuryRisk ||
    !!e.injuryAfterMatch ||
    !!e.outRisk ||
    (e.approval ?? 0) < -3
  );
}

export function dilemmasThisSeason(g: Game): number {
  return g.soul.dilemmaLog.filter((l) => l.season === g.season).length;
}

export interface DilemmaCandidate {
  def: DilemmaDef;
  player: Player | null;
  /** Peso en el sorteo: ánimo del momento, neutral y preferencia blanda por los no vistos la temporada pasada. */
  weight: number;
}

/**
 * Dilemas que podrían aparecer hoy para el club del usuario (determinístico con sub-semillas; no consume `g.rng`).
 * `ignoreWhen` es el recurso de último momento cuando el ritmo obliga y nada con contexto entra.
 */
export function dilemmaCandidates(g: Game, ignoreWhen = false): DilemmaCandidate[] {
  const S = SOUL.dilemmas;
  const u = userClub(g);
  const first = isFirstSeason(g);
  const mood = dilemmaMood(g);
  const rng = soulRng(g, 'dilemma-week');
  const out: DilemmaCandidate[] = [];
  for (const def of DILEMMAS) {
    if (!inTiers(def, u.tier) || seenThisSeason(g, def.id)) continue;
    if (ignoreWhen && def.strict) continue;
    // Éxito y crisis son excluyentes: en racha buena no aparecen los choques y en crisis no los pedidos de la bonanza.
    if (def.mood !== 'neutral' && def.mood !== mood) continue;
    // Arranque protegido: en la primera temporada no aparecen dilemas que castiguen caja o vestuario.
    if (first && !def.strict && harshOnStart(def)) continue;
    const player = protagonist(rng, u, def.needs);
    if (def.needs && !player) continue;
    if (!ignoreWhen && def.when && !def.when(buildContext(g, player))) continue;
    const seen = g.soul.dilemmaSeen[def.id];
    let weight = def.mood === mood ? S.moodWeight : 1;
    if (def.mood === 'neutral' && def.category === 'INSTITUCIONAL') weight *= S.institutionalWeight;
    if (seen !== undefined && g.season - seen === 1) weight *= S.lastSeasonWeight;
    out.push({ def, player, weight });
  }
  return out;
}

/**
 * Semana a semana (solo el club del usuario): ¿aparece un dilema? Devuelve la decisión creada o null.
 * Se llama al final de la semana, así el dilema queda en la bandeja para la semana siguiente.
 */
export function maybeDilemma(g: Game): Decision | null {
  const S = SOUL.dilemmas;
  if (g.soul.dilemmaTargetSeason !== g.season) {
    g.soul.dilemmaTarget = seasonTarget(g);
    g.soul.dilemmaTargetSeason = g.season;
  }
  const w = g.week;
  if (!dilemmaWeek(g, w)) return null;
  if (g.decisions.some((d) => d.kind === 'dilemma')) return null;
  const done = dilemmasThisSeason(g);
  if (done >= S.hardCap) return null;
  const need = g.soul.dilemmaTarget - done;
  const last = g.soul.dilemmaLog.filter((l) => l.season === g.season).at(-1);
  if (last && w - last.week < S.gap) return null;
  const rng = soulRng(g, 'dilemma-pick');
  // Obligatorio cuando, salteando esta semana, ya no entran los que faltan con el intervalo mínimo.
  const forced = need > 0 && slotsFrom(g, w + 1) < need;
  let pool = dilemmaCandidates(g);
  // Los de contexto estricto (ultimátum, césped, lesiones, semifinal) tienen prioridad cuando aparece su contexto,
  // también pasado el objetivo (nunca más del tope duro).
  const ctxRng = soulRng(g, 'dilemma-ctx');
  const urgent = pool.filter((c) => c.def.strict && chance(ctxRng, c.def.odds ?? 1));
  if (urgent.length > 0) pool = urgent;
  else if (need <= 0) return null;
  else if (!forced && !chance(rng, weeklyHazard(g, need))) return null;
  if (pool.length === 0 && forced) pool = dilemmaCandidates(g, true);
  if (pool.length === 0) return null;
  const { def, player } = weighted(
    rng,
    pool.map((c) => [c, c.weight] as const),
  );
  return createDilemma(g, def, player);
}

export function createDilemma(g: Game, def: DilemmaDef, player: Player | null): Decision {
  const u = userClub(g);
  const ctx = buildContext(g, player);
  g.soul.dilemmaSeen[def.id] = g.season;
  g.soul.dilemmaLog.push({ season: g.season, week: g.week, id: def.id });
  if (g.soul.dilemmaLog.length > SOUL.dilemmas.logMax) g.soul.dilemmaLog.splice(0, g.soul.dilemmaLog.length - SOUL.dilemmas.logMax);
  const amounts: Record<string, number> = {};
  for (const o of def.options) amounts[o.id] = dilemmaAmount(o, u.tier);
  return addDecision(g, {
    kind: 'dilemma',
    dilemmaId: def.id,
    playerId: player?.id ?? null,
    rivalId: u.rivalClubId,
    amounts,
    title: def.title,
    body: fill(def.text, ctx),
    options: def.options.map((o) => ({ id: o.id, label: o.label, consequence: optionConsequence(o, u.tier, player) })),
    defaultOption: def.balanced,
    expires: Math.min(CALENDAR.playoffFinal, g.week + SOUL.dilemmas.expiresIn),
  });
}

/* ------------------------------------------------------------------ */
/* Resolución                                                          */
/* ------------------------------------------------------------------ */
function payCost(c: Club, key: LedgerKey, amount: number, income: boolean): void {
  if (amount <= 0) return;
  if (income) {
    credit(c, key, amount);
    return;
  }
  // Un ingreso que se pierde se descuenta de su propio rubro.
  if (INCOME_KEYS.includes(key)) credit(c, key, -amount);
  else debit(c, key, amount);
}

export function resolveDilemma(g: Game, d: Extract<Decision, { kind: 'dilemma' }>, option: string): string {
  const def = DILEMMA_BY_ID[d.dilemmaId];
  if (!def) return 'El dilema ya no aplica.';
  const o = def.options.find((x) => x.id === option) ?? def.options.find((x) => x.id === def.balanced) ?? def.options[0];
  const u = userClub(g);
  const p = d.playerId !== null ? (u.squad.find((x) => x.id === d.playerId) ?? null) : null;
  const rng = soulRng(g, `dilemma-${def.id}-${o.id}`);
  const e = o.effects;
  const amount = d.amounts[o.id] ?? dilemmaAmount(o, u.tier);
  payCost(u, o.ledger, amount, o.cost < 0);
  const notes: string[] = [];
  if (e.approval) u.approval = clamp(u.approval + e.approval, 0, 100);
  if (e.confidence) u.manager.confidence = clamp(u.manager.confidence + e.confidence, 0, 100);
  if (e.squadMorale) for (const q of u.squad) q.morale = clamp(q.morale + e.squadMorale, 0, 100);
  if (e.fatigue) u.fatigue = clamp(u.fatigue + e.fatigue, 0, 2.5);
  if (e.reputation) u.reputation = clamp(u.reputation + e.reputation, 0, 1);
  if (e.consumption) u.consumptionBoost = (u.consumptionBoost ?? 0) + e.consumption;
  if (e.pitch) u.stadium.pitch = Math.max(pitchOf(u), Math.min(PITCH.reseed.cap, pitchOf(u) + e.pitch));
  if (e.merchBoost) u.merchBoost = Math.min(MERCH_SELLOUT.maxBoost, (u.merchBoost ?? 0) + e.merchBoost);
  if (e.backManager) g.soul.backedManager = { season: g.season, week: g.week, name: u.manager.name };
  if (e.protest && chance(rng, e.protest[0])) {
    u.approval = clamp(u.approval + e.protest[1], 0, 100);
    notes.push('La hinchada protestó en la tribuna.');
  }
  if (e.costRisk && chance(rng, e.costRisk[0])) {
    const extra = roundMoney(e.costRisk[1] * TIERS[u.tier].annualRevenue);
    payCost(u, o.ledger, extra, false);
    notes.push(`Salió mal: ${fmtExact(extra)} más.`);
  }
  if (p) {
    if (e.playerMorale) p.morale = clamp(p.morale + e.playerMorale, 0, 100);
    if (e.playerOut) p.injury = Math.max(p.injury, e.playerOut);
    if (e.injuryRisk && chance(rng, e.injuryRisk[0])) {
      p.injury = Math.max(p.injury, e.injuryRisk[1]);
      notes.push(`${p.name} se lesionó: ${e.injuryRisk[1]} semanas.`);
    }
    if (e.outRisk && chance(rng, e.outRisk[0])) {
      p.injury = Math.max(p.injury, e.outRisk[1]);
      notes.push(`${p.name} queda suspendido ${e.outRisk[1]} semanas.`);
    }
    if (e.injuryAfterMatch) g.soul.delayedInjury = { season: g.season, week: g.week + 1, playerId: p.id, chance: e.injuryAfterMatch[0], weeks: e.injuryAfterMatch[1] };
    if (e.wageRaise) {
      p.wage = Math.round(p.wage * (1 + e.wageRaise));
      p.underpaid = false;
      p.noRenew = false;
    }
    if (e.extendYear) p.years += 1;
    if (e.wantsOutChance && chance(rng, e.wantsOutChance)) {
      p.wantsOut = true;
      notes.push(`${p.name} pidió irse.`);
    }
  }
  return `${def.title}: ${o.label}.${notes.length ? ' ' + notes.join(' ') : ''}`;
}

/** Rótulo de contexto de un dilema en la bandeja (partidas viejas incluidas: sale del catálogo). */
export function dilemmaCategoryOf(d: Extract<Decision, { kind: 'dilemma' }>): DilemmaCategory {
  return DILEMMA_BY_ID[d.dilemmaId]?.category ?? 'INSTITUCIONAL';
}

/** Bots headless: opción equilibrada, determinística. */
export function balancedDilemmaOption(d: Extract<Decision, { kind: 'dilemma' }>): string {
  return DILEMMA_BY_ID[d.dilemmaId]?.balanced ?? d.defaultOption;
}
