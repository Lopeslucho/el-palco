import { useState, type ReactNode } from 'react';
import { CALENDAR, TIERS, activeWindowBudget, fmtMoney, loansOut, userClub, windowBudgetPending } from '../../engine';
import { JumpTile, Screen, type TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { MarketStrip } from '../market/MarketStrip';
import { RecordsCard } from '../market/RecordsCard';
import { TransferListCard } from '../market/TransferListCard';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { plural } from '../squad/helpers';
import { DecisionFlow } from '../decisions/DecisionFlow';

type Sub = 'proposals' | 'bids' | 'noProposals' | 'noBids' | 'listed' | 'budgets' | null;

const WINDOWS = CALENDAR.windows.map(([a, b]) => `${a}–${b}`).join(' y ');

/** Estado vacío de una subpantalla: ícono en un círculo, título y explicación corta. */
function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex animate-enter-up flex-col items-center px-4 pt-10 text-center">
      <span aria-hidden className="surface flex h-16 w-16 items-center justify-center rounded-full text-mute">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icon}
        </svg>
      </span>
      <h3 className="mt-4 font-display text-xl font-bold uppercase tracking-wide text-ink">{title}</h3>
      <p className="mt-1.5 max-w-[30ch] text-sm leading-snug text-mute">{children}</p>
    </div>
  );
}

/**
 * Pestaña Mercado (100 % principal-agente, 0 scroll): franja con lo que queda del presupuesto de la ventana y 2×2
 * de saltos a pedidos del DT (con la elección del presupuesto al abrir la ventana), ofertas recibidas, salidas
 * (en venta y cedidos) y sueldos y récords. El presidente nunca ficha directo.
 */
export function MarketTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  const [sub, setSub] = useState<Sub>(null);
  const back = () => setSub(null);
  const proposals = game.decisions.filter((d) => d.kind === 'proposal').length;
  // La sugerencia de salida del DT (máx. 1 por ventana) se resuelve en el mismo flujo, pero no es un pedido de fichaje.
  const exits = game.decisions.filter((d) => d.kind === 'exitSuggestion').length;
  const forLoan = club.squad.filter((p) => p.loanListed && !p.loanFrom).length;
  const bids = game.decisions.filter((d) => d.kind === 'bid').length;
  const listed = club.squad.filter((p) => p.transferListed && !p.loanFrom).length;
  const loaned = loansOut(club).length;
  const pending = windowBudgetPending(game);
  const wb = activeWindowBudget(game, club);
  const paid = TIERS[club.tier].paidTransfers;
  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
        <MarketStrip game={game} club={club} />
        <div className="stagger grid grid-cols-2 gap-2 [&>*]:flex [&>*>button]:w-full">
          <div>
            <JumpTile
              title="Pedidos DT"
              value={pending ? 'Presupuesto' : proposals > 0 ? plural(proposals, 'pedido', 'pedidos') : exits > 0 ? 'Salida sugerida' : 'Sin pedidos'}
              sub={pending ? 'Por elegir' : proposals > 0 ? 'Aprobar o vetar' : exits > 0 ? 'Marcar o mantener' : wb ? `Presupuesto ${wb.tier}` : 'Llegan en ventana'}
              tone={pending || proposals + exits > 0 ? 'warn' : undefined}
              badge={proposals + exits + (pending ? 1 : 0)}
              onClick={() => setSub(pending || proposals + exits > 0 ? 'proposals' : 'noProposals')}
            />
          </div>
          <div>
            <JumpTile
              title="Ofertas"
              value={bids > 0 ? plural(bids, 'oferta', 'ofertas') : 'Sin ofertas'}
              sub={bids > 0 ? 'Aceptar o rechazar' : 'Por tus jugadores'}
              tone={bids > 0 ? 'warn' : undefined}
              badge={bids}
              onClick={() => setSub(bids > 0 ? 'bids' : 'noBids')}
            />
          </div>
          <div>
            <JumpTile
              title="Salidas"
              value={`${listed} en venta`}
              sub={forLoan > 0 ? `${forLoan} para ceder` : plural(loaned, 'cedido', 'cedidos')}
              onClick={() => setSub('listed')}
            />
          </div>
          <div>
            <JumpTile title="Sueldos" value="Tope del DT" sub="y récords del club" onClick={() => setSub('budgets')} />
          </div>
        </div>
      </div>

      {sub === 'proposals' || sub === 'bids' ? (
        <DecisionFlow
          game={game}
          act={act}
          say={say}
          onClose={back}
          kinds={new Set(sub === 'proposals' ? (['proposal', 'exitSuggestion'] as const) : (['bid'] as const))}
          label={sub === 'proposals' ? 'Pedido' : 'Oferta'}
          backLabel="Mercado"
        />
      ) : sub === 'noProposals' ? (
        <Screen title="Pedidos del DT" onBack={back} backLabel="Mercado">
          <EmptyState
            title="Sin pedidos"
            icon={
              <>
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M18 8v6M15 11h6" />
              </>
            }
          >
            {wb
              ? `Presupuesto ${wb.tier} en esta ventana${paid ? `: quedan ${fmtMoney(club.transferBudget)} para traspasos y primas` : ''}.`
              : `Al abrir cada ventana (semanas ${WINDOWS}) elegís el presupuesto y el DT arma sus pedidos.`}
          </EmptyState>
        </Screen>
      ) : sub === 'noBids' ? (
        <Screen title="Ofertas recibidas" onBack={back} backLabel="Mercado">
          <EmptyState
            title="Sin ofertas"
            icon={
              <>
                <path d="M4 8h13l-3-3" />
                <path d="M20 16H7l3 3" />
              </>
            }
          >
            Poner un jugador en venta desde su ficha atrae ofertas de otros clubes.
          </EmptyState>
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
    </>
  );
}
