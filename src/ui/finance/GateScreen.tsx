/**
 * «Taquilla por partido» (Bloque 5 · Fase 2): los partidos de local de la temporada con su público, los hinchas que
 * quedaron afuera y la taquilla de cada uno (`getGateLines`, más reciente primero). Subpantalla de lista: es una de las
 * vistas que pueden desplazarse. 4 columnas como máximo (rival, público, afuera, taquilla); con la lista vacía o en
 * partidas viejas (sin `gate`) muestra un aviso en vez de romperse.
 */
import { CALENDAR, getGateLines, type Comp, type Game, type GateLine } from '../../engine';
import { Screen } from '../kit';
import { clubLabel } from '../clubLabel';
import { fmtExact, num } from './format';

const COMP_TAG: Record<Comp, string> = { Liga: 'Liga', Copa: 'Copa', Playoff: 'Play-off', Continental: 'Continental' };

const weekTag = (g: Pick<GateLine, 'week' | 'comp'>): string => {
  if (g.comp === 'Liga') return `Fecha ${g.week - CALENDAR.leagueStart + 1}`;
  return `Sem ${g.week} · ${COMP_TAG[g.comp]}`;
};

/** Lista de la taquilla de cada partido de local (presentacional: recibe las líneas del selector). */
export function GateList({ lines, nameOf }: { lines: readonly GateLine[]; nameOf: (id: string) => string }) {
  if (lines.length === 0)
    return <p className="surface rounded-2xl px-3.5 py-3 text-sm text-mute">Todavía no jugaste de local esta temporada: cuando lo hagas vas a ver acá la taquilla de cada partido.</p>;
  return (
    <div data-gate-list className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_3.25rem_4.75rem] gap-x-2 px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-mute min-[360px]:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_5rem]">
        <span>Rival</span>
        <span className="text-right">Público</span>
        <span className="text-right">Afuera</span>
        <span className="text-right">Taquilla</span>
      </div>
      <ul className="space-y-1">
        {lines.map((l, i) => (
          <li
            key={`${l.week}-${l.rivalId}-${i}`}
            className="surface grid min-h-[48px] grid-cols-[minmax(0,1fr)_4.25rem_3.25rem_4.75rem] items-center gap-x-2 rounded-xl px-3 py-1.5 tabular-nums min-[360px]:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_5rem]"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight text-ink">{nameOf(l.rivalId)}</span>
              <span className="block truncate text-[11px] leading-tight text-mute">{weekTag(l)}</span>
            </span>
            <span className="text-right">
              <span className="block text-sm font-semibold leading-tight text-ink">{num(l.attendance)}</span>
              <span className="block text-[11px] leading-tight text-mute">de {num(l.capacity)}</span>
            </span>
            <span className={`text-right text-sm font-semibold leading-tight ${l.turnedAway > 0 ? 'text-warn' : 'text-dim'}`}>{l.turnedAway > 0 ? num(l.turnedAway) : '—'}</span>
            <span className="text-right font-display text-base font-bold leading-tight text-ok">{fmtExact(l.gate)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GateScreen({ game, onBack, backLabel = 'Taquilla' }: { game: Game; onBack: () => void; backLabel?: string }) {
  const lines = getGateLines(game);
  return (
    <Screen title="Taquilla por partido" backLabel={backLabel} onBack={onBack} scroll>
      <GateList lines={lines} nameOf={(id) => clubLabel(game.clubs[id], id)} />
    </Screen>
  );
}
