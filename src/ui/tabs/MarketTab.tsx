import { userClub } from '../../engine';
import type { TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { DirectiveSelector } from '../market/DirectiveSelector';
import { FfpBanner } from '../market/FfpBanner';
import { BidsSection, ProposalsSection } from '../market/MarketDecisions';
import { MarketStrip } from '../market/MarketStrip';
import { RecordsCard } from '../market/RecordsCard';
import { TransferListCard } from '../market/TransferListCard';
import { LoanedOutCard } from '../squad/LoanedOutCard';

/**
 * Pestaña Mercado (100 % principal-agente): franja de presupuestos, ventana y cupos; directiva; FFP;
 * pedidos del DT y ofertas recibidas; transferibles y juveniles cedidos; presupuestos y récords.
 * El presidente nunca ficha directo: solo aprueba, contraoferta o veta.
 */
export function MarketTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  return (
    <>
      <MarketStrip game={game} club={club} />
      <FfpBanner game={game} />
      <DirectiveSelector game={game} club={club} act={act} say={say} />
      <ProposalsSection game={game} club={club} act={act} say={say} />
      <BidsSection game={game} club={club} act={act} say={say} />
      <TransferListCard game={game} club={club} act={act} say={say} goTo={goTo} />
      <LoanedOutCard game={game} club={club} />
      <BudgetEditor key={`${club.transferBudget}:${club.wageBudget}`} club={club} act={act} say={say} />
      <RecordsCard club={club} />
    </>
  );
}
