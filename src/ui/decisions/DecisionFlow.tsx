/**
 * Flujo filtrado de decisiones dentro de una subpantalla (Mercado → Pedidos del DT, Finanzas → Ofertas comerciales,
 * Plantel → Renovaciones): de a una, con «← Volver», «i/N» y la categoría arriba, la tarjeta con las filas
 * seleccionables y el botón fijo al pie («Elegí una opción» → «Confirmar · …»). El flujo completo de Pendientes vive
 * en `SequenceView`; los dos comparten `PendingStep`.
 */
import { useEffect, useRef } from 'react';
import type { Decision, Game } from '../../engine';
import { Pill, Screen, type Act, type Say } from '../kit';
import { DockButton } from '../shell/ActionDock';
import { PendingStep } from './steps';
import { flowItems } from './flow';

export function DecisionFlow({
  game,
  act,
  say,
  onClose,
  kinds,
  label = 'Pendiente',
  backLabel = 'Pausar',
}: {
  game: Game;
  act: Act;
  say: Say;
  onClose: () => void;
  kinds?: ReadonlySet<Decision['kind']>;
  label?: string;
  backLabel?: string;
}) {
  const items = flowItems(game, kinds);
  const seen = useRef(new Set<string>());
  for (const p of items) seen.current.add(p.key);
  const empty = items.length === 0;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  const head = items[0];
  if (!head) return null;
  const index = seen.current.size - items.length + 1;
  return (
    <PendingStep key={head.key} game={game} item={head} act={act} say={say} next={() => undefined}>
      {({ content, dock, confirm, screens }) => (
        <>
          <Screen
            title={`${label} ${index}/${seen.current.size}`}
            backLabel={backLabel}
            onBack={onClose}
            right={<Pill tone="info">{head.category}</Pill>}
            dock={
              <DockButton money={dock.money} disabled={dock.disabled} onClick={confirm}>
                {dock.label}
              </DockButton>
            }
          >
            <div className="flex min-h-full min-w-0 flex-col">
              <div aria-hidden className="flex-[3]" />
              <div key={head.key} data-flow-item={head.key} data-flow-block className="flex min-w-0 animate-enter-up flex-col gap-4 [@media(max-height:720px)]:gap-3">
                {content}
              </div>
              <div aria-hidden className="flex-[2]" />
            </div>
          </Screen>
          {screens}
        </>
      )}
    </PendingStep>
  );
}
