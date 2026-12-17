import { PLAYERS, TIERS, activeWindowBudget, ffpTransferRoom, getMercadoStatus, fmtMoney, fmtWeekly, getFfpStatus, loanOutCount, loansInCount, wageRoom, type Club, type Game } from '../../engine';
import { Stat } from '../kit';
import { plural } from '../squad/helpers';
import { windowStatus } from './window';

/**
 * Franja superior del Mercado: estado de la ventana (con punto), cupos de cesiones, lo que queda del presupuesto
 * de la ventana (con aviso FFP) y margen salarial. La caja no se repite: ya está en la barra superior.
 */
export function MarketStrip({ game, club }: { game: Game; club: Club }) {
  const w = windowStatus(game.week);
  const room = wageRoom(club);
  const restricted = getFfpStatus(game).transferRestrictionActive;
  const ffpRoom = ffpTransferRoom(game, club);
  const loansIn = club.squad.filter((p) => p.loanFrom).length;
  const pendingIn = loansInCount(game, club) - loansIn;
  const out = loanOutCount(club);
  const status = w.open
    ? w.weeks === 0
      ? 'cierra esta semana'
      : `cierra en ${plural(w.weeks + 1, 'semana', 'semanas')}`
    : w.window
      ? `abre la semana ${w.window[0]}`
      : 'abre la semana 1';
  const paid = TIERS[club.tier].paidTransfers;
  const wb = activeWindowBudget(game, club);
  const mv = getMercadoStatus(game);
  const paidFrom = ([6, 5, 4, 3, 2, 1] as const).find((t) => TIERS[t].paidTransfers) ?? 4;
  return (
    <section className="surface min-w-0 animate-enter-up rounded-2xl p-3" aria-label="Resumen del mercado">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${w.open ? 'bg-ok ring-[3px] ring-ok/20' : 'bg-dim ring-[3px] ring-dim/20'}`} />
          <div className="min-w-0">
            <div className={`truncate font-display text-base font-bold uppercase leading-tight tracking-wide ${w.open ? 'text-ink' : 'text-mute'}`}>
              {w.open ? 'Ventana abierta' : 'Ventana cerrada'}
            </div>
            <div className="truncate text-[11px] leading-tight text-mute">{status}</div>
          </div>
        </div>
        <div className="shrink-0 text-right" aria-label={`Cesiones: entrantes ${loansIn} de ${PLAYERS.maxLoansIn}, salientes ${out} de ${PLAYERS.maxLoansOut}`}>
          <div className="label">Cesiones</div>
          <div className="text-xs tabular-nums text-mute">
            Ent.{' '}
            <b className={loansIn >= PLAYERS.maxLoansIn ? 'text-warn' : 'text-ink'}>
              {loansIn}/{PLAYERS.maxLoansIn}
            </b>
            {pendingIn > 0 ? `+${pendingIn}` : ''} · Sal.{' '}
            <b className={out >= PLAYERS.maxLoansOut ? 'text-warn' : 'text-ink'}>
              {out}/{PLAYERS.maxLoansOut}
            </b>
          </div>
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {paid ? (
          <Stat
            label="Restante ventana"
            value={wb ? fmtMoney(club.transferBudget) : '—'}
            sub={restricted ? 'sanción FFP' : wb ? `presupuesto ${wb.tier}${wb.chosen ? '' : ' (estándar)'}` : 'se elige al abrir'}
            tone={restricted ? 'bad' : undefined}
          />
        ) : (
          // Sin traspasos pagos el techo es £0 siempre: lo que cuenta es el escalón y cuántos refuerzos pide el DT.
          <Stat
            label="Presupuesto"
            value={wb ? wb.tier : '—'}
            sub={wb ? `pedidos toda la ventana${wb.chosen ? '' : ' (estándar)'}` : 'se elige al abrir'}
          />
        )}
        <Stat label="Margen salarial" value={fmtWeekly(room)} sub={`tope ${fmtMoney(club.wageBudget)}/sem`} tone={room <= 0 ? 'bad' : undefined} />
      </div>
      {mv.open && (
        <div className="mt-2 flex min-w-0 items-center justify-between gap-2 text-[11px] leading-tight text-mute" aria-label="Mercado vivo">
          <span className="min-w-0 truncate">
            Tanda <b className="text-ink">{Math.min(mv.tanda, mv.totalTandas)}/{mv.totalTandas}</b> · Pedidos <b className="text-ink">{mv.pendingRequests}</b>
          </span>
          <span className="shrink-0">
            Titulares vendidos <b className={mv.startersSold >= mv.maxStartersSold ? 'text-warn' : 'text-ink'}>{mv.startersSold}/{mv.maxStartersSold}</b>
          </span>
        </div>
      )}
      {restricted ? (
        <p className="mt-2 text-xs leading-snug text-bad">FFP: gasto neto en traspasos y primas &lt;= £0 esta temporada (margen {fmtMoney(ffpRoom)}).</p>
      ) : (
        !paid && (
          <p className="mt-2 text-xs leading-snug text-info">
            Sin traspasos pagos: libres, cantera y cesiones. Se pagan desde {TIERS[paidFrom].code}.
          </p>
        )
      )}
    </section>
  );
}
