/**
 * Contratos: decisiones pendientes de sponsor y naming (DecisionCard), contratos activos y préstamos bancarios.
 * La cuota de un préstamo se cotiza ejecutando takeLoan sobre una copia del club: la cifra es exactamente la del motor.
 */
import { useState } from 'react';
import { CALENDAR, ECONOMY, TIERS, fmtMoney, roundMoney, takeLoan, userClub, type Contract, type Game, type Loan, type SponsorKind } from '../../engine';
import { DecisionCard } from '../decisions/DecisionCard';
import { Btn, Card, Empty, Pill, Sheet, Stat, type Act, type Say } from '../kit';
import { Line } from './Solvency';
import { fmtExact, fmtExactWeekly, num, pct } from './format';

const KIND_LABEL: Record<SponsorKind | 'naming', string> = {
  high1: '1 año, monto alto',
  fixed3: '3 años, monto fijo',
  objective: 'Por objetivos',
  naming: 'Naming del estadio',
};

const KIND_NOTE: Record<SponsorKind | 'naming', string> = {
  high1: 'Paga más, pero hay que renegociar al terminar la temporada.',
  fixed3: 'Monto fijo: no cambia aunque el club cambie de división.',
  objective: 'Base menor más un premio si se cumple el objetivo de posición.',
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
          <div className="truncate font-display text-xl font-bold leading-tight">{c.name}</div>
          <div className="mb-2 text-xs text-[#A1A1AA]">{KIND_LABEL[c.kind]}</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Stat label="Por año" value={fmtMoney(c.annual)} sub={fmtExact(c.annual)} />
            <Stat label="Le quedan" value={yearsText(c.yearsLeft)} sub="incluida la actual" />
          </div>
          {c.kind === 'objective' && c.target !== null && (
            <Line label={`Premio si terminás ${c.target}° o mejor`} value={`+${fmtExact(c.bonus)}`} tone="good" />
          )}
          <p className="mt-1 text-xs text-[#A1A1AA]">{KIND_NOTE[c.kind]} Conserva plazo y monto si el club cambia de división.</p>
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

export function LoansCard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const [share, setShare] = useState<(typeof SHARES)[number]>(0.5);
  const [confirm, setConfirm] = useState(false);
  const max = quoteLoan(game, Number.POSITIVE_INFINITY)?.principal ?? 0;
  const amount = share === 1 ? max : roundMoney(max * share);
  const quote = max > 0 ? quoteLoan(game, amount) : null;
  const owed = club.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
  const weekly = club.loans.reduce((s, l) => s + l.weekly, 0);

  return (
    <>
      <Card title="Préstamo bancario" right={<Pill tone="info">{pct(ECONOMY.loanAnnualRate)} anual</Pill>}>
        {club.loans.length > 0 ? (
          <>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Préstamos vigentes</div>
            <ul className="mt-1 space-y-1">
              {club.loans.map((l, i) => (
                <li key={i} className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-[#A1A1AA]">Capital {fmtExact(l.principal)}</span>
                    <span className="shrink-0 font-semibold tabular-nums">−{fmtExactWeekly(l.weekly)}</span>
                  </div>
                  <div className="text-[11px] tabular-nums text-[#A1A1AA]">
                    Quedan {num(l.weeksLeft)} semanas · resta pagar {fmtExact(l.weekly * l.weeksLeft)}
                  </div>
                </li>
              ))}
            </ul>
            <Line label="Cuota semanal total" value={`−${fmtExactWeekly(weekly)}`} tone="bad" strong />
            <Line label="Deuda bancaria pendiente" value={fmtExact(owed)} />
          </>
        ) : (
          <p className="text-sm text-[#A1A1AA]">Sin préstamos vigentes.</p>
        )}

        <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Pedir un préstamo</div>
        {max <= 0 ? (
          <Empty>El banco no presta más: ya está usado todo el cupo ({pct(ECONOMY.loanMaxRatio)} del ingreso anual de la división, contando lo que falta devolver).</Empty>
        ) : (
          <>
            <p className="text-xs tabular-nums text-[#A1A1AA]">
              Cupo disponible: {fmtExact(max)}. Plazo {ECONOMY.loanWeeks} semanas, cuota fija.
            </p>
            <div role="group" aria-label="Monto del préstamo" className="mt-2 grid grid-cols-4 gap-1">
              {SHARES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={share === s}
                  onClick={() => setShare(s)}
                  className={`min-h-[44px] min-w-0 rounded-lg px-1 text-xs font-semibold tabular-nums ${share === s ? 'bg-[#38BDF8] text-[#121212]' : 'bg-[#2C2C2E] text-[#F5F5F7]'}`}
                >
                  {s === 1 ? 'Máximo' : pct(s)}
                </button>
              ))}
            </div>
            {quote && (
              <div className="mt-2 rounded-lg bg-[#121212]/60 px-2 py-1">
                <Line label="Entra en caja" value={`+${fmtExact(quote.principal)}`} tone="good" />
                <Line label={`Cuota durante ${num(quote.weeksLeft)} semanas`} value={`−${fmtExactWeekly(quote.weekly)}`} tone="bad" />
                <Line label="Total a devolver" value={fmtExact(quote.weekly * quote.weeksLeft)} strong />
              </div>
            )}
            <div className="mt-2">
              <Btn tone="primary" full disabled={!quote} onClick={() => setConfirm(true)}>
                Pedir {quote ? fmtExact(quote.principal) : ''}
              </Btn>
            </div>
          </>
        )}
      </Card>

      <Sheet open={confirm && quote !== null} onClose={() => setConfirm(false)} title="Préstamo bancario">
        {quote && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <Stat label="Entra en caja" value={fmtExact(quote.principal)} tone="good" />
              <Stat label="Cuota semanal" value={fmtExact(quote.weekly)} tone="bad" sub={`${num(quote.weeksLeft)} semanas`} />
              <Stat label="Total a devolver" value={fmtExact(quote.weekly * quote.weeksLeft)} />
              <Stat label="Caja después" value={fmtExact(club.balance + quote.principal)} />
            </div>
            <p className="mt-2 text-xs text-[#A1A1AA]">
              La cuota se descuenta cada semana durante {Math.round(quote.weeksLeft / CALENDAR.weeks)} temporadas, también en el receso.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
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
          </>
        )}
      </Sheet>
    </>
  );
}

export function ContractsSection({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const pending = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming');
  const t = TIERS[club.tier];
  const namingFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].namingEnabled) ?? 4;
  const loansFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].bankLoans) ?? 4;
  return (
    <>
      {pending.map((d) => (
        <DecisionCard key={d.id} game={game} d={d} act={act} say={say} />
      ))}
      <ContractCard title="Sponsor principal" c={club.sponsor} empty="Sin sponsor principal: la oferta llega en la pretemporada." />
      {t.namingEnabled ? (
        <ContractCard title="Naming del estadio" c={club.naming} empty="Sin naming: las ofertas llegan en la pretemporada." />
      ) : (
        <Card title="Naming del estadio">
          <Empty>Se habilita desde la {TIERS[namingFrom].name} ({TIERS[namingFrom].code}).</Empty>
        </Card>
      )}
      {t.bankLoans ? (
        <LoansCard game={game} act={act} say={say} />
      ) : (
        <Card title="Préstamo bancario">
          <Empty>Los bancos prestan desde la {TIERS[loansFrom].name} ({TIERS[loansFrom].code}).</Empty>
        </Card>
      )}
    </>
  );
}
