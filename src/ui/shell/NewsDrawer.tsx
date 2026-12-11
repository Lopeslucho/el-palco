import type { Game } from '../../engine';
import { Sheet } from '../kit';

/** STUB (agente Shell): cajón de noticias (campana), más nuevas primero. */
export function NewsDrawer({ game, open, onClose }: { game: Game; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Noticias">
      <ul className="space-y-1 text-sm">
        {[...game.news].reverse().map((n, i) => (
          <li key={i}>{n.text}</li>
        ))}
      </ul>
    </Sheet>
  );
}
