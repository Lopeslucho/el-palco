import { PLAYERS, TIERS, activeWindowBudget, ffpTransferRoom, fmtMoney, fmtWeekly, getFfpStatus, loanOutCount, loansInCount, wageRoom, type Club, type Game } from '../../engine';
import { Pill, Stat } from '../kit';
import { plural } from '../squad/helpers';
import { windowStatus } from './window';

/** Franja superior del Mercado: lo que queda del presupuesto de la ventana (con aviso FFP), margen salarial, ventana y cupos de cesiones. */
export function MarketStrip({ game, club }: { game: Game; club: Club }) {
  const w = windowStatus(game.week);
  const room = wageRoom(club);
  const restricted = getFfpStatus(game).transferRestrictionActive;
  const ffpRoom = ffpTransferRoom(game, club);
  const loansIn = club.squad.filter((p) => p.loanFrom).length;
  const pendingIn = loansInCount(game, club) - loansIn;
  const status = w.open
    ? w.weeks === 0
      ? 'cierra esta sem.'
      : `cierra en ${plural(w.weeks + 1, 'sem.', 'sem.')}`
    : w.window
      ? `abre la sem. ${w.window[0]}`
      : 'abre la sem. 1';
  const paid = TIERS[club.tier].paidTransfers;
  const wb = activeWindowBudget(game, club);
  const paidFrom = ([6, 5, 4, 3, 2, 1] as const).find((t) => TIERS[t].paidTransfers) ?? 4;
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2" aria-label="Resumen del mercado">
      <div className="grid grid-cols-2 gap-1.5">
        <Stat
          label="Restante de la ventana"
          value={wb ? fmtMoney(club.transferBudget) : '—'}
          sub={restricted ? `FFP: gasto neto <= £0 · tope ${fmtMoney(ffpRoom)}` : wb ? `presupuesto ${wb.tier}${wb.chosen ? '' : ' (estándar)'}` : 'se elige al abrir la ventana'}
          tone={restricted ? 'bad' : undefined}
        />
        <Stat label="Margen salarial" value={fmtWeekly(room)} sub={`tope ${fmtMoney(club.wageBudget)}/sem`} tone={room <= 0 ? 'bad' : undefined} />
      </div>
      <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 px-1 text-xs">
        <span className="flex min-w-0 items-center gap-1.5">
          <Pill tone={w.open ? 'good' : 'neutral'}>{w.open ? 'Abierta' : 'Cerrada'}</Pill>
          <span className="min-w-0 truncate text-[#A1A1AA]">ventana · {status}</span>
        </span>
        <span className="shrink-0 tabular-nums text-[#A1A1AA]">
          Ent.{' '}
          <b className={loansIn >= PLAYERS.maxLoansIn ? 'text-[#F59E0B]' : 'text-[#F5F5F7]'}>
            {loansIn}/{PLAYERS.maxLoansIn}
          </b>
          {pendingIn > 0 ? `+${pendingIn}` : ''} · Sal.{' '}
          <b className={loanOutCount(club) >= PLAYERS.maxLoansOut ? 'text-[#F59E0B]' : 'text-[#F5F5F7]'}>
            {loanOutCount(club)}/{PLAYERS.maxLoansOut}
          </b>
        </span>
      </div>
      {!paid && <p className="mt-1 truncate px-1 text-xs text-[#38BDF8]">Sin traspasos pagos: libres, cantera y cesiones. Se pagan desde {TIERS[paidFrom].code}.</p>}
    </section>
  );
}
