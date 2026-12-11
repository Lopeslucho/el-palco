import { PLAYERS, ffpTransferRoom, fmtMoney, fmtWeekly, getFfpStatus, loanOutCount, loansInCount, wageRoom, type Club, type Game } from '../../engine';
import { Pill, Stat } from '../kit';
import { plural, toneBox } from '../squad/helpers';
import { windowStatus } from './window';

/** Franja superior del Mercado: presupuesto de fichajes, margen salarial, ventana y cupos de cesiones. */
export function MarketStrip({ game, club }: { game: Game; club: Club }) {
  const w = windowStatus(game.week);
  const room = wageRoom(club);
  const restricted = getFfpStatus(game).transferRestrictionActive;
  const ffpRoom = ffpTransferRoom(game, club);
  const loansIn = club.squad.filter((p) => p.loanFrom).length;
  const pendingIn = loansInCount(game, club) - loansIn;
  const status = w.open
    ? w.weeks === 0
      ? `cierra al terminar esta semana (${w.window?.[1]})`
      : `cierra al terminar la semana ${w.window?.[1]} (${plural(w.weeks + 1, 'semana', 'semanas')})`
    : w.window
      ? `abre en la semana ${w.window[0]} (faltan ${plural(w.weeks, 'semana', 'semanas')})`
      : 'abre en la pretemporada de la próxima temporada (semana 1)';
  return (
    <section className="mb-3 min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2" aria-label="Resumen del mercado">
      <div className="grid grid-cols-2 gap-1.5">
        <Stat
          label="Presupuesto de fichajes"
          value={fmtMoney(club.transferBudget)}
          sub={restricted ? `FFP: tope ${fmtMoney(ffpRoom)}` : `caja ${fmtMoney(club.balance)}`}
          tone={restricted ? 'bad' : undefined}
        />
        <Stat label="Margen salarial" value={fmtWeekly(room)} sub={`tope ${fmtMoney(club.wageBudget)}/sem`} tone={room <= 0 ? 'bad' : undefined} />
      </div>
      {restricted && (
        <p className={`mt-1.5 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.bad}`}>
          <b className="text-[#EF4444]">Restricción FFP:</b> gasto neto en traspasos y primas &lt;= £0 esta temporada. Margen para fichar hoy:{' '}
          <b className="tabular-nums">{fmtMoney(ffpRoom)}</b> (vender suma margen).
        </p>
      )}
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs">
        <Pill tone={w.open ? 'good' : 'neutral'}>{w.open ? (w.summer ? 'Ventana abierta · verano' : 'Ventana abierta · invierno') : 'Ventana cerrada'}</Pill>
        <span className="min-w-0 text-[#A1A1AA]">{status}</span>
      </div>
      <div className="mt-1 px-1 text-xs tabular-nums text-[#A1A1AA]">
        Cesiones entrantes{' '}
        <b className={loansIn >= PLAYERS.maxLoansIn ? 'text-[#F59E0B]' : 'text-[#F5F5F7]'}>
          {loansIn}/{PLAYERS.maxLoansIn}
        </b>
        {pendingIn > 0 ? ` (+${pendingIn} en pedidos)` : ''} · Salientes{' '}
        <b className={loanOutCount(club) >= PLAYERS.maxLoansOut ? 'text-[#F59E0B]' : 'text-[#F5F5F7]'}>
          {loanOutCount(club)}/{PLAYERS.maxLoansOut}
        </b>
      </div>
    </section>
  );
}
