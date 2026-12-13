import { useState } from 'react';
import { CALENDAR, TIERS, activeWindowBudget, fmtMoney, loansOut, userClub, windowBudgetPending } from '../../engine';
import { Empty, JumpRow, Screen, type TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { MarketStrip } from '../market/MarketStrip';
import { RecordsCard } from '../market/RecordsCard';
import { TransferListCard } from '../market/TransferListCard';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { DecisionFlow } from '../decisions/DecisionFlow';

type Sub = 'proposals' | 'bids' | 'noProposals' | 'noBids' | 'listed' | 'budgets' | null;

const WINDOWS = CALENDAR.windows.map(([a, b]) => `${a}–${b}`).join(' y ');

/**
 * Pestaña Mercado (100 % principal-agente, 0 scroll): franja con lo que queda del presupuesto de la ventana y filas
 * de salto a pedidos del DT (con la elección del presupuesto al abrir la ventana), ofertas recibidas, en venta y
 * cedidos, y sueldos y récords. El presidente nunca ficha directo.
 */
export function MarketTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  const [sub, setSub] = useState<Sub>(null);
  const back = () => setSub(null);
  const proposals = game.decisions.filter((d) => d.kind === 'proposal').length;
  const bids = game.decisions.filter((d) => d.kind === 'bid').length;
  const listed = club.squad.filter((p) => p.transferListed && !p.loanFrom).length;
  const loaned = loansOut(club).length;
  const pending = windowBudgetPending(game);
  const wb = activeWindowBudget(game, club);
  const paid = TIERS[club.tier].paidTransfers;
  const proposalsSub = pending
    ? 'Elegí el presupuesto de la ventana'
    : proposals > 0
      ? 'Aprobar, contraofertar o vetar'
      : wb
        ? `Presupuesto ${wb.tier}${paid ? ` · quedan ${fmtMoney(club.transferBudget)}` : ''}`
        : `Los arma al abrir cada ventana (semanas ${WINDOWS})`;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <MarketStrip game={game} club={club} />
      <div className="space-y-2">
        <JumpRow
          title="Pedidos del DT"
          sub={proposalsSub}
          tone={pending ? 'warn' : undefined}
          count={proposals + (pending ? 1 : 0)}
          onClick={() => setSub(pending || proposals > 0 ? 'proposals' : 'noProposals')}
        />
        <JumpRow title="Ofertas recibidas" sub={bids > 0 ? 'Aceptar o rechazar, una por una' : 'Sin ofertas por tus jugadores'} count={bids} onClick={() => setSub(bids > 0 ? 'bids' : 'noBids')} />
        <JumpRow title="En venta y cedidos" sub={`${listed} en venta · ${loaned} cedido${loaned === 1 ? '' : 's'}`} onClick={() => setSub('listed')} />
        <JumpRow title="Sueldos y récords" sub="Tope de sueldos y récords del club" onClick={() => setSub('budgets')} />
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
              ? wb
                ? `No hay pedidos pendientes. Presupuesto ${wb.tier} en esta ventana${paid ? `: quedan ${fmtMoney(club.transferBudget)} para traspasos y primas` : ''}.`
                : `No hay pedidos pendientes. Al abrir cada ventana (semanas ${WINDOWS}) elegís el presupuesto y el DT arma sus pedidos.`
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
        <Screen title="Sueldos y récords" onBack={back} backLabel="Mercado">
          <BudgetEditor key={club.wageBudget} club={club} act={act} say={say} />
          <RecordsCard club={club} />
        </Screen>
      )}
    </div>
  );
}
