import { useState } from 'react';
import { TIERS, TIER_LIST, userClub, type Tier } from '../../engine';
import type { TabProps } from '../kit';
import { Segmented } from '../finance/Segmented';
import { ContinentalCard, NationalCupCard } from '../table/Cups';
import { UserFixtures } from '../table/Fixtures';
import { AchievementsCard, ClubRecords, GiantKillings, Legends, SeasonHistory, TrophyCase } from '../table/History';
import { PlayoffsCard, SalaryBanner, StandingsTable } from '../table/Standings';

type Section = 'liga' | 'copa' | 'continental' | 'historial';

/** Pestaña Tabla: liga (posiciones, play-offs y partidos), copas e historial del club. */
export function TableTab({ game }: TabProps) {
  const club = userClub(game);
  const [section, setSection] = useState<Section>('liga');
  const [tier, setTier] = useState<Tier>(club.tier);
  return (
    <>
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
          <ClubRecords game={game} />
          <TrophyCase game={game} />
          <GiantKillings game={game} />
          <Legends game={game} />
          <AchievementsCard game={game} />
          <SeasonHistory game={game} />
        </>
      )}
    </>
  );
}
