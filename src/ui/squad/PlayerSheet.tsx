import { useState } from 'react';
import { PLAYERS, fmtMoney, fmtWeekly, type Club, type Decision, type Game, type Player } from '../../engine';
import { Btn, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { RenewalAsk, RenewalOptions, renewalNote } from './ContractPreview';
import { ActionScreen, actionButtons, type ActionId } from './PlayerActions';
import { MoraleDot, OvrEff, PlayerBadges, type RowFlags } from './PlayerRow';
import { POS_LABEL, contractLabel, moraleQual, toneText } from './helpers';

/**
 * Ficha del jugador (0 scroll): identidad, OVR efectivo, moral, valor, sueldo y contrato, carrera y premios;
 * acciones fijas abajo (Renovar, venta, cesión, rescisión), cada una con su subpantalla de confirmación.
 */
export function PlayerSheet({
  game,
  club,
  p,
  flags,
  renewal,
  act,
  say,
  onClose,
}: {
  game: Game;
  club: Club;
  p: Player | null;
  flags: RowFlags | null;
  renewal: Decision | null;
  act: Act;
  say: Say;
  onClose: () => void;
}) {
  const [sub, setSub] = useState<ActionId | 'renew' | null>(null);
  if (!p || !flags) return null;
  const moral = moraleQual(p.morale);
  const actions = actionButtons(game, club, p);
  const awards = p.awards ?? [];
  const back = () => setSub(null);
  const blocked = actions.find((a) => a.block)?.block ?? null;
  return (
    <Screen
      title={p.name}
      onBack={onClose}
      backLabel="Plantel"
      footer={
        p.loanFrom ? (
          <p className="py-2 text-xs text-[#A1A1AA]">Cedido por {game.clubs[p.loanFrom]?.name ?? 'otro club'}: pagás el {Math.round(p.loanShare * 100)} % del sueldo y vuelve al cierre.</p>
        ) : (
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-2">
              <Btn full tone={renewal ? 'primary' : 'neutral'} onClick={() => setSub('renew')}>
                {renewal ? 'Renovar (pendiente)' : 'Renovar'}
              </Btn>
              {actions.map((a, i) => (
                <div key={a.id} className={`min-w-0 ${i === actions.length - 1 && actions.length % 2 === 0 ? 'col-span-2' : ''}`}>
                  <Btn full tone={a.id === 'release' ? 'ghost' : 'neutral'} disabled={a.block !== null} onClick={() => setSub(a.id)}>
                    {a.id === 'release' ? <span className={a.block ? '' : 'text-[#EF4444]'}>{a.label}</span> : a.label}
                  </Btn>
                </div>
              ))}
            </div>
            {blocked && <p className="truncate text-[11px] text-[#F59E0B]">{blocked}</p>}
          </div>
        )
      }
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#A1A1AA]">
        <span className="font-semibold text-[#F5F5F7]">{POS_LABEL[p.pos]}</span>
        <span className="tabular-nums">{p.age} años</span>
        <span>{p.personality}</span>
        {flags.starter ? <Pill tone="good">Titular</Pill> : <Pill>Suplente</Pill>}
        {p.youth && <Pill>Cantera</Pill>}
      </div>
      <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
        <PlayerBadges p={p} flags={flags} />
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">OVR efectivo</div>
          <div className="flex items-baseline gap-2">
            <OvrEff ovr={p.ovr} eff={flags.eff} big />
            <span className="text-sm tabular-nums text-[#A1A1AA]">pot {p.pot}</span>
          </div>
        </div>
        <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Moral</div>
          <div className="flex items-center gap-2">
            <MoraleDot morale={p.morale} />
            <span className={`truncate font-display text-lg font-bold ${toneText[moral.tone ?? 'none']}`}>{moral.label}</span>
          </div>
        </div>
        <Stat label="Valor de mercado" value={fmtMoney(flags.value)} sub={p.paid > 0 ? `costó ${fmtMoney(p.paid)}` : 'libre o cantera'} />
        <Stat
          label="Sueldo"
          value={fmtWeekly(p.wage)}
          sub={p.loanFrom ? 'cedido' : p.underpaid ? 'mal pago: moral topeada' : contractLabel(p.years)}
          tone={p.underpaid ? 'bad' : undefined}
        />
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Stat label="PJ" value={String(p.careerApps)} sub={`${p.apps} esta temp.`} />
        <Stat label="Goles" value={String(p.careerGoals)} sub={`${p.goals} esta temp.`} />
        <Stat label="Temporadas" value={String(p.seasonsAtClub)} sub="en el club" />
      </div>

      {!p.loanFrom && (
        <p className="mt-2 truncate text-xs tabular-nums text-[#A1A1AA]">
          Contrato: {p.years <= 1 ? <span className="text-[#F59E0B]">vence al cierre</span> : contractLabel(p.years)} · cláusula {p.clause !== null ? fmtMoney(p.clause) : 'no'} · bonos{' '}
          {p.bonuses ? 'sí' : 'no'} · rebaja por descenso {p.relegationCut ? `−${Math.round(PLAYERS.relegationCut * 100)} %` : 'no'}
        </p>
      )}
      {awards.length > 0 && (
        <p className="mt-1 truncate text-xs text-[#F59E0B]">
          Premios: {awards.map((a) => `${a.kind} (T${a.season})`).join(' · ')}
        </p>
      )}

      {sub === 'renew' && (
        <Screen title="Renovar contrato" onBack={back} backLabel="Ficha" right={renewal ? <Pill tone="warn">Pendiente</Pill> : undefined}>
          <div className="mb-1 truncate font-display text-xl font-bold leading-tight text-[#F5F5F7]">{p.name}</div>
          <RenewalAsk game={game} playerId={p.id} />
          <div className="mt-2">
            <RenewalOptions game={game} playerId={p.id} renewal={renewal} act={act} say={say} onDone={back} />
          </div>
          {!renewal && <p className="mt-2 text-xs text-[#A1A1AA]">{renewalNote(p.years)}</p>}
        </Screen>
      )}
      {sub && sub !== 'renew' && <ActionScreen kind={sub} game={game} club={club} p={p} act={act} say={say} onBack={back} onGone={onClose} />}
    </Screen>
  );
}
