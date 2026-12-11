import { userClub } from '../../engine';
import type { TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { FfpBanner } from '../market/FfpBanner';
import { BidsSection, ProposalsSection } from '../market/MarketDecisions';
import { RecordsCard } from '../market/RecordsCard';
import { TransferListCard } from '../market/TransferListCard';
import { WindowCard } from '../market/WindowCard';

/**
 * Pestaña Mercado: ventana y directiva, FFP, pedidos del DT y ofertas recibidas (DecisionCard),
 * lista de transferibles, presupuestos y récords. El presidente nunca ficha directo.
 */
export function MarketTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  return (
    <>
      <WindowCard game={game} club={club} goTo={goTo} />
      <FfpBanner game={game} club={club} />
      <ProposalsSection game={game} club={club} act={act} say={say} />
      <BidsSection game={game} club={club} act={act} say={say} />
      <TransferListCard game={game} club={club} act={act} say={say} goTo={goTo} />
      <BudgetEditor key={`${club.transferBudget}:${club.wageBudget}`} club={club} act={act} say={say} />
      <RecordsCard club={club} />
    </>
  );
}
