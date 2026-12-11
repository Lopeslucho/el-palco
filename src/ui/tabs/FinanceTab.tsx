import type { TabProps } from '../kit';
import { Card } from '../kit';

/** STUB: pestaña Finance. */
export function FinanceTab({ game }: TabProps) {
  return <Card title="Finance">Semana {game.week}</Card>;
}
