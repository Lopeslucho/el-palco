/**
 * «Taquilla por partido» (Bloque 5 · Fase 2): los partidos de local de la temporada con su público, los hinchas que
 * quedaron afuera y la taquilla de cada uno (`getGateLines`, más reciente primero). Subpantalla de lista: es una de las
 * vistas que pueden desplazarse. Cada partido ocupa una fila de dos renglones (rival y taquilla; fecha, público y los que
 * quedaron afuera): nunca más de 5 columnas. Con la lista vacía o en partidas viejas muestra un aviso en vez de romperse.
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
    <ul data-gate-list className="min-w-0 space-y-1.5">
      {lines.map((l, i) => (
        <li key={`${l.week}-${l.rivalId}-${i}`} className="surface min-h-[52px] min-w-0 rounded-xl px-3 py-1.5 tabular-nums">
          <span className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-semibold leading-tight text-ink">{nameOf(l.rivalId)}</span>
            <span className="shrink-0 font-display text-base font-bold leading-tight text-ok">{fmtExact(l.gate)}</span>
          </span>
          <span className="flex min-w-0 items-baseline justify-between gap-2 text-xs leading-snug">
            <span className="min-w-0 truncate text-mute">
              {weekTag(l)} · {num(l.attendance)} de {num(l.capacity)}
            </span>
            {l.turnedAway > 0 && <span className="shrink-0 font-semibold text-warn">{num(l.turnedAway)} afuera</span>}
          </span>
        </li>
      ))}
    </ul>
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
