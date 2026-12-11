import { userClub, type Game } from '../../engine';
import { weekLabel } from '../kit';

/** STUB (agente Shell): encabezado con escudo, club, división, semana, KPIs, campana y ajustes. */
export function Header({ game, unread, onBell, onSettings }: { game: Game; unread: number; onBell: () => void; onSettings: () => void }) {
  const club = userClub(game);
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-[#2C2C2E] bg-[#121212] px-3 py-2">
      <div className="min-w-0 flex-1 truncate font-display text-lg font-bold uppercase">{club.name}</div>
      <div className="text-xs text-neutral-400">{weekLabel(game.week)}</div>
      <button type="button" className="min-h-[44px] min-w-[44px]" onClick={onBell} aria-label="Noticias">
        🔔{unread > 0 ? unread : ''}
      </button>
      <button type="button" className="min-h-[44px] min-w-[44px]" onClick={onSettings} aria-label="Ajustes">
        ⚙
      </button>
    </header>
  );
}
