import type { Game } from '../../engine';
import type { Act, Say } from '../kit';
import { ClosingPanel } from '../ClosingPanel';

/** STUB (agente Partido/Cierre): asistente de cierre de temporada en 4 pasos. */
export function ClosingWizard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  return <ClosingPanel game={game} act={act} say={say} />;
}
