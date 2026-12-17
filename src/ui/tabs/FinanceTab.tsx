import { useState } from 'react';
import { TIERS, annualCosts, getFfpStatus, getPricingSimulation, ledgerExpense, ledgerIncome, loanInterestAhead, projectAnnual, userClub, type Game } from '../../engine';
import { JumpRow, Screen, type Act, type Say, type TabProps } from '../kit';
import { ContractCard, LoansScreen } from '../finance/Contracts';
import { FfpCard } from '../finance/FfpCard';
import { FinTile } from '../finance/FinTile';
import { LedgerChart, LedgerTable } from '../finance/LedgerChart';
import { TaquillaScreen } from '../finance/PricingSimulator';
import { Segmented } from '../finance/Segmented';
import { AnnualProjection, SolvencyHero, WeeklyBreakdown } from '../finance/Solvency';
import { Meter, SplitMeter, type Tone } from '../finance/Bars';
import { fmtExact, fmtPrice, pct, signedExact, signedMoney } from '../finance/format';
import { DecisionFlow } from '../decisions/DecisionFlow';

type Sub = 'taquilla' | 'ledger' | 'sponsors' | 'ffp' | null;
type LedgerView = 'temporada' | 'semana' | 'anual';

const FFP_STATE: Record<'ok' | 'warning' | 'breach', { label: string; tone: Tone }> = {
  ok: { label: 'En regla', tone: 'ok' },
  warning: { label: 'En riesgo', tone: 'warn' },
  breach: { label: 'Excedido', tone: 'bad' },
};

/**
 * Subpantalla «Ingresos y egresos». Las subpantallas hijas (la tabla del libro) se dibujan como hermanas, no
 * dentro de esta: la animación de entrada de Screen crea un bloque contenedor que las atraparía.
 */
function LedgerScreen({ game, initial, onBack }: { game: Game; initial: LedgerView; onBack: () => void }) {
  const club = userClub(game);
  const [view, setView] = useState<LedgerView>(initial);
  const [table, setTable] = useState(false);
  return (
    <>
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
        {view === 'temporada' && <LedgerChart key="t" ledger={club.ledger} season={game.season} onTable={() => setTable(true)} />}
        {view === 'semana' && <WeeklyBreakdown key="s" game={game} club={club} />}
        {view === 'anual' && <AnnualProjection key="a" club={club} />}
      </Screen>
      {table && (
        <Screen title={`Libro · temporada ${game.season}`} onBack={() => setTable(false)} backLabel="Ingresos" scroll>
          <LedgerTable ledger={club.ledger} season={game.season} />
        </Screen>
      )}
    </>
  );
}

/** Aviso de algo que todavía no rige en la división del club (sin acción). */
function Locked({ children }: { children: string }) {
  return <div className="rounded-2xl border border-dashed border-line px-3.5 py-3 text-xs text-mute">{children}</div>;
}

function SponsorsScreen({ game, act, say, onBack, start = null }: { game: Game; act: Act; say: Say; onBack: () => void; start?: 'loans' | null }) {
  const club = userClub(game);
  const t = TIERS[club.tier];
  const [sub, setSub] = useState<'flow' | 'sponsor' | 'naming' | 'loans' | null>(start);
  const pending = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming' || d.kind === 'sponsorPoach').length;
  const namingFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].namingEnabled) ?? 4;
  const loansFrom = ([6, 5, 4, 3, 2, 1] as const).find((x) => TIERS[x].bankLoans) ?? 4;
  const weekly = club.loans.reduce((s, l) => s + l.weekly, 0);
  const back = () => setSub(null);
  return (
    <>
      <Screen title="Sponsors y préstamos" onBack={onBack} backLabel="Finanzas">
        <div className="stagger space-y-2">
          {pending > 0 && <JumpRow title="Ofertas comerciales" sub="Elegir una por una" count={pending} tone="warn" onClick={() => setSub('flow')} />}
          <JumpRow
            title="Sponsor principal"
            sub={club.sponsor ? `${club.sponsor.name} · ${fmtExact(club.sponsor.annual)} por año` : 'Sin contrato'}
            onClick={() => setSub('sponsor')}
          />
          {t.namingEnabled ? (
            <JumpRow title="Naming del estadio" sub={club.naming ? `${club.naming.name} · ${fmtExact(club.naming.annual)} por año` : 'Sin contrato'} onClick={() => setSub('naming')} />
          ) : (
            <Locked>{`Naming del estadio: desde la ${TIERS[namingFrom].name} (${TIERS[namingFrom].code}).`}</Locked>
          )}
          {t.bankLoans ? (
            <JumpRow
              title="Préstamo bancario"
              sub={club.loans.length > 0 ? `${club.loans.length} vigente${club.loans.length === 1 ? '' : 's'} · cuota −${fmtExact(weekly)}/sem` : 'Sin préstamos vigentes'}
              onClick={() => setSub('loans')}
            />
          ) : (
            <Locked>{`Préstamos: los bancos prestan desde la ${TIERS[loansFrom].name} (${TIERS[loansFrom].code}).`}</Locked>
          )}
        </div>
      </Screen>
      {/* Subpantallas hijas como hermanas (no anidadas): ver LedgerScreen. */}
      {sub === 'flow' && <DecisionFlow game={game} act={act} say={say} onClose={back} kinds={new Set(['sponsor', 'naming', 'sponsorPoach'])} label="Oferta" backLabel="Sponsors" />}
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
      {sub === 'loans' && <LoansScreen game={game} act={act} say={say} onBack={start === 'loans' ? onBack : back} backLabel={start === 'loans' ? 'Finanzas' : 'Sponsors'} />}
    </>
  );
}

/**
 * Pestaña Finanzas (0 scroll): panel de solvencia con la caja como cifra protagonista (y la alerta de
 * administración integrada) y 4 mosaicos de salto con medidor: Ingresos y egresos, Taquilla, Sponsors y
 * Control FFP (o Proyección anual donde no rige el FFP).
 */
export function FinanceTab({ game, act, say, goTo, openRescue }: TabProps) {
  const club = userClub(game);
  const [sub, setSub] = useState<Sub>(null);
  const [ledgerView, setLedgerView] = useState<LedgerView>('temporada');
  const [loansFirst, setLoansFirst] = useState(false);
  const back = () => {
    setSub(null);
    setLoansFirst(false);
  };
  const openLedger = (v: LedgerView) => {
    setLedgerView(v);
    setSub('ledger');
  };
  const commercial = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming' || d.kind === 'sponsorPoach').length;
  const pricingPending = game.week === 1 && !game.preseason.pricingDone ? 1 : 0;
  const totalIn = ledgerIncome(club.ledger);
  const totalOut = ledgerExpense(club.ledger);
  const net = totalIn - totalOut;
  const ffp = getFfpStatus(game);
  const showFfp = club.tier <= 3;
  const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
  const loanWeekly = club.loans.reduce((s, l) => s + l.weekly, 0);
  const used = ffp.allowedLimit > 0 ? ffp.accumulatedDeficit / ffp.allowedLimit : ffp.accumulatedDeficit > 0 ? 1 : 0;
  const ffpState = FFP_STATE[ffp.status];
  const annualMargin = showFfp ? 0 : projectAnnual(club).total - annualCosts(club) - loanInterestAhead(club);
  const sponsorSub =
    commercial > 0
      ? `${commercial} oferta${commercial === 1 ? '' : 's'} por elegir`
      : loanWeekly > 0
        ? `Préstamo −${fmtExact(loanWeekly)}/sem`
        : club.sponsor
          ? `${fmtExact(club.sponsor.annual)} por año`
          : 'Llega en pretemporada';
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <SolvencyHero
        game={game}
        club={club}
        onMarket={() => goTo('mercado')}
        onRescue={openRescue}
        onLoans={
          TIERS[club.tier].bankLoans
            ? () => {
                setLoansFirst(true);
                setSub('sponsors');
              }
            : null
        }
      />
      <div className="stagger grid shrink-0 grid-cols-2 gap-2.5">
        <FinTile
          title="Resultado"
          ariaLabel="Ingresos y egresos"
          value={signedExact(net)}
          valueTone={net < 0 ? 'bad' : undefined}
          sub={`Temporada ${game.season}`}
          meter={<SplitMeter left={totalIn} right={totalOut} />}
          onClick={() => openLedger('temporada')}
        />
        <FinTile
          title="Taquilla"
          ariaLabel="Taquilla y abonos"
          value={fmtPrice(sim.ticketPrice)}
          sub={pricingPending ? 'Precios sin fijar' : `Ocupación ${pct(sim.occupancy)}`}
          subTone={pricingPending ? 'warn' : undefined}
          badge={pricingPending}
          meter={<Meter ratio={sim.occupancy} tone="info" />}
          onClick={() => setSub('taquilla')}
        />
        <FinTile
          title="Sponsors"
          ariaLabel="Sponsors y préstamos"
          value={club.sponsor ? club.sponsor.name : 'Sin sponsor'}
          textValue
          sub={sponsorSub}
          subTone={commercial > 0 ? 'warn' : undefined}
          badge={commercial}
          onClick={() => setSub('sponsors')}
        />
        {showFfp ? (
          <FinTile
            title="Control FFP"
            value={ffp.applies ? ffpState.label : 'Vista previa'}
            valueTone={ffp.applies && ffp.status !== 'ok' ? ffpState.tone : undefined}
            sub={ffp.applies ? `Déficit: ${pct(used)} del límite` : `Rige desde la ${TIERS[2].code}`}
            meter={ffp.applies ? <Meter ratio={used} tone={ffpState.tone} /> : undefined}
            onClick={() => setSub('ffp')}
          />
        ) : (
          <FinTile
            title="Proyección"
            ariaLabel="Proyección anual"
            value={signedMoney(annualMargin)}
            valueTone={annualMargin < 0 ? 'bad' : undefined}
            sub="Margen operativo"
            onClick={() => openLedger('anual')}
          />
        )}
      </div>
      {sub === 'taquilla' && <TaquillaScreen key={`${game.season}:${game.preseason.pricingDone}`} game={game} act={act} say={say} onBack={back} />}
      {sub === 'ledger' && <LedgerScreen game={game} initial={ledgerView} onBack={back} />}
      {sub === 'sponsors' && <SponsorsScreen game={game} act={act} say={say} onBack={back} start={loansFirst ? 'loans' : null} />}
      {sub === 'ffp' && (
        <Screen title="Control FFP" onBack={back} backLabel="Finanzas">
          <FfpCard game={game} club={club} />
        </Screen>
      )}
    </div>
  );
}
