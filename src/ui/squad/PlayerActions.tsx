import { useState, type ReactNode } from 'react';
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
import { Btn, type Act, type Say } from '../kit';
import { liquidationHint, listingEffect, loanOutBlock, plural, releaseBlock, toneBox, wagesIfLoanedOut, wagesWithout } from './helpers';

type ActionId = 'list' | 'loan' | 'release';

/** Línea "antes → después" de una consecuencia. */
export function Change({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <li className="flex min-w-0 items-baseline justify-between gap-2">
      <span className="shrink-0 text-[#A1A1AA]">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold tabular-nums text-[#F5F5F7]">
        {from} → {to}
      </span>
    </li>
  );
}

/**
 * Bloque de acción en dos pasos: el primer toque muestra las consecuencias exactas; el segundo confirma.
 * Si está bloqueada, el botón queda deshabilitado y se muestra el motivo.
 */
function ActionBlock({
  open,
  onOpen,
  onCancel,
  label,
  hint,
  block,
  confirmLabel,
  tone,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpen: () => void;
  onCancel: () => void;
  label: string;
  hint?: ReactNode;
  block: string | null;
  confirmLabel: string;
  tone: 'primary' | 'danger';
  onConfirm: () => void;
  children: ReactNode;
}) {
  if (!open)
    return (
      <div className="min-w-0">
        <Btn full tone={tone === 'danger' ? 'ghost' : 'neutral'} disabled={block !== null} onClick={onOpen}>
          {label}
        </Btn>
        {(block ?? hint) && <p className={`mt-1 text-xs ${block ? 'text-[#F59E0B]' : 'text-[#A1A1AA]'}`}>{block ?? hint}</p>}
      </div>
    );
  return (
    <div className={`min-w-0 rounded-lg p-2.5 ${toneBox.none}`}>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">{label} · antes de confirmar</div>
      <div className="space-y-1.5 text-sm">{children}</div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onCancel}>
          Cancelar
        </Btn>
        <Btn tone={tone} onClick={onConfirm}>
          {confirmLabel}
        </Btn>
      </div>
    </div>
  );
}

/** Acciones del presidente sobre un jugador: venta, cesión y rescisión, con consecuencias exactas antes de confirmar. */
export function PlayerActions({ game, club, p, act, say, onGone }: { game: Game; club: Club; p: Player; act: Act; say: Say; onGone: () => void }) {
  const [open, setOpen] = useState<ActionId | null>(null);
  if (p.loanFrom)
    return <p className="text-xs text-[#A1A1AA]">Es un cedido: no se puede vender, ceder ni rescindir. Vuelve a su club al cierre de la temporada.</p>;

  const n = club.squad.length;
  const wages = weeklyWages(club);
  const listed = Boolean(p.transferListed);
  const liq = liquidationHint(game, club, p);

  const sevCost = severanceCost(p, game.week);
  const weeksLeft = contractWeeksLeft(p, game.week);
  const wagesAfterRelease = wagesWithout(club, p);
  const relBlock = releaseBlock(club, p);

  const showLoan = p.age <= PLAYERS.loanOutMaxAge;
  const lBlock = loanOutBlock(game, club, p);
  const wagesAfterLoan = wagesIfLoanedOut(club, p);
  const outCount = loanOutCount(club);

  const idolWarn = getIdolExitWarning(game, p.id);
  const idolBox = idolWarn ? <div className={`rounded-md px-2 py-1.5 text-xs font-semibold text-[#F59E0B] ${toneBox.warn}`}>{idolWarn}</div> : null;

  const run = (fn: () => { ok: boolean; message: string } | undefined, gone: boolean) => {
    const r = fn();
    setOpen(null);
    say(r?.message);
    if (r?.ok && gone) onGone();
  };

  return (
    <div className="space-y-2.5">
      <ActionBlock
        open={open === 'list'}
        onOpen={() => setOpen('list')}
        onCancel={() => setOpen(null)}
        label={listed ? 'Quitar de la venta' : 'Poner en venta'}
        hint={
          liq?.possible ? (
            <span className="text-[#38BDF8]">
              Sobre el nivel de la división: {liq.now ? 'apto' : 'apto en verano'} para la liquidación rápida ({liq.buyerDivision}, entre{' '}
              <span className="tabular-nums">{fmtMoney(liq.min)}</span> y <span className="tabular-nums">{fmtMoney(liq.max)}</span>).
            </span>
          ) : listed ? (
            'Está en la lista de transferibles.'
          ) : undefined
        }
        block={null}
        confirmLabel={listed ? 'Quitar' : 'Poner en venta'}
        tone="primary"
        onConfirm={() => run(() => act((g) => setTransferListed(g, p.id, !listed)), false)}
      >
        {listed ? (
          <p className="text-[#F5F5F7]">
            Sale de la lista de transferibles: deja de ser candidato preferido para las ofertas.
            {liq?.possible ? ' Tampoco recibe la oferta garantizada de liquidación.' : ''}
          </p>
        ) : (
          <>
            {idolBox}
            <p className="text-[#F5F5F7]">{listingEffect(game, club, p)}</p>
            {liq?.possible && liq.now && (
              <div className={`rounded-md px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.info}`}>
                Liquidación rápida: comprador de la <b>{liq.buyerDivision}</b>, entre <b className="tabular-nums">{fmtMoney(liq.min)}</b> y{' '}
                <b className="tabular-nums">{fmtMoney(liq.max)}</b>. Vos decidís si aceptás.
              </div>
            )}
            <p className="text-xs text-[#A1A1AA]">Poner en venta no lo vende: cada oferta llega como decisión al Mercado.</p>
          </>
        )}
      </ActionBlock>

      {showLoan && (
        <ActionBlock
          open={open === 'loan'}
          onOpen={() => setOpen('loan')}
          onCancel={() => setOpen(null)}
          label={`Ceder juvenil · cesiones salientes ${outCount}/${PLAYERS.maxLoansOut}`}
          hint={`Hasta ${PLAYERS.loanOutMaxAge} años: juega afuera hasta fin de temporada y vuelve al cierre.`}
          block={lBlock}
          confirmLabel="Ceder"
          tone="primary"
          onConfirm={() => run(() => act((g) => loanOutPlayer(g, p.id)), true)}
        >
          <ul className="space-y-1">
            <Change label="Sueldos/sem" from={fmtMoney(wages)} to={fmtMoney(wagesAfterLoan)} />
            <Change label="Plantel" from={`${n}/${PLAYERS.maxSquad}`} to={`${n - 1}/${PLAYERS.maxSquad}`} />
            <Change label="Cesiones salientes" from={`${outCount}/${PLAYERS.maxLoansOut}`} to={`${outCount + 1}/${PLAYERS.maxLoansOut}`} />
          </ul>
          <p className="text-xs text-[#A1A1AA]">
            Lo recibe un club de tu división o de una inferior, que paga el {Math.round(PLAYERS.loanWageShare * 100)} % del sueldo: ahorrás{' '}
            <span className="tabular-nums">{fmtWeekly(wages - wagesAfterLoan)}</span>. Sigue desarrollándose y vuelve al cierre de la temporada.
          </p>
        </ActionBlock>
      )}

      <ActionBlock
        open={open === 'release'}
        onOpen={() => setOpen('release')}
        onCancel={() => setOpen(null)}
        label={`Rescindir · ${fmtMoney(sevCost)}`}
        hint={`Indemnización del ${Math.round(ECONOMY.severanceShare * 100)} % de lo que resta de contrato.`}
        block={relBlock}
        confirmLabel="Rescindir"
        tone="danger"
        onConfirm={() => run(() => act((g) => releasePlayer(g, p.id)), true)}
      >
        {idolBox}
        <ul className="space-y-1">
          <Change label="Caja" from={fmtMoney(club.balance)} to={fmtMoney(club.balance - sevCost)} />
          <Change label="Sueldos/sem" from={fmtMoney(wages)} to={fmtMoney(wagesAfterRelease)} />
          <Change label="Plantel" from={`${n}/${PLAYERS.maxSquad}`} to={`${n - 1}/${PLAYERS.maxSquad}`} />
        </ul>
        <p className="text-xs text-[#A1A1AA]">
          Indemnización de <b className="tabular-nums text-[#F5F5F7]">{fmtMoney(sevCost)}</b>, pago único. Le quedan{' '}
          <span className="tabular-nums">{plural(weeksLeft, 'semana', 'semanas')}</span> de contrato a <span className="tabular-nums">{fmtWeekly(p.wage)}</span>. Se va
          libre y no vuelve.
        </p>
      </ActionBlock>
    </div>
  );
}
