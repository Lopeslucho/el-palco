import type { TabProps } from '../kit';
import { Card } from '../kit';

/** STUB: pestaña Market. */
export function MarketTab({ game }: TabProps) {
  return <Card title="Market">Semana {game.week}</Card>;
}
