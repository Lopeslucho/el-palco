import type { Game } from '../../engine';
import type { Act, Say } from '../kit';
import { ClosingWizard } from '../closing/ClosingWizard';
import { DockButton, DockFooter } from '../shell/ActionDock';
import { TipCard } from './TipCard';
import { dueTip } from './tips';
import { useGuide } from './useGuide';

/** El cierre de temporada: la primera vez de la carrera, antes del paso 1 va el consejo «Cómo funciona» con el botón fijo. */
export function ClosingGate({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const guide = useGuide(game);
  const tip = dueTip(guide.state, 'closing');
  if (!tip) return <ClosingWizard game={game} act={act} say={say} />;
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col text-ink">
      <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col overflow-hidden pb-3 tabular-nums">
        <div aria-hidden className="flex-[3]" />
        <div data-seq-card="closing-tip" className="flex min-w-0 shrink-0 animate-enter-up flex-col gap-4">
          <TipCard tip={tip} />
        </div>
        <div aria-hidden className="flex-[2]" />
      </div>
      <DockFooter>
        <DockButton onClick={() => guide.see(tip.id)}>Entendido</DockButton>
      </DockFooter>
    </div>
  );
}
