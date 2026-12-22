/**
 * «Cómo funciona»: la primera vez en la carrera que un sistema aparece en la cola de la secuencia, antes de esa
 * decisión se muestra una pantalla corta (título y 2–3 líneas, ≤ `TIP_MAX_CHARS` en total) con «Entendido». Sin
 * opciones. Este archivo es lógica pura (sin React ni `localStorage`): qué consejo corresponde a cada ítem y el
 * estado de lo ya visto, que `storage.ts` guarda por carrera. Los números salen de las constantes del motor.
 */
import { AGENDA, ECONOMY, MANAGER, SOUL, TRANSFERS, WINDOW_BUDGET, type Decision, type Game } from '../../engine';
import type { FlowItem } from '../decisions/flow';
import type { Headline } from '../sequence/headlines';

export type TipId = 'pricing' | 'sponsor' | 'sponsorPoach' | 'budget' | 'proposal' | 'bid' | 'dilemma' | 'rescue' | 'closing' | 'agenda' | 'cupLineup';

export interface Tip {
  id: TipId;
  title: string;
  lines: string[];
}

/** Largo máximo de las líneas de un consejo, sumadas (que entre sin scroll a 320×700). */
export const TIP_MAX_CHARS = 220;

const MAX_REQUESTS = Math.max(...Object.values(WINDOW_BUDGET.proposals).map((r) => r[1]));

export const TIPS: Record<TipId, Tip> = {
  pricing: {
    id: 'pricing',
    title: 'Precios y abonos',
    lines: [
      'Fijás la entrada y el descuento del abono una sola vez por temporada.',
      'Los abonos se cobran ahora y los precios quedan fijos hasta la próxima pretemporada.',
      'Un precio abusivo frena el crecimiento de la hinchada.',
    ],
  },
  sponsor: {
    id: 'sponsor',
    title: 'Sponsor de camiseta',
    lines: [
      'Elegís entre 5 ofertas: 1 año alto, 3 años fijo, por objetivos, una que sube si ascendés y una local con bono por aprobación.',
      'La de objetivos paga un premio si terminás en el puesto esperado o mejor.',
    ],
  },
  sponsorPoach: {
    id: 'sponsorPoach',
    title: 'Un sponsor quiere tu lugar',
    lines: [
      'Si vas mejor de lo esperado, otro sponsor paga la rescisión y ofrece más por esta temporada y la siguiente, con rebaja si descendés.',
      'El actual puede igualar y extender 2 temporadas fijas, sin rebaja. O seguís igual.',
    ],
  },
  budget: {
    id: 'budget',
    title: 'Presupuesto de la ventana',
    lines: [
      `Es el techo que puede gastar el DT en refuerzos esta ventana: ${WINDOW_BUDGET.tiers.join(', ')}.`,
      `Con él arma hasta ${MAX_REQUESTS} pedidos y ninguno puede pasarlo.`,
    ],
  },
  proposal: {
    id: 'proposal',
    title: 'Pedido del DT',
    lines: [
      `El DT propone un refuerzo: aprobás, contraofertás (hasta ${TRANSFERS.maxCounterRounds} rondas) o vetás.`,
      `Vetar le resta ${-MANAGER.vetoConfidence} de confianza al DT.`,
    ],
  },
  bid: {
    id: 'bid',
    title: 'Oferta por un jugador',
    lines: [
      'Un club quiere comprar a un jugador tuyo.',
      'Aceptar: entra el dinero y baja la masa salarial. Rechazar: sigue en el club, pero si es Ambicioso o quería irse, su moral baja 10.',
    ],
  },
  dilemma: {
    id: 'dilemma',
    title: 'Dilema',
    lines: [
      'Una situación del club con 4 o 5 salidas, todas con algún costo (caja, moral, aprobación o confianza del DT).',
      `Si no elegís, a las ${SOUL.dilemmas.expiresIn} semanas se aplica la opción equilibrada.`,
    ],
  },
  rescue: {
    id: 'rescue',
    title: 'Riesgo de quiebra',
    lines: [
      'Tu caja proyectada baja del tope de deuda.',
      `Si lo cruzás hay ${ECONOMY.adminAlertWeeks} semanas de Administración y, si seguís abajo, Game Over.`,
      'Los rescates (uno por temporada) salvan la caja pero siempre salen caros.',
    ],
  },
  cupLineup: {
    id: 'cupLineup',
    title: 'Cansancio y rotación',
    lines: [
      'Jugar seguido cansa: el jugador rinde menos y se lesiona más, sobre todo los veteranos.',
      'En semana de copa elegís quién juega. En Plantel le pedís al DT cuánto cuidar las piernas.',
    ],
  },
  // No entra por la cola: lo muestra la subpantalla «Agenda de la semana» la primera vez.
  agenda: {
    id: 'agenda',
    title: 'Agenda de la semana',
    lines: [
      `Cada semana hay ${AGENDA.perWeek} jugadas: hacés una o ninguna, y no frena el avance.`,
      'Cada una cuesta algo y rinde según el momento: la pista trae el dato de hoy.',
    ],
  },
  closing: {
    id: 'closing',
    title: 'Cierre de temporada',
    lines: [
      'Cuatro pasos: veredicto, contratos, cantera y resumen.',
      'El puesto final se compara con lo esperado, decidís los contratos vencidos y subís juveniles.',
    ],
  },
};

export const tipChars = (t: Tip): number => t.lines.reduce((n, l) => n + l.length, 0);

/** Qué consejo corresponde a un pendiente de la cola (null si ese tipo de decisión no tiene consejo). */
export function tipIdForItem(game: Game, item: FlowItem): TipId | null {
  if (item.kind === 'pricing') return 'pricing';
  if (item.kind === 'budget') return 'budget';
  const d: Decision | undefined = game.decisions.find((x) => x.id === item.decisionId);
  if (!d) return null;
  switch (d.kind) {
    case 'sponsor':
      return 'sponsor';
    case 'sponsorPoach':
      return 'sponsorPoach';
    case 'proposal':
      return 'proposal';
    case 'bid':
      return 'bid';
    case 'dilemma':
      return 'dilemma';
    case 'cupLineup':
      return 'cupLineup';
    default:
      return null;
  }
}

/** Qué consejo corresponde a un titular de la cola: solo la alerta de caja con medidas de rescate. */
export function tipIdForHeadline(h: Headline): TipId | null {
  return h.rescue ? 'rescue' : null;
}

/** Lo guardado de una carrera: si los consejos están activos y qué ya se vio (consejos y objetivos por temporada). */
export interface GuideState {
  enabled: boolean;
  seen: string[];
}

export const EMPTY_GUIDE: GuideState = { enabled: true, seen: [] };

export const OBJECTIVE_SEEN_PREFIX = 'objetivo:';
export const objectiveSeenKey = (season: number): string => `${OBJECTIVE_SEEN_PREFIX}${season}`;

/** El consejo que toca mostrar ahora: solo si están activos y esa carrera aún no lo vio. */
export function dueTip(state: GuideState, id: TipId | null): Tip | null {
  if (!id || !state.enabled || state.seen.includes(id)) return null;
  return TIPS[id];
}

export function markSeen(state: GuideState, key: string): GuideState {
  return state.seen.includes(key) ? state : { ...state, seen: [...state.seen, key] };
}

/** «Volver a ver los consejos»: los reactiva y olvida los vistos (los objetivos por temporada se conservan). */
export function resetTips(state: GuideState): GuideState {
  return { enabled: true, seen: state.seen.filter((k) => k.startsWith(OBJECTIVE_SEEN_PREFIX)) };
}

/** La pantalla «Objetivo de la temporada» sale la primera vez que se abre la cola en la pretemporada de cada temporada. */
export function objectiveDue(state: GuideState, game: Game, preseasonEnd: number): boolean {
  return game.week <= preseasonEnd && !state.seen.includes(objectiveSeenKey(game.season));
}
