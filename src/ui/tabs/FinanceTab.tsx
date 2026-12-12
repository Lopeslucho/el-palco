import { useState } from 'react';
import { TIERS, userClub } from '../../engine';
import type { TabProps } from '../kit';
import { ContractsSection } from '../finance/Contracts';
import { FanCeiling } from '../finance/FanCeiling';
import { FfpCard } from '../finance/FfpCard';
import { LedgerChart } from '../finance/LedgerChart';
import { PricingSimulator } from '../finance/PricingSimulator';
import { Segmented } from '../finance/Segmented';
import { AdminAlert, AnnualProjection, SolvencyPanel } from '../finance/Solvency';

type Section = 'resumen' | 'taquilla' | 'contratos';

/** Pestaña Finanzas: solvencia y libro mayor, taquilla y abonos, contratos comerciales y préstamos. */
export function FinanceTab({ game, act, say, goTo }: TabProps) {
  const club = userClub(game);
  const commercial = game.decisions.filter((d) => d.kind === 'sponsor' || d.kind === 'naming').length;
  const pricingPending = game.week === 1 && !game.preseason.pricingDone ? 1 : 0;
  const [section, setSection] = useState<Section>(() => (commercial > 0 ? 'contratos' : pricingPending > 0 ? 'taquilla' : 'resumen'));
  const loans = TIERS[club.tier].bankLoans;
  return (
    <>
      <AdminAlert club={club} onMarket={() => goTo('mercado')} onLoans={loans ? () => setSection('contratos') : null} />
      <Segmented<Section>
        label="Secciones de Finanzas"
        value={section}
        onChange={setSection}
        options={[
          { id: 'resumen', label: 'Resumen' },
          { id: 'taquilla', label: 'Taquilla', badge: pricingPending },
          { id: 'contratos', label: 'Contratos', badge: commercial },
        ]}
      />
      {section === 'resumen' && (
        <>
          <SolvencyPanel game={game} club={club} />
          <LedgerChart ledger={club.ledger} season={game.season} />
          <FfpCard game={game} club={club} />
          <AnnualProjection club={club} />
        </>
      )}
      {section === 'taquilla' && (
        <>
          <PricingSimulator key={`${game.season}:${game.preseason.pricingDone}`} game={game} act={act} say={say} />
          <FanCeiling game={game} />
        </>
      )}
      {section === 'contratos' && <ContractsSection game={game} act={act} say={say} />}
    </>
  );
}
