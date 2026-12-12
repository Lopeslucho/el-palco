import { useState } from 'react';
import { CALENDAR, loansOut, userClub } from '../../engine';
import { Empty, JumpRow, Screen, type TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { DirectiveSelector } from '../market/DirectiveSelector';
import { MarketStrip } from '../market/MarketStrip';
import { RecordsCard } from '../market/RecordsCard';
import { TransferListCard } from '../market/TransferListCard';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { DecisionFlow } from '../decisions/DecisionFlow';

type Sub = 'proposals' | 'bids' | 'noProposals' | 'noBids' | 'listed' | 'budgets' | null;

const WINDOWS = CALENDAR.windows.map(([a, b]) => `${a}–${b}`).join(' y ');

/**
 * Pestaña Mercado (100 % principal-agente, 0 scroll): franja de presupuestos, directiva y filas de salto a pedidos
 * del DT, ofertas recibidas, en venta y cedidos, y presupuestos. El presidente nunca ficha directo.
 */
export function MarketTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  const [sub, setSub] = useState<Sub>(null);
  const back = () => setSub(null);
  const proposals = game.decisions.filter((d) => d.kind === 'proposal').length;
  const bids = game.decisions.filter((d) => d.kind === 'bid').length;
  const listed = club.squad.filter((p) => p.transferListed && !p.loanFrom).length;
  const loaned = loansOut(club).length;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <MarketStrip game={game} club={club} />
      <DirectiveSelector game={game} club={club} act={act} say={say} />
      <div className="space-y-2">
        <JumpRow title="Pedidos del DT" sub={proposals > 0 ? 'Aprobar, contraofertar o vetar' : `Los arma al abrir cada ventana (semanas ${WINDOWS})`} count={proposals} onClick={() => setSub(proposals > 0 ? 'proposals' : 'noProposals')} />
        <JumpRow title="Ofertas recibidas" sub={bids > 0 ? 'Aceptar o rechazar, una por una' : 'Sin ofertas por tus jugadores'} count={bids} onClick={() => setSub(bids > 0 ? 'bids' : 'noBids')} />
        <JumpRow title="En venta y cedidos" sub={`${listed} en venta · ${loaned} cedido${loaned === 1 ? '' : 's'}`} onClick={() => setSub('listed')} />
        <JumpRow title="Presupuestos y récords" sub="Fichajes, sueldos y récords del club" onClick={() => setSub('budgets')} />
      </div>
      {sub === 'proposals' || sub === 'bids' ? (
        <DecisionFlow
          game={game}
          act={act}
          say={say}
          onClose={back}
          kinds={new Set([sub === 'proposals' ? 'proposal' : 'bid'])}
          label={sub === 'proposals' ? 'Pedido' : 'Oferta'}
          backLabel="Mercado"
        />
      ) : sub === 'noProposals' || sub === 'noBids' ? (
        <Screen title={sub === 'noProposals' ? 'Pedidos del DT' : 'Ofertas recibidas'} onBack={back} backLabel="Mercado">
          <Empty>
            {sub === 'noProposals'
              ? `No hay pedidos pendientes. El DT propone de 1 a 3 refuerzos al abrir cada ventana (semanas ${WINDOWS}), según la directiva.`
              : 'No hay ofertas pendientes. Poner un jugador en venta desde su ficha atrae ofertas.'}
          </Empty>
        </Screen>
      ) : null}
      {sub === 'listed' && (
        <Screen title="En venta y cedidos" onBack={back} backLabel="Mercado">
          <TransferListCard game={game} club={club} act={act} say={say} goTo={goTo} />
          <LoanedOutCard game={game} club={club} />
        </Screen>
      )}
      {sub === 'budgets' && (
        <Screen title="Presupuestos y récords" onBack={back} backLabel="Mercado">
          <BudgetEditor key={`${club.transferBudget}:${club.wageBudget}`} club={club} act={act} say={say} />
          <RecordsCard club={club} />
        </Screen>
      )}
    </div>
  );
}
