import type { TabProps } from '../kit';
import { Card } from '../kit';

/** STUB: pestaña Squad. */
export function SquadTab({ game }: TabProps) {
  return <Card title="Squad">Semana {game.week}</Card>;
}
