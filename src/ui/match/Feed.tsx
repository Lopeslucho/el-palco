import { useMemo } from 'react';
import { tint } from '../kit';
import { clockLabel, scoreAt, type LiveGame } from './liveModel';
import { scorerName } from './Scoreboard';
import { lift, pairColors } from './teamColors';

interface GoalItem {
  kind: 'goal';
  key: string;
  minute: number;
  who: string;
  team: string;
  mine: boolean;
  color: string;
  /** Marcador después del gol (local–visitante). */
  score: string;
}

interface InjuryItem {
  kind: 'injury';
  key: string;
  minute: number;
  who: string;
  team: string;
  mine: boolean;
}

type Item = GoalItem | InjuryItem;

/** Eventos de todos los partidos de la semana, en orden cronológico, con el marcador parcial de cada gol. */
function feedItems(games: LiveGame[], multi: boolean): Item[] {
  const all: Item[] = [];
  for (const lg of games) {
    const colors = pairColors(lg.home, lg.away);
    const prefix = multi ? `${lg.tag} · ` : '';
    let h = 0;
    let a = 0;
    const events = (lg.events ?? []).map((e, i) => ({ e, i })).sort((x, y) => x.e.minute - y.e.minute || x.i - y.i);
    for (const { e, i } of events) {
      const key = `${lg.key}-${i}`;
      const mine = e.side === lg.userSide;
      if (e.type === 'injury') {
        all.push({ kind: 'injury', key, minute: e.minute, who: e.playerName, team: `${prefix}${lg[e.side].name}`, mine });
        continue;
      }
      if (e.side === 'home') h++;
      else a++;
      all.push({
        kind: 'goal',
        key,
        minute: e.minute,
        who: scorerName(lg, e),
        team: `${prefix}${e.type === 'own_goal' ? `a favor de ${lg[e.side].name}` : lg[e.side].name}`,
        mine,
        color: lift(e.side === 'home' ? colors[0] : colors[1]),
        score: `${h}–${a}`,
      });
    }
  }
  return all.sort((x, y) => x.minute - y.minute);
}

/** Separador de una línea (arranque, entretiempo, final). */
function Divider({ children }: { children: string }) {
  return (
    <li className="flex min-h-[28px] items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span className="shrink-0 tabular-nums">{children}</span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </li>
  );
}

function GoalRow({ it }: { it: GoalItem }) {
  return (
    <li
      className="relative flex min-h-[48px] min-w-0 items-center gap-2 overflow-hidden rounded-xl py-1.5 pl-3 pr-2.5"
      style={{ backgroundImage: `linear-gradient(90deg, ${tint(it.color, 0.24)}, ${tint(it.color, 0.04)} 75%)` }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: it.color }} />
      <span className="w-10 shrink-0 font-display text-lg font-bold leading-none tabular-nums text-ink">{clockLabel(it.minute)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={`shrink-0 rounded px-1.5 py-px font-display text-xs font-extrabold uppercase tracking-wider ${it.mine ? 'bg-ok/20 text-ok' : 'bg-bad/20 text-bad'}`}
          >
            {it.mine ? '¡Gol!' : 'Gol'}
          </span>
          <span className="min-w-0 truncate text-sm font-semibold text-ink">{it.who}</span>
        </span>
        <span className="block truncate text-[11px] text-mute">{it.team}</span>
      </span>
      <span className="shrink-0 font-display text-xl font-bold leading-none tabular-nums text-ink">{it.score}</span>
    </li>
  );
}

function InjuryRow({ it }: { it: InjuryItem }) {
  return (
    <li className="flex min-h-[40px] min-w-0 items-center gap-2 px-3">
      <span className="w-10 shrink-0 font-display text-base font-semibold leading-none tabular-nums text-mute">{clockLabel(it.minute)}</span>
      <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-extrabold leading-none ${it.mine ? 'bg-warn/20 text-warn' : 'bg-raised text-mute'}`}
      >
        +
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-semibold ${it.mine ? 'text-warn' : 'text-ink'}`}>Lesión de {it.who}</span>
        <span className="block truncate text-[11px] text-mute">{it.team}</span>
      </span>
    </li>
  );
}

/** Definición por penales (al final del relato, arriba de todo): quién ganó la tanda y su resultado. */
function PensRow({ lg, multi }: { lg: LiveGame; multi: boolean }) {
  if (!lg.pens) return null;
  const won = lg.winner === lg.userSide;
  return (
    <li className="flex min-h-[48px] min-w-0 items-center gap-2 rounded-xl bg-raised/70 py-1.5 pl-3 pr-2.5 ring-1 ring-inset ring-line">
      <span className="w-10 shrink-0 font-display text-base font-bold uppercase leading-none text-mute">Pen.</span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={`shrink-0 rounded px-1.5 py-px font-display text-xs font-extrabold uppercase tracking-wider ${won ? 'bg-ok/20 text-ok' : 'bg-bad/20 text-bad'}`}
          >
            {won ? 'Ganamos' : 'Perdimos'}
          </span>
          <span className="min-w-0 truncate text-sm font-semibold text-ink">por penales</span>
        </span>
        <span className="block truncate text-[11px] text-mute">{multi ? lg.short : lg.title}</span>
      </span>
      <span className="shrink-0 font-display text-xl font-bold leading-none tabular-nums text-ink">
        {lg.pens.home}–{lg.pens.away}
      </span>
    </li>
  );
}

/**
 * Relato del partido: lo más reciente arriba. Cada evento nuevo entra deslizándose (clase `stagger`);
 * al abrir el relato ya terminado, los eventos aparecen escalonados. Solo se desplaza la lista interna.
 */
export function Feed({ games, minute, done, multi }: { games: LiveGame[]; minute: number; done: boolean; multi: boolean }) {
  const items = useMemo(() => feedItems(games, multi), [games, multi]);
  const upTo = items.filter((it) => it.minute <= minute);
  const firstSecondHalf = upTo.findIndex((it) => it.minute > 45);
  const firstHalf = firstSecondHalf < 0 ? upTo : upTo.slice(0, firstSecondHalf);
  const secondHalf = firstSecondHalf < 0 ? [] : upTo.slice(firstSecondHalf);
  const single = games.length === 1 ? games[0] : undefined;
  const scoreLine = (m: number, end: boolean) => {
    if (!single || (!single.events && !end)) return '';
    const [h, a] = scoreAt(single, m, end);
    return ` · ${h}–${a}`;
  };
  const row = (it: Item) => (it.kind === 'goal' ? <GoalRow key={it.key} it={it} /> : <InjuryRow key={it.key} it={it} />);

  return (
    <section className="surface flex h-full min-w-0 flex-col rounded-2xl p-2" aria-label="Relato del partido">
      <ol data-scroll-body="list" className="stagger min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden">
        {done && <Divider key="end">{`Final${scoreLine(minute, true)}`}</Divider>}
        {done && games.filter((g) => g.pens).map((g) => <PensRow key={`pens-${g.key}`} lg={g} multi={multi} />)}
        {[...secondHalf].reverse().map(row)}
        {minute > 45 && <Divider key="ht">{`Entretiempo${scoreLine(45, false)}`}</Divider>}
        {[...firstHalf].reverse().map(row)}
        <Divider key="start">Arranca el partido</Divider>
      </ol>
    </section>
  );
}
