/**
 * Alertas vigentes del club, de la más grave a la más leve (puro, de UI): administración, riesgo de quiebra (aviso
 * rojo y amarillo de `getSolvencyForecast`), FFP, boicot, plantel incompleto y lesionados. Las decisiones pendientes
 * no son alertas (viven en Pendientes). El tile «Alertas» de Club muestra la primera.
 */
import { getSolvencyForecast, type Game, type UrgentItem } from '../../engine';
import { newsAlerts } from './NewsDrawer';

export type AlertTone = 'bad' | 'warn' | 'info';

export interface AlertItem {
  key: string;
  /** Texto corto para el tile («Riesgo de quiebra», «3 lesionados»). */
  label: string;
  title: string;
  detail: string;
  /** Renglón corto del tile (no repite el detalle de la tarjeta de riesgo). */
  sub: string;
  tone: AlertTone;
  /** Orden de gravedad (0 = la más grave). */
  rank: number;
  /** Ofrece «Ver medidas de rescate». */
  rescue?: boolean;
}

const KINDS: ReadonlySet<UrgentItem['kind']> = new Set(['admin', 'solvency', 'ffp', 'squad']);

function fromUrgent(a: UrgentItem, i: number): AlertItem | null {
  if (!KINDS.has(a.kind) || a.kind === 'solvency') return null;
  const key = `${a.kind}:${i}:${a.title}`;
  if (a.kind === 'admin') {
    const boycott = a.title.startsWith('Hinchada');
    return { key, label: boycott ? 'Boicot' : 'Administración', title: a.title, detail: a.detail, sub: boycott ? 'La hinchada no viene' : 'Volvé sobre el tope', tone: boycott ? 'warn' : 'bad', rank: boycott ? 4 : 0, rescue: !boycott };
  }
  if (a.kind === 'ffp') return { key, label: 'Control FFP', title: a.title, detail: a.detail, sub: 'Revisá Finanzas', tone: a.urgency === 'alta' ? 'bad' : 'warn', rank: 3 };
  const injured = /lesionado/.test(a.title);
  return { key, label: injured ? a.title : a.title.startsWith('Sin arquero') ? 'Sin arquero sano' : 'Plantel incompleto', title: a.title, detail: a.detail, sub: injured ? 'Fuera de la lista' : 'Resolvelo en Plantel', tone: injured ? 'info' : 'warn', rank: injured ? 6 : 5 };
}

export function alertsOf(game: Game): AlertItem[] {
  const out: AlertItem[] = [];
  newsAlerts(game).forEach((a, i) => {
    const item = fromUrgent(a, i);
    if (item) out.push(item);
  });
  const f = getSolvencyForecast(game);
  // En administración ya hay una alerta propia (con las medidas de rescate): el aviso de quiebra no se duplica.
  if (f.level !== 'ok' && f.adminWeeksLeft === null)
    out.push({
      key: `solvency:${f.level}`,
      label: f.level === 'rojo' ? 'Riesgo de quiebra' : 'Caja en riesgo',
      title: f.level === 'rojo' ? 'Riesgo de quiebra' : 'Aviso de caja',
      detail: f.summary || 'Al ritmo actual la caja se acerca al tope de deuda.',
      sub: 'Hay medidas de rescate',
      tone: f.level === 'rojo' ? 'bad' : 'warn',
      rank: f.level === 'rojo' ? 1 : 2,
      rescue: true,
    });
  const admin = out.find((x) => x.rank === 0);
  if (admin) admin.rescue = true;
  return out.sort((a, b) => a.rank - b.rank);
}

/** La alerta activa más grave, o null si todo está en orden. */
export function topAlert(game: Game): { item: AlertItem; more: number } | null {
  const all = alertsOf(game);
  const item = all[0];
  return item ? { item, more: all.length - 1 } : null;
}
