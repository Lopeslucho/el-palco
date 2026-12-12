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
  const order = (p: Player) => POS_ORDER.indexOf(p.pos);
  const visible = club.squad.filter(active.test).sort((a, b) => order(a) - order(b) || b.ovr - a.ovr || a.age - b.age);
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

      <div className="flex min-w-0 items-center gap-2 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
        <span className="w-9 shrink-0">Pos</span>
        <span className="min-w-0 flex-1">Jugador · edad</span>
        <span className="w-10 shrink-0 text-right">OVR</span>
        <span className="w-2.5 shrink-0" aria-hidden />
        <span className="w-[60px] shrink-0 text-right">Sueldo/sem</span>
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
