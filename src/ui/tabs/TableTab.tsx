import { useState } from 'react';
import { TIERS, TIER_LIST, userClub, type Tier } from '../../engine';
import type { TabProps } from '../kit';
import { Segmented } from '../finance/Segmented';
import { ContinentalCard, NationalCupCard } from '../table/Cups';
import { UserFixtures } from '../table/Fixtures';
import { AchievementsCard, ClubRecords, GiantKillings, Legends, SeasonHistory, TrophyCase } from '../table/History';
import { PlayoffsCard, SalaryBanner, StandingsTable } from '../table/Standings';

type Section = 'liga' | 'copa' | 'continental' | 'historial';
type HistoryView = 'records' | 'trophies' | 'idols' | 'seasons';

/**
 * Pestaña Tabla: Liga (lista con scroll), Copa y Continental (fijas, 0 scroll) e Historial (lista con scroll y
 * subfiltros Récords y hazañas de Copa, Trofeos y logros, Ídolos y Años (temporadas): 4 rótulos cortos que entran a 320 px).
 */
export function TableTab({ game }: TabProps) {
  const club = userClub(game);
  const [section, setSection] = useState<Section>('liga');
  const [tier, setTier] = useState<Tier>(club.tier);
  const [hist, setHist] = useState<HistoryView>('records');
  return (
    <div className="min-w-0" data-scroll={section === 'liga' || section === 'historial' ? 'allowed' : 'fixed'}>
      <Segmented<Section>
        label="Secciones de Tabla"
        value={section}
        onChange={setSection}
        options={[
          { id: 'liga', label: 'Liga' },
          { id: 'copa', label: 'Copa' },
          { id: 'continental', label: 'Continental' },
          { id: 'historial', label: 'Historial' },
        ]}
      />
      {section === 'liga' && (
        <>
          <SalaryBanner game={game} />
          <Segmented<Tier>
            label="División"
            value={tier}
            onChange={setTier}
            options={TIER_LIST.map((t) => ({ id: t, label: TIERS[t].code, mark: t === club.tier, ariaLabel: `${TIERS[t].name}${t === club.tier ? ' (tu división)' : ''}` }))}
          />
          <StandingsTable game={game} tier={tier} />
          <PlayoffsCard game={game} tier={tier} />
          <UserFixtures game={game} />
        </>
      )}
      {section === 'copa' && <NationalCupCard game={game} />}
      {section === 'continental' && <ContinentalCard game={game} />}
      {section === 'historial' && (
        <>
          <Segmented<HistoryView>
            label="Historial"
            value={hist}
            onChange={setHist}
            options={[
              { id: 'records', label: 'Récords', ariaLabel: 'Récords y hazañas de Copa' },
              { id: 'trophies', label: 'Trofeos', ariaLabel: 'Trofeos y logros' },
              { id: 'idols', label: 'Ídolos' },
              { id: 'seasons', label: 'Años', ariaLabel: 'Temporadas' },
            ]}
          />
          {hist === 'records' && (
            <>
              <ClubRecords game={game} />
              <GiantKillings game={game} />
            </>
          )}
          {hist === 'trophies' && (
            <>
              <TrophyCase game={game} />
              <AchievementsCard game={game} />
            </>
          )}
          {hist === 'idols' && <Legends game={game} />}
          {hist === 'seasons' && <SeasonHistory game={game} />}
        </>
      )}
    </div>
  );
}
