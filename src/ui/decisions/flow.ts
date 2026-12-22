/**
 * Cola del flujo de decisiones uno por uno: lo que el presidente resuelve tocando un botón (pretemporada,
 * presupuesto de la ventana, dilemas, clásicos, DT, pedidos, ofertas, renovaciones y contratos comerciales), en el
 * orden de urgencia del motor. El presupuesto de la ventana va también en el flujo filtrado de pedidos del DT
 * (Mercado → Pedidos del DT), porque con él el DT arma esos pedidos.
 * Las alertas que no se resuelven con una opción (administración, FFP, plantel incompleto, cierre) no entran.
 */
import { getUrgentDecisions, type Decision, type Game } from '../../engine';

export interface FlowItem {
  key: string;
  kind: 'pricing' | 'budget' | 'decision';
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
  cupLineup: 'Copa',
  poaching: 'DT',
  managerPick: 'Nuevo DT',
  exitSuggestion: 'Salida sugerida',
  sponsorPoach: 'Comercial',
};

export function flowItems(g: Game, kinds?: ReadonlySet<Decision['kind']>): FlowItem[] {
  if (g.closing || g.gameOver) return [];
  const out: FlowItem[] = [];
  for (const it of getUrgentDecisions(g)) {
    if (it.kind === 'preseason') {
      // Los abonos van antes del presupuesto del DT también en Mercado → Pedidos del DT.
      if (!it.title.startsWith('Precios') || (kinds && !kinds.has('proposal'))) continue;
      out.push({ key: 'pricing', kind: 'pricing', category: 'Pretemporada', weeksLeft: it.weeksLeft });
    } else if (it.kind === 'budget') {
      if (kinds && !kinds.has('proposal')) continue;
      out.push({ key: 'budget', kind: 'budget', category: 'Ventana', weeksLeft: it.weeksLeft });
    } else if (it.kind === 'decision' && it.decisionId !== undefined) {
      const d = g.decisions.find((x) => x.id === it.decisionId);
      if (!d || (kinds && !kinds.has(d.kind))) continue;
      out.push({ key: `d${d.id}`, kind: 'decision', decisionId: d.id, category: CATEGORY[d.kind], weeksLeft: it.weeksLeft });
    }
  }
  // Sem 1: sponsor y abonos se resuelven antes que el presupuesto del DT (así la caja ya refleja lo cobrado).
  const b = out.findIndex((x) => x.kind === 'budget');
  if (b >= 0) {
    const last = out.reduce((acc, x, i) => (x.kind === 'pricing' || x.category === 'Comercial' ? i : acc), -1);
    if (last > b) out.splice(last, 0, ...out.splice(b, 1));
  }
  return out;
}

/** Aviso de urgencia que va en el encabezado de la tarjeta («vence esta semana», «vence en 2 semanas»). */
export function weeksText(w: number | null): string | null {
  if (w === null) return null;
  if (w === 0) return 'vence esta semana';
  return w === 1 ? 'vence en 1 semana' : `vence en ${w} semanas`;
}

/** Tono del aviso de urgencia: rojo si vence ya, ámbar a 1–2 semanas, neutro el resto. */
export function weeksTone(w: number | null): 'bad' | 'warn' | 'neutral' {
  return w === 0 ? 'bad' : (w ?? 9) <= 2 ? 'warn' : 'neutral';
}
