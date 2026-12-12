import type { TabProps } from '../kit';
import { Bandeja } from '../club/Bandeja';
import { NextMatch } from '../club/NextMatch';
import { ManagerCard } from '../club/ManagerCard';
import { StadiumCard } from '../club/StadiumCard';

/**
 * Pestaña Club (centro de mando): bandeja de decisiones, próximo partido, DT y estadio.
 * La directiva se cambia en Mercado, el techo de hinchada está en Finanzas y la historia en Tabla.
 */
export function ClubTab({ game, act, say, goTo }: TabProps) {
  return (
    <div className="min-w-0 tabular-nums">
      <Bandeja game={game} act={act} say={say} goTo={goTo} />
      <NextMatch game={game} />
      <ManagerCard game={game} act={act} say={say} />
      <StadiumCard game={game} act={act} say={say} />
    </div>
  );
}
