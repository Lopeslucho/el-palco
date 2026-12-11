import type { TabProps } from '../kit';
import { Card } from '../kit';

/** STUB: pestaña Table. */
export function TableTab({ game }: TabProps) {
  return <Card title="Table">Semana {game.week}</Card>;
}
