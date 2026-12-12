import { useState } from 'react';
import { TIERS, getFfpStatus, getPricingSimulation, ledgerExpense, ledgerIncome, userClub, type Game } from '../../engine';
import { JumpRow, Pill, Screen, type Act, type Say, type TabProps } from '../kit';
import { ContractCard, LoansCard } from '../finance/Contracts';
import { FfpCard } from '../finance/FfpCard';
import { LedgerChart } from '../finance/LedgerChart';
import { TaquillaScreen } from '../finance/PricingSimulator';
import { Segmented } from '../finance/Segmented';
import { AdminAlert, AnnualProjection, SolvencyCompact, WeeklyBreakdown } from '../finance/Solvency';
import { fmtExact, signedExact } from '../finance/format';
import { DecisionFlow } from '../decisions/DecisionFlow';
import { fmtPrice } from '../club/parts';

type Sub = 'taquilla' | 'ledger' | 'sponsors' | 'ffp' | null;

const FFP_PILL = { ok: { label: 'FFP en regla', tone: 'good' }, warning: { label: 'FFP cerca del límite', tone: 'warn' }, breach: { label: 'FFP fuera del límite', tone: 'bad' } } as const;

function FfpPill({ game }: { game: Game }) {
  const club = userClub(game);
  if (club.tier > 3) return null;
  const ffp = getFfpStatus(game);
  if (!ffp.applies) return <Pill tone="info">FFP: vista previa</Pill>;
  const st = FFP_PILL[ffp.status];
  return <Pill tone={st.tone}>{st.label}</Pill>;
}

function LedgerScreen({ game, onBack }: { game: Game; onBack: () => void }) {
  const club = userClub(game);
  const [view, setView] = useState<'temporada' | 'semana' | 'anual'>('temporada');
  return (
    <Screen title="Ingresos y egresos" onBack={onBack} backLabel="Finanzas">
      <Segmented
        label="Período"
        value={view}
        onChange={setView}
        options={[
          { id: 'temporada', label: 'Temporada' },
          { id: 'semana', label: 'Semana' },
          { id: 'anual', label: 'Proyección' },
        ]}
      />
      {view === 'temporada' && <LedgerChart ledger={club.ledger} season={game.season} />}
      {view === 'semana' && <WeeklyBreakdown game={game} club={club} />}
      {view === 'anual' && <AnnualProjection club={club} />}
    </Screen>
  );
}

function SponsorsScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const club = userClub(game);
  const t = TIERS[club.tier];
  const [sub, setSub] = useState<'flow' | 'sponsor' | 'naming' | 'loans' | null>(null);
  const pending = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming').length;
  const namingFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].namingEnabled) ?? 4;
  const loansFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].bankLoans) ?? 4;
  const weekly = club.loans.reduce((s, l) => s + l.weekly, 0);
  const back = () => setSub(null);
  return (
    <Screen title="Sponsors y préstamos" onBack={onBack} backLabel="Finanzas">
      <div className="space-y-2">
        {pending > 0 && <JumpRow title="Ofertas comerciales" sub="Elegir una por una" count={pending} tone="warn" onClick={() => setSub('flow')} />}
        <JumpRow
          title="Sponsor principal"
          sub={club.sponsor ? `${club.sponsor.name} · ${fmtExact(club.sponsor.annual)} por año` : 'Sin contrato'}
          onClick={() => setSub('sponsor')}
        />
        {t.namingEnabled ? (
          <JumpRow title="Naming del estadio" sub={club.naming ? `${club.naming.name} · ${fmtExact(club.naming.annual)} por año` : 'Sin contrato'} onClick={() => setSub('naming')} />
        ) : (
          <div className="rounded-xl border border-[#2C2C2E] px-3 py-2.5 text-xs text-[#A1A1AA]">Naming del estadio: desde la {TIERS[namingFrom].name} ({TIERS[namingFrom].code}).</div>
        )}
        {t.bankLoans ? (
          <JumpRow
            title="Préstamo bancario"
            sub={club.loans.length > 0 ? `${club.loans.length} vigente${club.loans.length === 1 ? '' : 's'} · cuota −${fmtExact(weekly)}/sem` : 'Sin préstamos vigentes'}
            onClick={() => setSub('loans')}
          />
        ) : (
          <div className="rounded-xl border border-[#2C2C2E] px-3 py-2.5 text-xs text-[#A1A1AA]">Préstamos: los bancos prestan desde la {TIERS[loansFrom].name} ({TIERS[loansFrom].code}).</div>
        )}
      </div>
      {sub === 'flow' && <DecisionFlow game={game} act={act} say={say} onClose={back} kinds={new Set(['sponsor', 'naming'])} label="Oferta" backLabel="Sponsors" />}
      {sub === 'sponsor' && (
        <Screen title="Sponsor principal" onBack={back} backLabel="Sponsors">
          <ContractCard title="Contrato" c={club.sponsor} empty="Sin sponsor principal: la oferta llega en la pretemporada." />
        </Screen>
      )}
      {sub === 'naming' && (
        <Screen title="Naming del estadio" onBack={back} backLabel="Sponsors">
          <ContractCard title="Contrato" c={club.naming} empty="Sin naming: las ofertas llegan en la pretemporada." />
        </Screen>
      )}
      {sub === 'loans' && (
        <Screen title="Préstamo bancario" onBack={back} backLabel="Sponsors">
          <LoansCard game={game} act={act} say={say} />
        </Screen>
      )}
    </Screen>
  );
}

/**
 * Pestaña Finanzas (0 scroll): alerta de administración, solvencia compacta y 4 saltos a subpantallas
 * (Taquilla y abonos, Ingresos y egresos, Sponsors y préstamos, Control FFP).
 */
export function FinanceTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  const [sub, setSub] = useState<Sub>(null);
  const back = () => setSub(null);
  const commercial = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming').length;
  const pricingPending = game.week === 1 && !game.preseason.pricingDone ? 1 : 0;
  const net = ledgerIncome(club.ledger) - ledgerExpense(club.ledger);
  const ffp = getFfpStatus(game);
  const showFfp = club.tier <= 3;
  const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <AdminAlert club={club} onMarket={() => goTo('mercado')} onLoans={TIERS[club.tier].bankLoans ? () => setSub('sponsors') : null} />
      <SolvencyCompact game={game} club={club} right={<FfpPill game={game} />} />
      <div className="space-y-2">
        <JumpRow
          title="Taquilla y abonos"
          sub={`Entrada ${fmtPrice(sim.ticketPrice)} · ${sim.seasonTicketsSold ? 'abonos vendidos' : 'abonos sin vender'}`}
          count={pricingPending || undefined}
          tone={pricingPending ? 'warn' : undefined}
          onClick={() => setSub('taquilla')}
        />
        <JumpRow title="Ingresos y egresos" sub={`Temporada ${game.season}: ${signedExact(net)}`} tone={net < 0 ? 'bad' : undefined} onClick={() => setSub('ledger')} />
        <JumpRow
          title="Sponsors y préstamos"
          sub={commercial > 0 ? `${commercial} oferta${commercial === 1 ? '' : 's'} por elegir` : club.sponsor ? club.sponsor.name : 'Sin sponsor principal'}
          count={commercial || undefined}
          tone={commercial > 0 ? 'warn' : undefined}
          onClick={() => setSub('sponsors')}
        />
        {showFfp && (
          <JumpRow
            title="Control FFP"
            sub={ffp.applies ? `Déficit ${fmtExact(ffp.accumulatedDeficit)} de ${fmtExact(ffp.allowedLimit)}` : 'Vista previa: rige desde la Championship'}
            tone={ffp.applies && ffp.status !== 'ok' ? (ffp.status === 'breach' ? 'bad' : 'warn') : undefined}
            onClick={() => setSub('ffp')}
          />
        )}
      </div>
      {sub === 'taquilla' && <TaquillaScreen key={`${game.season}:${game.preseason.pricingDone}`} game={game} act={act} say={say} onBack={back} />}
      {sub === 'ledger' && <LedgerScreen game={game} onBack={back} />}
      {sub === 'sponsors' && <SponsorsScreen game={game} act={act} say={say} onBack={back} />}
      {sub === 'ffp' && (
        <Screen title="Control FFP" onBack={back} backLabel="Finanzas">
          <FfpCard game={game} club={club} />
        </Screen>
      )}
    </div>
  );
}
