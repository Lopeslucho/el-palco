import { useState } from 'react';
import { PLAYERS, fmtDecimal, fmtMoney, getRotationInfo, isOversized, teamOvr, userClub, valueOf, weeklyWages, type Decision, type Player, type Pos } from '../../engine';
import { Empty, JumpRow, type TabProps } from '../kit';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { PlayerLine, type RowFlags } from '../squad/PlayerRow';
import { PlayerSheet } from '../squad/PlayerSheet';
import { POS_LABEL, POS_ORDER, clubMatches, contagionRisk, effectiveMap, moraleQual, toneBox, toneText } from '../squad/helpers';
import { METAL_TEXT, OVR_LEVEL_LABEL, PosDot, ovrLevel } from '../squad/chips';
import { DecisionFlow } from '../decisions/DecisionFlow';
import { ReadinessScreen } from '../squad/ReadinessScreen';
import { RotationScreen, rotationSummary } from '../squad/RotationScreen';

type RenewalDecision = Extract<Decision, { kind: 'renewal' }>;
type Filter = 'all' | Pos | 'alerts';

const alert = (p: Player): boolean => p.injury > 0 || (!p.loanFrom && (p.years <= 1 || p.underpaid));

type SortKey = 'pos' | 'age' | 'ovr' | 'wage';
interface Sort {
  key: SortKey;
  asc: boolean;
}
/** Primer toque de cada columna: Pos táctico (ARQ→DEL) y Edad ascendentes; OVR y Sueldo descendentes. */
const FIRST_ASC: Record<SortKey, boolean> = { pos: true, age: true, ovr: false, wage: false };

/** Orden del plantel: la columna elegida y, a igualdad, el OVR de mayor a menor (o el puesto táctico). */
function sorter(sort: Sort): (a: Player, b: Player) => number {
  const pos = (p: Player) => POS_ORDER.indexOf(p.pos);
  const dir = sort.asc ? 1 : -1;
  return (a, b) => {
    const main = sort.key === 'pos' ? pos(a) - pos(b) : sort.key === 'age' ? a.age - b.age : sort.key === 'ovr' ? a.ovr - b.ovr : a.wage - b.wage;
    if (main !== 0) return main * dir;
    if (sort.key === 'ovr') return pos(a) - pos(b) || a.age - b.age;
    return b.ovr - a.ovr || pos(a) - pos(b) || a.age - b.age;
  };
}

const FILTERS: { id: Filter; label: string; test: (p: Player) => boolean }[] = [
  { id: 'all', label: 'Todos', test: () => true },
  ...POS_ORDER.map((pos) => ({ id: pos as Filter, label: POS_LABEL[pos], test: (p: Player) => p.pos === pos })),
  { id: 'alerts', label: 'Alertas', test: alert },
];

/**
 * Pestaña Plantel (vista de lista, con scroll permitido): resumen de una línea, renovaciones pendientes, filtros y
 * filas de 5 datos. La ficha de cada jugador es una subpantalla fija.
 */
export function SquadTab({ game, act, say }: TabProps) {
  const club = userClub(game);
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [flow, setFlow] = useState(false);
  const [readiness, setReadiness] = useState(false);
  const [rotation, setRotation] = useState(false);
  const [sort, setSort] = useState<Sort>({ key: 'pos', asc: true });
  const tapSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: FIRST_ASC[key] }));

  const effs = effectiveMap(club);
  const matches = clubMatches(game, club);
  const flagsOf = (p: Player): RowFlags => {
    const e = effs.get(p.id);
    return {
      starter: e?.starter ?? false,
      eff: e?.eff ?? p.ovr,
      oversized: !p.loanFrom && isOversized(club, p),
      loanFromName: p.loanFrom ? (game.clubs[p.loanFrom]?.name ?? null) : null,
      value: valueOf(p, club),
      appsPct: matches > 0 ? Math.round((Math.min(p.apps, matches) / matches) * 100) : null,
    };
  };

  const renewals = game.decisions.filter((d): d is RenewalDecision => d.kind === 'renewal');
  const open = openId !== null ? (club.squad.find((p) => p.id === openId) ?? null) : null;
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!;
  const visible = club.squad.filter(active.test).sort(sorter(sort));
  const n = club.squad.length;
  const gk = club.squad.some((p) => p.pos === 'POR' && !p.loanFrom);
  const moral = moraleQual(club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, n));
  const risk = contagionRisk(club);
  const wages = weeklyWages(club);

  const xi = teamOvr(club);
  const level = ovrLevel(xi, club.tier);

  return (
    <>
      <div data-scroll="allowed" className="min-w-0 tabular-nums">
        <div className="surface mb-2 grid min-w-0 animate-enter grid-cols-[auto_minmax(0,1fr)_auto] items-center divide-x divide-line rounded-2xl py-2" aria-label="Resumen del plantel">
          <div className="min-w-0 px-3">
            <div className="label">OVR XI</div>
            <div className="font-display text-[22px] font-bold leading-none tabular-nums" style={{ color: METAL_TEXT[level] }} title={`XI: ${OVR_LEVEL_LABEL[level]}`}>
              {fmtDecimal(xi)}
            </div>
          </div>
          <div className="min-w-0 px-3">
            <div className="label">Moral</div>
            <div className={`truncate font-display text-[22px] font-bold leading-none ${risk ? 'text-bad' : toneText[moral.tone ?? 'none']}`}>{risk ? 'Contagio' : moral.label}</div>
          </div>
          <div className="min-w-0 px-3 text-right">
            <div className="label">Sueldos/sem</div>
            <div className={`font-display text-[22px] font-bold leading-none tabular-nums ${wages > club.wageBudget ? 'text-bad' : 'text-ink'}`}>{fmtMoney(wages)}</div>
          </div>
        </div>
        <div className="mb-2 space-y-2">
          <JumpRow title="Estado del equipo" sub="Nivel del plantel, moral, forma y qué mejorar" onClick={() => setReadiness(true)} />
          <JumpRow title="Descanso y rotación" sub={rotationSummary(getRotationInfo(game))} onClick={() => setRotation(true)} />
        </div>
        {(n < PLAYERS.minSquad || !gk) && (
          <p className={`mb-2 rounded-xl px-3 py-2 text-xs font-semibold text-bad ${toneBox.bad}`}>
            Plantel incompleto: {n}/{PLAYERS.minSquad}
            {gk ? '' : ' y sin arquero propio'}. Al cierre de la ventana se completa de emergencia.
          </p>
        )}
        {renewals.length > 0 && (
          <div className="mb-2">
            <JumpRow title="Renovaciones pendientes" sub="Resolver una por una" count={renewals.length} tone="warn" onClick={() => setFlow(true)} />
          </div>
        )}

        <div className="sticky -top-3 z-10 -mx-3 grid grid-cols-6 gap-1 bg-bg/90 px-3 py-1.5 backdrop-blur" role="group" aria-label="Filtrar plantel">
          {FILTERS.map((f) => {
            const on = f.id === filter;
            const count = f.id === 'alerts' ? club.squad.filter(alert).length : 0;
            const pos = f.id !== 'all' && f.id !== 'alerts' ? f.id : null;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                aria-label={count > 0 ? `${f.label}: ${count}` : f.label}
                onClick={() => setFilter(f.id)}
                className={`relative flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-full px-1 text-[11px] font-semibold ${
                  on ? 'bg-accent/15 text-accent ring-1 ring-inset ring-accent/55' : 'border border-line bg-card text-mute active:bg-raised'
                }`}
              >
                {pos && <PosDot pos={pos} />}
                <span className="truncate">{f.label}</span>
                {count > 0 && (
                  <span aria-hidden className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 animate-pop items-center justify-center rounded-full bg-warn px-1 text-[10px] font-bold leading-none text-bg tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sin gap: cada encabezado suma el ancho de su columna más el espacio que la precede en la fila. */}
        <div className="flex min-w-0 items-center px-[9px] text-[10px] font-semibold uppercase tracking-[0.08em]" role="group" aria-label="Ordenar plantel">
          <SortHead label="Pos" k="pos" sort={sort} onTap={tapSort} className="w-12 justify-start" />
          <SortHead label="Edad" lead="Jugador · " k="age" sort={sort} onTap={tapSort} className="min-w-0 flex-1 justify-start" />
          <SortHead label="OVR" k="ovr" sort={sort} onTap={tapSort} className="w-12 justify-center pl-2" />
          <span className="w-[18px] shrink-0" aria-hidden />
          <SortHead label="Sueldo" k="wage" sort={sort} onTap={tapSort} className="w-16 justify-end" />
        </div>
        {/* Cada fila va envuelta: la aparición escalonada anima el envoltorio y el botón conserva su efecto al tocarlo. */}
        <div key={filter} className="surface stagger mb-3 divide-y divide-line/50 overflow-hidden rounded-2xl">
          {visible.length === 0 ? (
            <div className="px-3">
              <Empty>{filter === 'alerts' ? 'Nadie lesionado, con contrato por vencer ni mal pago.' : 'Sin jugadores en el puesto.'}</Empty>
            </div>
          ) : (
            visible.map((p) => (
              <div key={p.id} className="min-w-0">
                <PlayerLine p={p} flags={flagsOf(p)} tier={club.tier} onOpen={() => setOpenId(p.id)} />
              </div>
            ))
          )}
        </div>

        <LoanedOutCard game={game} club={club} />
      </div>

      {open && (
        <PlayerSheet
          key={open.id}
          game={game}
          club={club}
          p={open}
          flags={flagsOf(open)}
          renewal={renewals.find((d) => d.playerId === open.id) ?? null}
          act={act}
          say={say}
          onClose={() => setOpenId(null)}
        />
      )}
      {readiness && <ReadinessScreen game={game} onBack={() => setReadiness(false)} />}
      {rotation && <RotationScreen game={game} act={act} say={say} onBack={() => setRotation(false)} />}
      {flow && <DecisionFlow game={game} act={act} say={say} onClose={() => setFlow(false)} kinds={new Set(['renewal'])} label="Renovación" backLabel="Plantel" />}
    </>
  );
}

/** Encabezado que ordena (44 px de alto): la flecha aparece solo en la columna activa. */
function SortHead({
  label,
  lead,
  k,
  sort,
  onTap,
  className,
}: {
  label: string;
  /** Prefijo que solo se ve desde 360 px ("Jugador · "). */
  lead?: string;
  k: SortKey;
  sort: Sort;
  onTap: (k: SortKey) => void;
  className: string;
}) {
  const on = sort.key === k;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Ordenar por ${lead ?? ''}${label}${on ? (sort.asc ? ', ascendente' : ', descendente') : ''}`}
      onClick={() => onTap(k)}
      className={`flex min-h-[44px] shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg uppercase active:bg-white/5 ${on ? 'text-ink' : 'text-dim'} ${className}`}
    >
      <span className="min-w-0 truncate">
        {lead && <span className="max-[359px]:hidden">{lead}</span>}
        {label}
      </span>
      {on && (
        <span key={sort.asc ? 'asc' : 'desc'} aria-hidden className="animate-pop text-accent">
          {sort.asc ? '↑' : '↓'}
        </span>
      )}
    </button>
  );
}
