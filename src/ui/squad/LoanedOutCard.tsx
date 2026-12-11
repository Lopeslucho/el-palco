import { PLAYERS, fmtWeekly, loansOut, weeklyWages, type Club, type Game, type Player } from '../../engine';
import { Card } from '../kit';
import { POS_LABEL } from './helpers';

/** Fila de un juvenil cedido: OVR/potencial, destino y partidos/goles. */
export function LoanedOutRow({ game, p }: { game: Game; p: Player }) {
  return (
    <li className="flex min-h-[52px] min-w-0 items-center gap-2 border-b border-[#2C2C2E]/60 py-1.5 last:border-b-0">
      <span className="flex w-10 shrink-0 flex-col items-center rounded-md bg-[#121212] py-1">
        <span className="font-display text-lg font-bold leading-none tabular-nums">{p.ovr}</span>
        <span className="mt-0.5 text-[10px] leading-none tabular-nums text-[#A1A1AA]">pot {p.pot}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-[#F5F5F7]">
          {p.name} <span className="font-normal tabular-nums text-[#A1A1AA]">{p.age}</span>
        </div>
        <div className="truncate text-xs text-[#A1A1AA]">
          {POS_LABEL[p.pos]} · en {(p.loanTo && game.clubs[p.loanTo]?.name) || '—'}
        </div>
      </div>
      <span className="shrink-0 text-right text-xs tabular-nums text-[#A1A1AA]">
        {p.apps} PJ · {p.goals} G
      </span>
    </li>
  );
}

/** Juveniles cedidos a otros clubes: fuera del cupo del plantel, vuelven al cierre. */
export function LoanedOutCard({ game, club, title = 'Juveniles cedidos' }: { game: Game; club: Club; title?: string }) {
  const list = loansOut(club);
  if (list.length === 0) return null;
  // Lo que se sigue pagando por ellos: diferencia exacta de la masa salarial del motor.
  const stillPaying = weeklyWages(club) - weeklyWages({ ...club, loanedOut: [] });
  return (
    <Card title={`${title} · ${list.length}/${PLAYERS.maxLoansOut}`}>
      <ul>
        {list.map((p) => (
          <LoanedOutRow key={p.id} game={game} p={p} />
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-[#A1A1AA]">
        Vuelven al cierre de la temporada. Seguís pagando el {Math.round((1 - PLAYERS.loanWageShare) * 100)} % de sus sueldos:{' '}
        <span className="tabular-nums">{fmtWeekly(stillPaying)}</span>. PJ y goles: con tu club en la temporada.
      </p>
    </Card>
  );
}
