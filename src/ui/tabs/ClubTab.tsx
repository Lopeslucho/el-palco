import type { TabProps } from '../kit';
import { Card } from '../kit';

/** STUB: pestaña Club. */
export function ClubTab({ game }: TabProps) {
  return <Card title="Club">Semana {game.week}</Card>;
}
