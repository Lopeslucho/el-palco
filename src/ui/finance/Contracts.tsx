/**
 * Contratos: sponsor principal y naming vigentes, y préstamos bancarios.
 * La cuota de un préstamo se cotiza ejecutando takeLoan sobre una copia del club: la cifra es exactamente la del motor.
 */
import { useState } from 'react';
import {
  CALENDAR,
  ECONOMY,
  fmtMoney,
  loanWeeklyCapital,
  loanWeeklyInterest,
  roundMoney,
  takeLoan,
  userClub,
  type Contract,
  type Game,
  type Loan,
  type SponsorKind,
} from '../../engine';
import { DockButton } from '../shell/ActionDock';
import { Btn, Card, Empty, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { Line } from './Solvency';
import { fmtExact, fmtExactWeekly, num, pct } from './format';

const KIND_LABEL: Record<SponsorKind | 'naming', string> = {
  high1: '1 año, monto alto',
  fixed3: '3 años, monto fijo',
  objective: 'Por objetivos',
  step2: '2 años, sube si ascendés',
  local: 'Sponsor local, con bono de hinchada',
  naming: 'Naming del estadio',
};

const KIND_NOTE: Record<SponsorKind | 'naming', string> = {
  high1: 'Paga más, pero hay que renegociar al terminar la temporada.',
  fixed3: 'Monto fijo: no cambia aunque el club cambie de división.',
  objective: 'Base menor más un premio si se cumple el objetivo de posición.',
  step2: 'Monto menor el primer año; sube si el club asciende.',
  local: 'Monto menor más un bono anual si la hinchada está contenta.',
  naming: 'Contrato multianual aparte del sponsor principal.',
};

function yearsText(n: number): string {
  return n === 1 ? '1 temporada' : `${n} temporadas`;
}

export function ContractCard({ title, c, empty }: { title: string; c: Contract | null; empty: string }) {
  return (
    <Card title={title} right={c ? <Pill tone={c.yearsLeft <= 1 ? 'warn' : 'good'}>{c.yearsLeft <= 1 ? 'Última temporada' : 'Vigente'}</Pill> : <Pill>Sin contrato</Pill>}>
      {c ? (
        <>
          <div className="truncate font-display text-[28px] font-bold leading-none">{c.name}</div>
          <div className="mb-2.5 mt-1 text-xs text-mute">{KIND_LABEL[c.kind]}</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Stat label="Por año" value={fmtMoney(c.annual)} sub={fmtExact(c.annual)} />
            <Stat label="Le quedan" value={yearsText(c.yearsLeft)} sub="incluida la actual" />
          </div>
          {c.kind === 'objective' && c.target !== null && (
            <Line label={`Premio si terminás ${c.target}° o mejor`} value={`+${fmtExact(c.bonus)}`} tone="good" />
          )}
          <p className="mt-1 text-xs text-mute">{KIND_NOTE[c.kind]} Conserva plazo y monto si el club cambia de división.</p>
        </>
      ) : (
        <Empty>{empty}</Empty>
      )}
    </Card>
  );
}

/** Cotiza un préstamo con la función real del motor sobre una copia del club (no muta el Game). */
function quoteLoan(game: Game, amount: number): Loan | null {
  const u = structuredClone(userClub(game));
  const probe: Game = { ...game, clubs: { ...game.clubs, [game.userId]: u } };
  const r = takeLoan(probe, amount);
  return r.ok ? (u.loans[u.loans.length - 1] ?? null) : null;
}

const SHARES = [0.25, 0.5, 0.75, 1] as const;

/** La cuota separada: intereses (gasto del resultado y del FFP) y devolución de capital (solo caja). */
function LoanSplit({ loan }: { loan: Loan }) {
  return (
    <>
      <Line label="Intereses del préstamo" value={`−${fmtExactWeekly(loanWeeklyInterest(loan))}`} tone="bad" />
      <Line label="Devolución de capital" value={`−${fmtExactWeekly(loanWeeklyCapital(loan))}`} tone="bad" />
    </>
  );
}

/**
 * Subpantalla «Préstamo bancario»: préstamos vigentes, cupo y cotización exacta. La confirmación reemplaza a la
 * subpantalla (no se apila encima) y muestra el impacto en caja antes de firmar. Cada cuota se muestra separada en
 * intereses (cuentan en el resultado y en el FFP) y devolución de capital (sale de la caja, no es gasto).
 */
export function LoansScreen({ game, act, say, onBack, backLabel }: { game: Game; act: Act; say: Say; onBack: () => void; backLabel: string }) {
  const club = userClub(game);
  const [share, setShare] = useState<(typeof SHARES)[number]>(0.5);
  const [confirm, setConfirm] = useState(false);
  const max = quoteLoan(game, Number.POSITIVE_INFINITY)?.principal ?? 0;
  const amount = share === 1 ? max : roundMoney(max * share);
  const quote = max > 0 ? quoteLoan(game, amount) : null;
  const owed = club.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
  const weekly = club.loans.reduce((s, l) => s + l.weekly, 0);

  if (confirm && quote)
    return (
      <Screen
        title="Confirmar préstamo"
        backLabel="Préstamo"
        onBack={() => setConfirm(false)}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Btn>
            <Btn
              tone="primary"
              onClick={() => {
                setConfirm(false);
                say(act((g) => takeLoan(g, amount).message));
              }}
            >
              Confirmar
            </Btn>
          </div>
        }
      >
        <div className="stagger grid grid-cols-2 gap-1.5">
          <Stat label="Entra en caja" value={fmtExact(quote.principal)} tone="good" />
          <Stat label="Cuota semanal" value={fmtExact(quote.weekly)} tone="bad" sub={`${num(quote.weeksLeft)} semanas`} />
          <Stat label="Total a devolver" value={fmtExact(quote.weekly * quote.weeksLeft)} />
          <Stat label="Caja después" value={fmtExact(club.balance + quote.principal)} />
        </div>
        <div className="mt-2 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-1">
          <LoanSplit loan={quote} />
        </div>
        <p className="mt-2 text-xs text-mute">
          La cuota se descuenta cada semana durante {Math.round(quote.weeksLeft / CALENDAR.weeks)} temporadas, también en el receso. Solo los intereses cuentan en el resultado y en
          el FFP: el capital devuelto sale de la caja, pero no es gasto.
        </p>
      </Screen>
    );

  return (
    <Screen
      title="Préstamo bancario"
      onBack={onBack}
      backLabel={backLabel}
      dock={
        max > 0 ? (
          <DockButton disabled={!quote} onClick={() => setConfirm(true)}>
            Pedir préstamo
          </DockButton>
        ) : undefined
      }
    >
      {club.loans.length > 0 && (
        <Card title="Préstamos vigentes">
          <ul className="space-y-1">
            {club.loans.map((l, i) => (
              <li key={i} className="rounded-xl border border-line/60 bg-bg/50 px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-mute">Capital {fmtExact(l.principal)}</span>
                  <span className="shrink-0 font-semibold tabular-nums">−{fmtExactWeekly(l.weekly)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 text-[11px] tabular-nums text-mute">
                  <span className="min-w-0 truncate">
                    Intereses {fmtExact(loanWeeklyInterest(l))} · capital {fmtExact(loanWeeklyCapital(l))}
                  </span>
                  <span className="shrink-0">
                    <span className="sr-only">Quedan </span>
                    {num(l.weeksLeft)} sem.
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {club.loans.length > 1 && <Line label="Cuota semanal total" value={`−${fmtExactWeekly(weekly)}`} tone="bad" strong />}
          <Line label="Deuda bancaria pendiente" value={fmtExact(owed)} />
        </Card>
      )}
      <Card title={club.loans.length > 0 ? 'Pedir otro préstamo' : 'Pedir un préstamo'} right={<Pill tone="info">{pct(ECONOMY.loanAnnualRate)} anual</Pill>}>
        {max <= 0 ? (
          <Empty>El banco no presta más: ya está usado todo el cupo ({pct(ECONOMY.loanMaxRatio)} del ingreso anual de la división, contando lo que falta devolver).</Empty>
        ) : (
          <>
            <p className="text-xs tabular-nums text-mute">
              {share === 1 ? 'Todo el cupo disponible' : `Cupo disponible: ${fmtExact(max)}`}. Plazo {ECONOMY.loanWeeks} semanas, cuota fija. En el FFP solo cuentan los
              intereses.
            </p>
            <div role="group" aria-label="Monto del préstamo" className="mt-2 grid grid-cols-4 gap-1">
              {SHARES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={share === s}
                  onClick={() => setShare(s)}
                  className={`min-h-[44px] min-w-0 rounded-xl px-1 text-xs font-semibold tabular-nums ${share === s ? 'bg-raised text-ink shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : 'border border-line bg-bg/60 text-mute active:bg-raised'}`}
                >
                  {s === 1 ? 'Máximo' : pct(s)}
                </button>
              ))}
            </div>
            {quote && (
              <div className="mt-2 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-1">
                <Line label="Entra en caja" value={`+${fmtExact(quote.principal)}`} tone="good" />
                <Line label={`Cuota (${num(quote.weeksLeft)} sem.)`} value={`−${fmtExactWeekly(quote.weekly)}`} tone="bad" />
                <div className="-mt-1 flex items-baseline justify-between gap-2 pb-1 text-[11px] tabular-nums text-mute">
                  <span className="min-w-0 truncate">Intereses {fmtExactWeekly(loanWeeklyInterest(quote))}</span>
                  <span className="shrink-0">Capital {fmtExactWeekly(loanWeeklyCapital(quote))}</span>
                </div>
                <Line label="Total a devolver" value={fmtExact(quote.weekly * quote.weeksLeft)} strong />
              </div>
            )}
          </>
        )}
      </Card>
    </Screen>
  );
}
