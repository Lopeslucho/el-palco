import type { ReactNode } from 'react';
import {
  ECONOMY,
  PLAYERS,
  contractWeeksLeft,
  fmtMoney,
  fmtWeekly,
  loanOutCount,
  loanOutPlayer,
  getIdolExitWarning,
  releasePlayer,
  setTransferListed,
  severanceCost,
  weeklyWages,
  type Club,
  type Game,
  type Player,
} from '../../engine';
import { Btn, Screen, type Act, type Say } from '../kit';
import { liquidationHint, listingEffect, loanOutBlock, plural, releaseBlock, toneBox, wagesIfLoanedOut, wagesWithout } from './helpers';

export type ActionId = 'list' | 'loan' | 'release';

/** Línea "antes → después" de una consecuencia. */
export function Change({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <li className="flex min-w-0 items-baseline justify-between gap-2 border-b border-[#2C2C2E]/60 py-1.5 last:border-b-0">
      <span className="shrink-0 text-[#A1A1AA]">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold tabular-nums text-[#F5F5F7]">
        {from} → {to}
      </span>
    </li>
  );
}

/** Estado de los botones de acción de la ficha: rótulo y bloqueo (motivo) de cada uno. */
export function actionButtons(game: Game, club: Club, p: Player): { id: ActionId; label: string; block: string | null }[] {
  if (p.loanFrom) return [];
  const out: { id: ActionId; label: string; block: string | null }[] = [{ id: 'list', label: p.transferListed ? 'Quitar de la venta' : 'Poner en venta', block: null }];
  if (p.age <= PLAYERS.loanOutMaxAge) out.push({ id: 'loan', label: 'Ceder juvenil', block: loanOutBlock(game, club, p) });
  out.push({ id: 'release', label: `Rescindir · ${fmtMoney(severanceCost(p, game.week))}`, block: releaseBlock(club, p) });
  return out;
}

/** Subpantalla de confirmación de una acción sobre el jugador: consecuencias exactas antes de confirmar. */
export function ActionScreen({
  kind,
  game,
  club,
  p,
  act,
  say,
  onBack,
  onGone,
}: {
  kind: ActionId;
  game: Game;
  club: Club;
  p: Player;
  act: Act;
  say: Say;
  onBack: () => void;
  onGone: () => void;
}) {
  const n = club.squad.length;
  const wages = weeklyWages(club);
  const listed = Boolean(p.transferListed);
  const liq = liquidationHint(game, club, p);
  const idolWarn = getIdolExitWarning(game, p.id);
  const idolBox = idolWarn ? <div className={`mb-2 rounded-md px-2 py-1.5 text-xs font-semibold text-[#F59E0B] ${toneBox.warn}`}>{idolWarn}</div> : null;

  const run = (fn: () => { ok: boolean; message: string } | undefined, gone: boolean) => {
    const r = fn();
    say(r?.message);
    if (r?.ok && gone) onGone();
    else onBack();
  };

  let title = '';
  let confirm = '';
  let tone: 'primary' | 'danger' = 'primary';
  let body: ReactNode = null;
  let onConfirm = () => {};

  if (kind === 'list') {
    title = listed ? 'Quitar de la venta' : 'Poner en venta';
    confirm = listed ? 'Quitar' : 'Poner en venta';
    onConfirm = () => run(() => act((g) => setTransferListed(g, p.id, !listed)), false);
    body = listed ? (
      <p className="text-sm text-[#F5F5F7]">
        Sale de la lista de transferibles: deja de ser candidato preferido para las ofertas.
        {liq?.possible ? ' Tampoco recibe la oferta garantizada de liquidación.' : ''}
      </p>
    ) : (
      <>
        {idolBox}
        <p className="text-sm text-[#F5F5F7]">{listingEffect(game, club, p)}</p>
        {liq?.possible && (
          <div className={`mt-2 rounded-md px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.info}`}>
            Liquidación rápida{liq.now ? '' : ' (en verano)'}: comprador de la <b>{liq.buyerDivision}</b>, entre <b className="tabular-nums">{fmtMoney(liq.min)}</b> y{' '}
            <b className="tabular-nums">{fmtMoney(liq.max)}</b>. Vos decidís si aceptás.
          </div>
        )}
        <p className="mt-2 text-xs text-[#A1A1AA]">Poner en venta no lo vende: cada oferta llega como decisión al Mercado.</p>
      </>
    );
  } else if (kind === 'loan') {
    const after = wagesIfLoanedOut(club, p);
    const outCount = loanOutCount(club);
    title = 'Ceder juvenil';
    confirm = 'Ceder';
    onConfirm = () => run(() => act((g) => loanOutPlayer(g, p.id)), true);
    body = (
      <>
        <ul className="text-sm">
          <Change label="Sueldos/sem" from={fmtMoney(wages)} to={fmtMoney(after)} />
          <Change label="Plantel" from={`${n}/${PLAYERS.maxSquad}`} to={`${n - 1}/${PLAYERS.maxSquad}`} />
          <Change label="Cesiones salientes" from={`${outCount}/${PLAYERS.maxLoansOut}`} to={`${outCount + 1}/${PLAYERS.maxLoansOut}`} />
        </ul>
        <p className="mt-2 text-xs text-[#A1A1AA]">
          Lo recibe un club de tu división o de una inferior, que paga el {Math.round(PLAYERS.loanWageShare * 100)} % del sueldo: ahorrás{' '}
          <span className="tabular-nums">{fmtWeekly(wages - after)}</span>. Sigue desarrollándose y vuelve al cierre de la temporada.
        </p>
      </>
    );
  } else {
    const sev = severanceCost(p, game.week);
    const weeksLeft = contractWeeksLeft(p, game.week);
    title = 'Rescindir contrato';
    confirm = `Rescindir · ${fmtMoney(sev)}`;
    tone = 'danger';
    onConfirm = () => run(() => act((g) => releasePlayer(g, p.id)), true);
    body = (
      <>
        {idolBox}
        <ul className="text-sm">
          <Change label="Caja" from={fmtMoney(club.balance)} to={fmtMoney(club.balance - sev)} />
          <Change label="Sueldos/sem" from={fmtMoney(wages)} to={fmtMoney(wagesWithout(club, p))} />
          <Change label="Plantel" from={`${n}/${PLAYERS.maxSquad}`} to={`${n - 1}/${PLAYERS.maxSquad}`} />
        </ul>
        <p className="mt-2 text-xs text-[#A1A1AA]">
          Indemnización del {Math.round(ECONOMY.severanceShare * 100)} % de lo que resta: le quedan <span className="tabular-nums">{plural(weeksLeft, 'semana', 'semanas')}</span> a{' '}
          <span className="tabular-nums">{fmtWeekly(p.wage)}</span>. Pago único; se va libre y no vuelve.
        </p>
      </>
    );
  }

  return (
    <Screen
      title={title}
      onBack={onBack}
      backLabel="Ficha"
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={onBack}>
            Cancelar
          </Btn>
          <Btn tone={tone} onClick={onConfirm}>
            {confirm}
          </Btn>
        </div>
      }
    >
      <div className="mb-2 truncate font-display text-xl font-bold leading-tight text-[#F5F5F7]">{p.name}</div>
      {body}
    </Screen>
  );
}
