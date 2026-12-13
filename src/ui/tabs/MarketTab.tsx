import { useState, type ReactNode } from 'react';
import { CALENDAR, loansOut, userClub } from '../../engine';
import { JumpTile, Screen, type TabProps } from '../kit';
import { BudgetEditor } from '../market/BudgetEditor';
import { DirectiveSelector } from '../market/DirectiveSelector';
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
 * Pestaña Mercado (100 % principal-agente, 0 scroll): franja de ventana y presupuestos, directiva y 2×2 de saltos a
 * pedidos del DT, ofertas recibidas, salidas (en venta y cedidos) y presupuestos. El presidente nunca ficha directo.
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
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
        <MarketStrip game={game} club={club} />
        <DirectiveSelector game={game} club={club} act={act} say={say} />
        <div className="stagger grid grid-cols-2 gap-2 [&>*]:flex [&>*>button]:w-full">
          <div>
            <JumpTile
              title="Pedidos del DT"
              value={proposals > 0 ? plural(proposals, 'pedido', 'pedidos') : 'Sin pedidos'}
              sub={proposals > 0 ? 'Aprobar o vetar' : 'Llegan en ventana'}
              tone={proposals > 0 ? 'warn' : undefined}
              badge={proposals}
              onClick={() => setSub(proposals > 0 ? 'proposals' : 'noProposals')}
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
            <JumpTile title="Salidas" value={`${listed} en venta`} sub={plural(loaned, 'cedido', 'cedidos')} onClick={() => setSub('listed')} />
          </div>
          <div>
            <JumpTile title="Presupuestos" value="Topes del DT" sub="y récords del club" onClick={() => setSub('budgets')} />
          </div>
        </div>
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
            El DT propone de 1 a 3 refuerzos al abrir cada ventana (semanas {WINDOWS}), según la directiva.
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
        <Screen title="Presupuestos y récords" onBack={back} backLabel="Mercado">
          <BudgetEditor key={`${club.transferBudget}:${club.wageBudget}`} club={club} act={act} say={say} />
          <RecordsCard club={club} />
        </Screen>
      )}
    </>
  );
}
