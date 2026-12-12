import type { ReactNode } from 'react';
import {
  ECONOMY,
  PLAYERS,
  TIERS,
  contractWeeksLeft,
  fmtMoney,
  fmtWeekly,
  getLoanOutStatus,
  loanOutCount,
  loanOutPlayer,
  getIdolExitWarning,
  wageRoom,
  releasePlayer,
  setTransferListed,
  severanceCost,
  weeklyWages,
  type Club,
  type Game,
  type LoanProfile,
  type Player,
} from '../../engine';
import { clubLabel } from '../clubLabel';
import { Btn, Screen, type Act, type Say } from '../kit';
import { liquidationHint, listingEffect, plural, releaseBlock, toneBox, wagesWithout } from './helpers';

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

export interface ActionButton {
  id: ActionId;
  label: string;
  /** Motivo del bloqueo (null si se puede). En Ceder es el motivo corto que va dentro del botón. */
  block: string | null;
  /** Segunda línea del botón (el costo de rescindir). */
  detail?: string;
}

/** Estado de los botones de acción de la ficha: rótulo y bloqueo (motivo) de cada uno. Ceder está siempre. */
export function actionButtons(game: Game, club: Club, p: Player): ActionButton[] {
  const loan: ActionButton = { id: 'loan', label: 'Ceder', block: getLoanOutStatus(game, p.id).block };
  if (p.loanFrom) return [loan];
  return [
    { id: 'list', label: p.transferListed ? 'Quitar de la venta' : 'Poner en venta', block: null },
    loan,
    { id: 'release', label: 'Rescindir', detail: fmtMoney(severanceCost(p, game.week)), block: releaseBlock(club, p) },
  ];
}

const PROFILE_LABEL: Record<LoanProfile, string> = { juvenil: 'lo quiere para foguearlo', adulto: 'lo quiere para jugar', carga: 'lo acepta por su sueldo' };

/** Fila etiqueta → valor (sin "antes → después"). */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex min-w-0 items-baseline justify-between gap-2 border-b border-[#2C2C2E]/60 py-1.5 last:border-b-0">
      <span className="min-w-0 truncate text-[#A1A1AA]">{label}</span>
      <span className="shrink-0 text-right font-semibold tabular-nums text-[#F5F5F7]">{value}</span>
    </li>
  );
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
    const { offer } = getLoanOutStatus(game, p.id);
    const outCount = loanOutCount(club);
    title = 'Confirmar cesión';
    confirm = offer ? `Ceder a ${clubLabel(game.clubs[offer.destId], 'destino')}` : 'Ceder';
    onConfirm = () => run(() => act((g) => loanOutPlayer(g, p.id)), true);
    if (offer) {
      const dest = game.clubs[offer.destId];
      const pct = Math.round(offer.share * 100);
      const room = wageRoom(club);
      const warns: string[] = [];
      if (offer.starter) warns.push('El DT se molesta: es un titular habitual.');
      if (offer.moraleDrop) warns.push('Baja su moral: quiere jugar acá.');
      if (offer.idol) warns.push('La hinchada lo siente: es un ídolo.');
      if (offer.contractEnds) warns.push('Su contrato vence al cierre: no vuelve, queda libre.');
      body = (
        <>
          <div className={`rounded-md px-2 py-1.5 ${toneBox.info}`}>
            <div className="truncate text-sm font-semibold text-[#F5F5F7]">{dest?.name ?? '—'}</div>
            <div className="truncate text-xs text-[#A1A1AA]">
              {TIERS[offer.destTier].name} · {PROFILE_LABEL[offer.profile]}
            </div>
          </div>
          <ul className="mt-1 text-sm">
            <Row label={`Paga ${clubLabel(dest, 'el destino')}`} value={`${fmtWeekly(offer.coverWeekly)} · ${pct} %`} />
            <Row label="Seguís pagando" value={`${fmtWeekly(offer.userWeekly)} · ${100 - pct} %`} />
            <Change label="Margen salarial" from={fmtWeekly(room)} to={fmtWeekly(room + offer.coverWeekly)} />
            <Change label="Cedidos" from={`${outCount}/${PLAYERS.maxLoansOut}`} to={`${outCount + 1}/${PLAYERS.maxLoansOut}`} />
          </ul>
          {warns.length > 0 && (
            <ul className={`mt-2 space-y-0.5 rounded-md px-2 py-1.5 text-xs font-semibold text-[#F59E0B] ${toneBox.warn}`}>
              {warns.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-[#A1A1AA]">Su contrato sigue corriendo afuera. No se puede repatriar antes del cierre de la temporada.</p>
        </>
      );
    } else {
      body = <p className="text-sm text-[#F5F5F7]">Ya no se puede ceder en esta ventana.</p>;
    }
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
