import { soldOutInfo, type MatchResult } from '../../engine';
import { Pill } from '../kit';
import { fmtInt } from './parts';

type Gate = Pick<MatchResult, 'attendance' | 'capacity' | 'demand'>;

/** Info de entradas agotadas solo si el partido es de local del usuario con taquilla y se llenó; si no, null. */
export function soldOutOf(m: Gate | null | undefined, userIsHome: boolean): { turnedAway: number } | null {
  if (!m || !userIsHome) return null;
  const s = soldOutInfo(m);
  return s.soldOut ? { turnedAway: s.turnedAway } : null;
}

/** Línea sobre el público que quedó sin entrada (una sola vez por pantalla). */
export const turnedAwayText = (n: number): string =>
  n === 1 ? 'Quedó 1 hincha afuera: ampliar tribunas sumaría taquilla.' : `Quedaron ${fmtInt(n)} hinchas afuera: ampliar tribunas sumaría taquilla.`;

/** Indicador "ENTRADAS AGOTADAS" y, si hubo gente afuera, una línea breve que apunta a Estadio y obras → Tribunas. */
export function SoldOutNote({ turnedAway }: { turnedAway: number }) {
  return (
    <div className="min-w-0">
      <Pill tone="good">
        <span className="uppercase tracking-wider">Entradas agotadas</span>
      </Pill>
      {turnedAway > 0 && <p className="mt-1 text-[11px] leading-snug text-mute">{turnedAwayText(turnedAway)}</p>}
    </div>
  );
}
