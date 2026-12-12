import { useState } from 'react';
import { TIERS, userClub } from '../../engine';
import { JumpTile, type TabProps } from '../kit';
import { NextMatch } from '../club/NextMatch';
import { ManagerScreen, managerSummary } from '../club/ManagerCard';
import { WorksScreen, stadiumLevel, worksSummary } from '../club/StadiumCard';
import { StadiumVisual } from '../StadiumVisual';
import { flowItems } from '../decisions/flow';
import { Crest } from '../Crest';

/**
 * Pestaña Club (centro de mando, 0 scroll): escenario del estadio con nombre y división, próximo partido compacto y
 * grilla 2×2 de saltos (DT, Estadio y obras, Pendientes, Noticias).
 */
export function ClubTab({ game, act, say, openFlow, openNews, unread }: TabProps) {
  const club = userClub(game);
  const [screen, setScreen] = useState<'dt' | 'works' | null>(null);
  const dt = managerSummary(game);
  const works = worksSummary(club);
  const pending = flowItems(game);
  const urgent = pending.filter((p) => p.weeksLeft !== null && p.weeksLeft <= 1).length;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <div className="relative shrink-0 overflow-hidden rounded-xl">
        <StadiumVisual level={stadiumLevel(club)} primary={club.primary} className="h-[104px]" />
        <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-center gap-2 bg-gradient-to-t from-[#121212]/95 to-transparent px-2.5 pb-1.5 pt-5">
          <Crest crest={club.crest} size={28} />
          <div className="min-w-0">
            <div className="truncate font-display text-lg font-bold leading-tight text-[#F5F5F7]">{club.name}</div>
            <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              N{club.tier} · {TIERS[club.tier].name}
            </div>
          </div>
        </div>
      </div>
      <NextMatch game={game} />
      <div className="grid shrink-0 grid-cols-2 gap-2">
        <JumpTile title="Director técnico" value={dt.name} sub={dt.sub} tone={dt.tone} onClick={() => setScreen('dt')} />
        <JumpTile title="Estadio y obras" value={works.value} sub={works.sub} tone={works.tone} onClick={() => setScreen('works')} />
        <JumpTile
          title="Pendientes"
          value={pending.length > 0 ? `${pending.length} por resolver` : 'Al día'}
          sub={pending.length > 0 ? (urgent > 0 ? `${urgent} vence${urgent === 1 ? '' : 'n'} esta semana` : 'Resolver uno por uno') : 'Nada que decidir'}
          tone={pending.length > 0 ? (urgent > 0 ? 'bad' : 'warn') : 'good'}
          badge={pending.length}
          onClick={openFlow}
          disabled={pending.length === 0}
        />
        <JumpTile
          title="Noticias"
          value={unread > 0 ? `${unread} sin leer` : 'Al día'}
          sub={game.news.length > 0 ? 'Último resultado y avisos' : 'Sin noticias'}
          badge={unread}
          onClick={openNews}
        />
      </div>
      {screen === 'dt' && <ManagerScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
      {screen === 'works' && <WorksScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
    </div>
  );
}
