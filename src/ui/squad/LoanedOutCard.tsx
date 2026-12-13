import { PLAYERS, fmtWeekly, loansOut, weeklyWages, type Club, type Game, type Player } from '../../engine';
import { clubLabel } from '../clubLabel';
import { Card } from '../kit';
import { OvrBadge, PosChip } from './chips';

/** Parte del sueldo que cubre el destino (partidas viejas sin el campo: la mitad de siempre). */
const coverOf = (p: Player): number => p.loanCover ?? PLAYERS.loanWageShare;

/** Fila de un cedido: OVR/potencial, destino, partidos/goles y lo que se sigue pagando por semana. */
export function LoanedOutRow({ game, p }: { game: Game; p: Player }) {
  const pct = Math.round(coverOf(p) * 100);
  const tier = game.clubs[game.userId]?.tier ?? 6;
  return (
    <li className="flex min-h-[56px] min-w-0 items-center gap-2.5 border-b border-line/50 py-2 last:border-b-0">
      <OvrBadge ovr={p.ovr} tier={tier} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <PosChip pos={p.pos} starter={false} size="sm" />
          <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
          <span className="shrink-0 text-xs tabular-nums text-dim">{p.age}</span>
        </div>
        <div className="mt-0.5 truncate text-xs tabular-nums text-mute">
          en {clubLabel(p.loanTo ? game.clubs[p.loanTo] : undefined, '—')} · {p.apps} PJ · {p.goals} G
        </div>
      </div>
      <span className="flex shrink-0 flex-col items-end text-right">
        <span className="font-display text-base font-bold tabular-nums text-ink">{fmtWeekly(p.wage * (1 - coverOf(p)))}</span>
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
      <div className="mt-1 flex min-w-0 items-baseline justify-between gap-2 border-t border-line pt-2 text-xs">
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
