import { useState } from 'react';
import { PLAYERS, fmtMoney, isOversized, teamOvr, userClub, valueOf, weeklyWages, type Decision, type Player, type Pos } from '../../engine';
import { Empty, JumpRow, type TabProps } from '../kit';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { PlayerLine, type RowFlags } from '../squad/PlayerRow';
import { PlayerSheet } from '../squad/PlayerSheet';
import { POS_LABEL, POS_ORDER, clubMatches, contagionRisk, effectiveMap, moraleQual, toneText } from '../squad/helpers';
import { DecisionFlow } from '../decisions/DecisionFlow';

type RenewalDecision = Extract<Decision, { kind: 'renewal' }>;
type Filter = 'all' | Pos | 'alerts';

const alert = (p: Player): boolean => !p.loanFrom && (p.years <= 1 || p.underpaid);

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

  return (
    <div data-scroll="allowed" className="min-w-0 tabular-nums">
      <div className="mb-2 flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2 text-xs min-[360px]:text-sm" aria-label="Resumen del plantel">
        <span className="shrink-0">
          <span className="text-[#A1A1AA]">XI </span>
          <b>{teamOvr(club).toFixed(1)}</b>
        </span>
        <span className="min-w-0 truncate">
          <span className="text-[#A1A1AA]">Moral </span>
          <b className={risk ? 'text-[#EF4444]' : toneText[moral.tone ?? 'none']}>{risk ? 'contagio' : moral.label.toLowerCase()}</b>
        </span>
        <span className="shrink-0">
          <span className="text-[#A1A1AA]">Sueldos </span>
          <b className={wages > club.wageBudget ? 'text-[#EF4444]' : ''}>{fmtMoney(wages)}</b>
          <span className="text-[#A1A1AA]">/sem</span>
        </span>
      </div>
      {(n < PLAYERS.minSquad || !gk) && (
        <p className="mb-2 rounded-lg bg-[#EF4444]/15 px-3 py-1.5 text-xs text-[#EF4444]">
          Plantel incompleto: {n}/{PLAYERS.minSquad}
          {gk ? '' : ' y sin arquero propio'}. Al cierre de la ventana se completa de emergencia.
        </p>
      )}
      {renewals.length > 0 && (
        <div className="mb-2">
          <JumpRow title="Renovaciones pendientes" sub="Resolver una por una" count={renewals.length} tone="warn" onClick={() => setFlow(true)} />
        </div>
      )}

      <div className="sticky -top-3 z-10 -mx-3 mb-1 grid grid-cols-6 gap-1 bg-[#121212] px-3 py-1.5" role="group" aria-label="Filtrar plantel">
        {FILTERS.map((f) => {
          const on = f.id === filter;
          const count = f.id === 'alerts' ? club.squad.filter(alert).length : 0;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f.id)}
              className={`relative min-h-[44px] min-w-0 rounded-full px-1 text-[11px] font-semibold ${on ? 'bg-[#F5F5F7] text-[#121212]' : 'border border-[#2C2C2E] bg-[#1C1C1E] text-[#A1A1AA]'}`}
            >
              <span className="block truncate">{f.label}</span>
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#F59E0B]" aria-label={`${count} con alerta`} />}
            </button>
          );
        })}
      </div>

      {/* Sin gap: cada encabezado suma el ancho de su columna más el espacio que la precede en la fila. */}
      <div className="flex min-w-0 items-center px-[13px] text-[10px] font-semibold uppercase" role="group" aria-label="Ordenar plantel">
        <SortHead label="Pos" k="pos" sort={sort} onTap={tapSort} className="w-11 justify-start" />
        <SortHead label="Edad" lead="Jugador · " k="age" sort={sort} onTap={tapSort} className="min-w-0 flex-1 justify-start" />
        <SortHead label="OVR" k="ovr" sort={sort} onTap={tapSort} className="w-12 justify-end" />
        <span className="w-[18px] shrink-0" aria-hidden />
        <SortHead label="Sueldo" k="wage" sort={sort} onTap={tapSort} className="w-[68px] justify-end" />
      </div>
      <div className="mb-3 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-2">
        {visible.length === 0 ? (
          <Empty>{filter === 'alerts' ? 'Nadie con contrato por vencer ni mal pago.' : 'Sin jugadores en el puesto.'}</Empty>
        ) : (
          visible.map((p) => <PlayerLine key={p.id} p={p} flags={flagsOf(p)} onOpen={() => setOpenId(p.id)} />)
        )}
      </div>

      <LoanedOutCard game={game} club={club} />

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
      {flow && <DecisionFlow game={game} act={act} say={say} onClose={() => setFlow(false)} kinds={new Set(['renewal'])} label="Renovación" backLabel="Plantel" />}
    </div>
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
      className={`flex min-h-[44px] shrink-0 items-center gap-0.5 whitespace-nowrap uppercase active:bg-white/10 ${on ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'} ${className}`}
    >
      <span className="min-w-0 truncate">
        {lead && <span className="max-[359px]:hidden">{lead}</span>}
        {label}
      </span>
      {on && <span aria-hidden>{sort.asc ? '↑' : '↓'}</span>}
    </button>
  );
}
