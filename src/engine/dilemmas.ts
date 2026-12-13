/**
 * Fase 3: catálogo de 36 dilemas del presidente.
 *
 * Tono serio y realista. Cada dilema tiene 2 opciones (ninguna gratis): un monto exacto en £
 * escalado al ingreso anual de la división y 2–3 etiquetas cualitativas. Los efectos humanos
 * (moral, confianza, aprobación) solo se muestran como etiquetas.
 *
 * Ritmo: 4–6 por temporada, separados por 5+ semanas, con disparadores de contexto y un
 * enfriamiento de 5 temporadas por dilema. Todo el azar sale de sub-semillas aisladas
 * (`soulRng`), nunca de `g.rng`.
 */
import { chance, int, pick, type RngState } from './rng';
import { CALENDAR, SOUL, TIERS, type Tier } from './tiers.config';
import type { Club, Decision, Game, LedgerKey, Player } from './types';
import { INCOME_KEYS, credit, debit } from './economy';
import { bestXI } from './players';
import { addDecision, clamp, club as getClub, fmtExact, fmtExactWeekly, positionOf, userClub } from './util';
import { soulRng } from './soulRng';
import { roundMoney } from './valuation';

export type DilemmaBand = 'N6–N5' | 'N4–N3' | 'N2–N1' | 'Transversal';

/** Rótulo de contexto de la tarjeta (Bloque 3). */
export type DilemmaCategory = 'VESTUARIO' | 'PRENSA' | 'DIRECCIÓN TÉCNICA' | 'INSTITUCIONAL';

/** Jugador que protagoniza el dilema. */
type Needs = 'starter' | 'key' | 'captain' | 'youth' | 'veteran';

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
}

export interface DilemmaOptionDef {
  id: 'A' | 'B';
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
  /** Situación en 1–2 líneas. Interpola {playerName}, {managerName}, {rival} y {winless}. */
  text: string;
  needs?: Needs;
  /** Disparador de contexto. */
  when?: (ctx: DilemmaContext) => boolean;
  /** Solo aparece con su contexto (no sirve de relleno para completar el ritmo). */
  strict?: boolean;
  /** Opción equilibrada (la que eligen los bots headless y la que se aplica si vence). */
  balanced: 'A' | 'B';
  options: readonly [DilemmaOptionDef, DilemmaOptionDef];
}

export interface DilemmaContext {
  g: Game;
  club: Club;
  tier: Tier;
  week: number;
  position: number;
  winless: number;
  player: Player | null;
}

const opt = (
  id: 'A' | 'B',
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
    band: 'N4–N3',
    tiers: [1, 6],
    title: 'Choque entre capitán y cuerpo técnico',
    text: '{playerName} discutió con {managerName} en el entrenamiento, delante de todo el plantel.',
    needs: 'captain',
    when: inLeague,
    balanced: 'A',
    options: [
      opt('A', 'Multa y una fecha afuera', 0, 'wages', ['Autoridad del DT', 'Capitán sancionado'], { playerOut: 1, playerMorale: -8, confidence: 6 }),
      opt('B', 'Respaldar al capitán', 0, 'wages', ['Autoridad del DT dañada', 'Vestuario dividido'], { confidence: -12, squadMorale: -2 }),
    ],
  },
  {
    id: 'ayudante-tentado',
    category: 'DIRECCIÓN TÉCNICA',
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
    band: 'N4–N3',
    tiers: [2, 4],
    title: 'Gira de pretemporada en el exterior',
    text: 'Un organizador ofrece una gira de amistosos en el exterior durante la pretemporada.',
    when: (c) => c.week <= CALENDAR.preseason[1],
    strict: true,
    balanced: 'A',
    options: [
      opt('A', 'Aceptar la gira', -0.015, 'prizes', ['Ingreso extra', 'Plantel cansado al arrancar'], { fatigue: 1 }),
      opt('B', 'Pretemporada en casa', 0, 'prizes', ['Preparación tranquila', 'Ingreso que se pierde'], { squadMorale: 2 }),
    ],
  },
  {
    id: 'streaming-horarios',
    category: 'INSTITUCIONAL',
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
    band: 'N2–N1',
    tiers: [1, 4],
    title: 'La figura critica a la directiva',
    text: '{playerName} cuestionó en una entrevista la gestión del club y el armado del plantel.',
    needs: 'key',
    balanced: 'B',
    options: [
      opt('A', 'Multarlo y apartarlo', 0, 'wages', ['Autoridad presidencial', 'Figura enojada', 'Una fecha sin él'], {
        playerOut: 1,
        playerMorale: -15,
        approval: 2,
      }),
      opt('B', 'Dejarlo pasar', 0, 'wages', ['Vestuario tranquilo', 'Autoridad dañada'], { approval: -3, confidence: -4 }),
    ],
  },
  {
    id: 'gira-asiatica',
    category: 'INSTITUCIONAL',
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
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Ultimátum en conferencia',
    text: 'Tras {winless} partidos sin ganar, la prensa pregunta si {managerName} sigue en el cargo.',
    when: (c) => inLeague(c) && c.winless >= SOUL.dilemmas.winlessRun,
    strict: true,
    balanced: 'A',
    options: [
      opt('A', 'Respaldar al DT', 0, 'fines', ['Confianza del DT en alza', 'Compromiso público'], { confidence: 15, backManager: true }),
      opt('B', 'Todos bajo evaluación', 0, 'fines', ['Plantel con urgencia', 'Confianza del DT en picada'], { squadMorale: 5, confidence: -20 }),
    ],
  },
  {
    id: 'bandera-dt',
    category: 'DIRECCIÓN TÉCNICA',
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
    ],
  },
  {
    id: 'premios-atrasados',
    category: 'VESTUARIO',
    band: 'Transversal',
    tiers: [1, 6],
    title: 'El vestuario reclama premios atrasados',
    text: 'Los referentes del plantel reclaman premios por objetivos que se prometieron la temporada pasada.',
    balanced: 'A',
    options: [
      opt('A', 'Pagar los premios', 0.006, 'bonuses', ['Vestuario unido', 'Gasto extra'], { squadMorale: 5 }),
      opt('B', 'Negarse', 0, 'bonuses', ['Moral del plantel en baja', 'Caja intacta'], { squadMorale: -7 }),
    ],
  },
  {
    id: 'aniversario',
    category: 'INSTITUCIONAL',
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
    band: 'Transversal',
    tiers: [1, 6],
    title: 'Documental sobre el vestuario',
    text: 'Una productora quiere filmar la intimidad del plantel durante toda la temporada.',
    balanced: 'B',
    options: [
      opt('A', 'Aceptar la filmación', -0.008, 'sponsor', ['DT incómodo', 'Vestuario expuesto'], { confidence: -6, squadMorale: -3, reputation: 0.01 }),
      opt('B', 'Rechazarla', 0, 'sponsor', ['Vestuario protegido', 'Ingreso que se pierde'], { approval: -1 }),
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

/** Partidos de liga seguidos sin ganar (últimos 5 como máximo). */
export function winlessRun(c: Club): number {
  let n = 0;
  for (let i = c.form.length - 1; i >= 0 && c.form[i] !== 'G'; i--) n++;
  return n;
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
  }
}

function fill(text: string, ctx: DilemmaContext): string {
  const rival = getClub(ctx.g, ctx.club.rivalClubId);
  return text
    .replaceAll('{playerName}', ctx.player?.name ?? 'Un titular')
    .replaceAll('{managerName}', ctx.club.manager.name)
    .replaceAll('{rival}', rival.name)
    .replaceAll('{winless}', String(ctx.winless));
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
export function onCooldown(g: Game, id: string): boolean {
  const seen = g.soul.dilemmaSeen[id];
  return seen !== undefined && g.season - seen < SOUL.dilemmas.cooldown;
}

/** Dilemas que pueden rellenar el ritmo en una división (sin contexto obligatorio). */
export function fillerPool(tier: Tier): DilemmaDef[] {
  return DILEMMAS.filter((d) => inTiers(d, tier) && !d.strict);
}

/**
 * Objetivo de la temporada: 4–6, recortado para que siempre queden al menos 4 dilemas disponibles
 * para la temporada siguiente sin romper el enfriamiento de 5 temporadas.
 */
function seasonTarget(g: Game, tier: Tier): number {
  const S = SOUL.dilemmas;
  const want = int(soulRng(g, 'dilemma-target'), S.perSeason[0], S.perSeason[1]);
  const pool = new Set(fillerPool(tier).map((d) => d.id));
  const recent = g.soul.dilemmaLog.filter((l) => g.season - l.season < S.cooldown - 1 && g.season - l.season > 0 && pool.has(l.id)).length;
  const room = pool.size - S.perSeason[0] - recent;
  return clamp(Math.min(want, room), S.perSeason[0], S.perSeason[1]);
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

/**
 * Semana a semana (solo el club del usuario): ¿aparece un dilema? Devuelve la decisión creada o null.
 * Se llama al final de la semana, así el dilema queda en la bandeja para la semana siguiente.
 */
export function maybeDilemma(g: Game): Decision | null {
  const S = SOUL.dilemmas;
  const u = userClub(g);
  if (g.soul.dilemmaTargetSeason !== g.season) {
    g.soul.dilemmaTarget = seasonTarget(g, u.tier);
    g.soul.dilemmaTargetSeason = g.season;
  }
  const w = g.week;
  const first = isFirstSeason(g);
  if (w < (first ? S.firstSeasonWeek : S.firstWeek) || w > S.lastWeek) return null;
  if (g.decisions.some((d) => d.kind === 'dilemma')) return null;
  const done = dilemmasThisSeason(g);
  const need = g.soul.dilemmaTarget - done;
  if (need <= 0) return null;
  const last = g.soul.dilemmaLog.filter((l) => l.season === g.season).at(-1);
  if (last && w - last.week < S.gap) return null;
  // Obligatorio cuando ya no entran los que faltan con la separación mínima.
  const forced = w + S.gap * (need - 1) >= S.lastWeek;
  const rng = soulRng(g, 'dilemma-week');
  const ctxBase = { g, club: u, tier: u.tier, week: w, position: positionOf(g, u.id), winless: winlessRun(u) };
  const candidates = (ignoreWhen: boolean): { def: DilemmaDef; player: Player | null }[] => {
    const out: { def: DilemmaDef; player: Player | null }[] = [];
    for (const def of DILEMMAS) {
      if (!inTiers(def, u.tier) || onCooldown(g, def.id)) continue;
      if (ignoreWhen && def.strict) continue;
      // Arranque protegido: en la primera temporada no aparecen dilemas que castiguen caja o vestuario.
      if (first && !def.strict && harshOnStart(def)) continue;
      const player = protagonist(rng, u, def.needs);
      if (def.needs && !player) continue;
      if (!ignoreWhen && def.when && !def.when({ ...ctxBase, player })) continue;
      out.push({ def, player });
    }
    return out;
  };
  let pool = candidates(false);
  // Los dilemas de contexto estricto (ultimátum, semifinal) tienen prioridad cuando aparece su contexto.
  const urgent = pool.filter((c) => c.def.strict);
  if (urgent.length > 0) pool = urgent;
  else if (!forced && !chance(rng, S.weeklyChance)) return null;
  if (pool.length === 0 && forced) pool = candidates(true);
  if (pool.length === 0) return null;
  const { def, player } = pick(rng, pool);
  return createDilemma(g, def, player);
}

export function createDilemma(g: Game, def: DilemmaDef, player: Player | null): Decision {
  const u = userClub(g);
  const ctx: DilemmaContext = { g, club: u, tier: u.tier, week: g.week, position: positionOf(g, u.id), winless: winlessRun(u), player };
  g.soul.dilemmaSeen[def.id] = g.season;
  g.soul.dilemmaLog.push({ season: g.season, week: g.week, id: def.id });
  if (g.soul.dilemmaLog.length > 60) g.soul.dilemmaLog.splice(0, g.soul.dilemmaLog.length - 60);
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
