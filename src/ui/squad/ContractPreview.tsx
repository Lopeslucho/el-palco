import { CALENDAR, fmtWeekly, getContractNegotiationPreview, type Decision, type Game, type PlayerMood, type PlayerResponse } from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { qualitative, resolveWith } from '../decisions/DecisionCard';

const RESPONSE_TONE: Record<PlayerResponse, 'good' | 'warn' | 'bad'> = { Acepta: 'good', 'Lo duda': 'warn', Rechaza: 'bad' };
const MOOD_TONE: Record<PlayerMood, 'good' | 'neutral' | 'bad'> = { Contento: 'good', Conforme: 'neutral', Dolido: 'bad' };

function delta(n: number): string {
  if (n === 0) return 'igual que hoy';
  return `${n > 0 ? '+' : '−'}${fmtWeekly(Math.abs(n))}`;
}

/** Línea de contexto de la renovación: lo que pide contra lo que cobra hoy. */
export function RenewalAsk({ game, playerId }: { game: Game; playerId: number }) {
  const prev = getContractNegotiationPreview(game, playerId);
  if (!prev) return null;
  // Sin montos: cada oferta de abajo ya muestra su sueldo exacto y la diferencia con lo de hoy.
  const want = prev.ask > prev.currentWage * 1.005 ? 'Pide una suba' : prev.ask < prev.currentWage * 0.995 ? 'Aceptaría cobrar menos' : 'Pide seguir con el mismo sueldo';
  return (
    <p className="text-xs text-[#A1A1AA]">
      <b className="text-[#F5F5F7]">{want}</b>
      {prev.starter ? ' · titular' : ''}
    </p>
  );
}

/**
 * Ofertas de renovación con su sueldo semanal exacto (getContractNegotiationPreview) y la respuesta del jugador como etiqueta.
 * Con una decisión de renovación pendiente, cada fila es un botón de ≥48 px que la resuelve; si no, es informativa.
 */
export function RenewalOptions({ game, playerId, renewal, act, say, onDone }: { game: Game; playerId: number; renewal: Decision | null; act: Act; say: Say; onDone?: () => void }) {
  const prev = getContractNegotiationPreview(game, playerId);
  if (!prev) return null;
  const actionable = new Set(renewal?.options.map((o) => o.id) ?? []);
  const resolve = (option: string) => {
    if (!renewal) return;
    resolveWith(act, say, renewal.id, option);
    onDone?.();
  };
  const release = renewal?.options.find((o) => o.id === 'release');
  const player = game.clubs[game.userId]?.squad.find((x) => x.id === playerId);
  return (
    <div className="space-y-1.5">
      {prev.options.map((o) => {
        const can = actionable.has(o.id);
        const body = (
          <>
            <span className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold text-[#F5F5F7]">{o.label}</span>
              <span className="flex shrink-0 gap-1">
                <Pill tone={RESPONSE_TONE[o.response]}>{o.response}</Pill>
                <Pill tone={MOOD_TONE[o.mood]}>{o.mood}</Pill>
              </span>
            </span>
            <span className="block truncate text-xs tabular-nums text-[#A1A1AA]">
              <b className="text-[#F5F5F7]">{fmtWeekly(o.wage)}</b> ({delta(o.weeklyDelta)}) · {o.yearsMin}–{o.yearsMax} años
            </span>
          </>
        );
        return can ? (
          <button
            key={o.id}
            type="button"
            onClick={() => resolve(o.id)}
            className="block min-h-[48px] w-full min-w-0 rounded-lg border border-[#10B981]/40 bg-[#1C1C1E] px-3 py-1.5 text-left active:bg-[#2C2C2E]"
          >
            {body}
          </button>
        ) : (
          <div key={o.id} className="min-h-[48px] rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-1.5">
            {body}
          </div>
        );
      })}
      {release && (
        <button
          type="button"
          onClick={() => resolve('release')}
          className="block min-h-[48px] w-full min-w-0 rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-1.5 text-left active:bg-[#2C2C2E]"
        >
          <span className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="truncate text-sm font-semibold text-[#F5F5F7]">{release.label}</span>
            {player && <span className="shrink-0 text-xs font-bold tabular-nums text-[#F5F5F7]">Sueldos −{fmtWeekly(player.wage)}</span>}
          </span>
          <span className="block truncate text-xs text-[#A1A1AA]">{qualitative(release.consequence)}</span>
        </button>
      )}
    </div>
  );
}

/** Nota corta de cuándo se abre la renovación (para la ficha cuando no hay decisión pendiente). */
export function renewalNote(years: number): string {
  return years > 1
    ? `Informativo: la renovación se abre en su último año de contrato, desde la semana ${CALENDAR.renewalFrom}, o en el cierre.`
    : `Informativo: la renovación se abre desde la semana ${CALENDAR.renewalFrom} o en el cierre de temporada.`;
}
