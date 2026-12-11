import { useState } from 'react';
import { CALENDAR, isOversized, userClub, valueOf, type Decision, type Player, type Pos } from '../../engine';
import { DecisionCard } from '../decisions/DecisionCard';
import { Btn, Card, Empty, type TabProps } from '../kit';
import { LoanedOutCard } from '../squad/LoanedOutCard';
import { PlayerRow, type RowFlags } from '../squad/PlayerRow';
import { PlayerSheet } from '../squad/PlayerSheet';
import { SquadHeader } from '../squad/SquadHeader';
import { POS_GROUP, POS_LABEL, POS_ORDER, WINDOWS_LABEL, clubMatches, effectiveMap } from '../squad/helpers';

type RenewalDecision = Extract<Decision, { kind: 'renewal' }>;
type Filter = 'all' | Pos | 'expiring' | 'underpaid';

const FILTERS: { id: Filter; label: string; test: (p: Player) => boolean }[] = [
  { id: 'all', label: 'Todos', test: () => true },
  ...POS_ORDER.map((pos) => ({ id: pos as Filter, label: POS_LABEL[pos], test: (p: Player) => p.pos === pos })),
  { id: 'expiring', label: '≤1 año', test: (p: Player) => !p.loanFrom && p.years <= 1 },
  { id: 'underpaid', label: 'Subpagos', test: (p: Player) => p.underpaid },
];

/** Renovaciones que se muestran antes de plegar el resto. */
const RENEWALS_VISIBLE = 2;

/** Pestaña Plantel: resumen, renovaciones pendientes, filtros, plantel por puesto y ficha de cada jugador. */
export function SquadTab({ game, act, say }: TabProps) {
  const club = userClub(game);
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [allRenewals, setAllRenewals] = useState(false);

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
  const shownRenewals = allRenewals ? renewals : renewals.slice(0, RENEWALS_VISIBLE);
  const open = openId !== null ? (club.squad.find((p) => p.id === openId) ?? null) : null;
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!;
  const visible = club.squad.filter(active.test);

  return (
    <>
      <SquadHeader game={game} club={club} />

      {renewals.length > 0 && (
        <div className="mb-3">
          <h2 className="mb-2 px-1 font-display text-sm font-semibold uppercase tracking-wider text-[#F59E0B]">Renovaciones pendientes · {renewals.length}</h2>
          {shownRenewals.map((d) => (
            <DecisionCard key={d.id} game={game} d={d} act={act} say={say} />
          ))}
          {renewals.length > RENEWALS_VISIBLE && (
            <Btn full tone="ghost" onClick={() => setAllRenewals(!allRenewals)}>
              {allRenewals ? 'Mostrar menos' : `Ver ${renewals.length - RENEWALS_VISIBLE} renovaciones más`}
            </Btn>
          )}
        </div>
      )}

      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar plantel">
        {FILTERS.map((f) => {
          const n = club.squad.filter(f.test).length;
          const on = f.id === filter;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f.id)}
              className={`min-h-[44px] min-w-[44px] rounded-full px-3 text-xs font-semibold tabular-nums ${
                on ? 'bg-[#F5F5F7] text-[#121212]' : 'border border-[#2C2C2E] bg-[#1C1C1E] text-[#A1A1AA]'
              }`}
            >
              {f.label} <span className={on ? 'text-[#121212]/60' : 'text-[#A1A1AA]/70'}>{n}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <Card>
          <Empty>{filter === 'underpaid' ? 'Ningún titular cobra por debajo de lo aceptable.' : filter === 'expiring' ? 'Nadie termina contrato esta temporada.' : 'Sin jugadores en el puesto.'}</Empty>
        </Card>
      ) : (
        POS_ORDER.map((pos) => {
          const group = visible.filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr || a.age - b.age);
          if (group.length === 0) return filter === 'all' ? <Card key={pos} title={`${POS_GROUP[pos]} · 0`}><Empty>Sin jugadores en el puesto.</Empty></Card> : null;
          return (
            <Card key={pos} title={`${POS_GROUP[pos]} · ${group.length}`}>
              {group.map((p) => (
                <PlayerRow key={p.id} p={p} flags={flagsOf(p)} onOpen={() => setOpenId(p.id)} />
              ))}
            </Card>
          );
        })
      )}

      <LoanedOutCard game={game} club={club} />

      <p className="mb-3 px-1 text-[11px] text-[#A1A1AA]">
        Verde en el puesto: titular. El punto de color es la moral. Tocá un jugador para ver su ficha. Los fichajes llegan solo como pedidos del DT (Mercado); las
        cesiones de juveniles, en las ventanas ({WINDOWS_LABEL}). Renovaciones: desde la semana {CALENDAR.renewalFrom}, para contratos en su último año.
      </p>

      <PlayerSheet
        game={game}
        club={club}
        p={open}
        flags={open ? flagsOf(open) : null}
        renewal={open ? (renewals.find((d) => d.playerId === open.id) ?? null) : null}
        act={act}
        say={say}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}
