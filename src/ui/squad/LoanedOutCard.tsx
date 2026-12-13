import { PLAYERS, fmtWeekly, loansOut, weeklyWages, type Club, type Game, type Player } from '../../engine';
import { clubLabel } from '../clubLabel';
import { Card } from '../kit';
import { POS_LABEL } from './helpers';

/** Parte del sueldo que cubre el destino (partidas viejas sin el campo: la mitad de siempre). */
const coverOf = (p: Player): number => p.loanCover ?? PLAYERS.loanWageShare;

/** Fila de un cedido: OVR/potencial, destino, partidos/goles y lo que se sigue pagando por semana. */
export function LoanedOutRow({ game, p }: { game: Game; p: Player }) {
  const pct = Math.round(coverOf(p) * 100);
  return (
    <li className="flex min-h-[52px] min-w-0 items-center gap-2 border-b border-line/60 py-1.5 last:border-b-0">
      <span className="flex w-10 shrink-0 flex-col items-center rounded-md bg-bg py-1">
        <span className="font-display text-lg font-bold leading-none tabular-nums">{p.ovr}</span>
        <span className="mt-0.5 text-[10px] leading-none tabular-nums text-mute">pot {p.pot}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-ink">
          {p.name} <span className="font-normal tabular-nums text-mute">{p.age}</span>
        </div>
        <div className="truncate text-xs tabular-nums text-mute">
          {POS_LABEL[p.pos]} · {clubLabel(p.loanTo ? game.clubs[p.loanTo] : undefined, '—')} · {p.apps} PJ {p.goals} G
        </div>
      </div>
      <span className="flex shrink-0 flex-col items-end text-right">
        <span className="text-sm font-semibold tabular-nums text-ink">{fmtWeekly(p.wage * (1 - coverOf(p)))}</span>
        <span className="text-[11px] tabular-nums text-mute">cubren {pct} %</span>
      </span>
    </li>
  );
}

/** Jugadores cedidos a otros clubes: fuera del cupo del plantel, vuelven al cierre. */
export function LoanedOutCard({ game, club, title = 'Cedidos' }: { game: Game; club: Club; title?: string }) {
  const list = loansOut(club);
  if (list.length === 0) return null;
  // Ahorro: lo que cubren los destinos (el resto ya figura fila por fila y en la masa salarial del motor).
  const saving = list.reduce((s, p) => s + p.wage * coverOf(p), 0);
  const paying = weeklyWages(club) - weeklyWages({ ...club, loanedOut: [] });
  return (
    <Card title={`${title} · ${list.length}/${PLAYERS.maxLoansOut}`}>
      <ul>
        {list.map((p) => (
          <LoanedOutRow key={p.id} game={game} p={p} />
        ))}
      </ul>
      <div className="mt-2 flex min-w-0 items-baseline justify-between gap-2 border-t border-line pt-1.5 text-xs">
        <span className="text-mute">Ahorro semanal</span>
        <span className="font-semibold tabular-nums text-ok">+{fmtWeekly(saving)}</span>
      </div>
      {list.length > 1 && (
        <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
          <span className="text-mute">Seguís pagando</span>
          <span className="font-semibold tabular-nums text-ink">{fmtWeekly(paying)}</span>
        </div>
      )}
      <p className="mt-1 text-[11px] text-mute">Vuelven al cierre de la temporada; si el contrato vence, quedan libres. PJ y goles: con tu club.</p>
    </Card>
  );
}
