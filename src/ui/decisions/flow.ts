/**
 * Cola del flujo de decisiones uno por uno: lo que el presidente resuelve tocando un botón (pretemporada,
 * dilemas, clásicos, DT, pedidos, ofertas, renovaciones y contratos comerciales), en el orden de urgencia del motor.
 * Las alertas que no se resuelven con una opción (administración, FFP, plantel incompleto, cierre) no entran.
 */
import { getUrgentDecisions, type Decision, type Game } from '../../engine';

export interface FlowItem {
  key: string;
  kind: 'pricing' | 'directive' | 'decision';
  decisionId?: number;
  category: string;
  weeksLeft: number | null;
}

const CATEGORY: Record<Decision['kind'], string> = {
  sponsor: 'Comercial',
  naming: 'Comercial',
  proposal: 'Pedido del DT',
  bid: 'Oferta',
  renewal: 'Renovación',
  dilemma: 'Dilema',
  classicBonus: 'Clásico',
  poaching: 'DT',
  managerPick: 'Nuevo DT',
};

export function flowItems(g: Game, kinds?: ReadonlySet<Decision['kind']>): FlowItem[] {
  if (g.closing || g.gameOver) return [];
  const out: FlowItem[] = [];
  for (const it of getUrgentDecisions(g)) {
    if (it.kind === 'preseason') {
      if (kinds) continue;
      const pricing = it.title.startsWith('Precios');
      out.push({ key: pricing ? 'pricing' : 'directive', kind: pricing ? 'pricing' : 'directive', category: 'Pretemporada', weeksLeft: it.weeksLeft });
    } else if (it.kind === 'decision' && it.decisionId !== undefined) {
      const d = g.decisions.find((x) => x.id === it.decisionId);
      if (!d || (kinds && !kinds.has(d.kind))) continue;
      out.push({ key: `d${d.id}`, kind: 'decision', decisionId: d.id, category: CATEGORY[d.kind], weeksLeft: it.weeksLeft });
    }
  }
  return out;
}

export function weeksText(w: number | null): string | null {
  if (w === null) return null;
  return w === 0 ? 'vence esta semana' : `vence en ${w} sem.`;
}
