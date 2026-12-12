import {
  CALENDAR,
  addNews,
  fmtWeekly,
  getContractNegotiationPreview,
  resolveDecision,
  type Decision,
  type Game,
  type PlayerMood,
  type PlayerResponse,
} from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { qualitative } from '../decisions/DecisionCard';

const RESPONSE_TONE: Record<PlayerResponse, 'good' | 'warn' | 'bad'> = { Acepta: 'good', 'Lo duda': 'warn', Rechaza: 'bad' };
const MOOD_TONE: Record<PlayerMood, 'good' | 'neutral' | 'bad'> = { Contento: 'good', Conforme: 'neutral', Dolido: 'bad' };

function delta(n: number): string {
  if (n === 0) return 'igual que hoy';
  return `${n > 0 ? '+' : '−'}${fmtWeekly(Math.abs(n))}`;
}

/**
 * «Renovar contrato»: cada oferta posible con su sueldo semanal exacto (getContractNegotiationPreview)
 * y la respuesta del jugador como etiqueta. Si hay una decisión de renovación pendiente, cada opción es un botón
 * que la resuelve; si no, es informativa.
 */
export function ContractPreview({ game, playerId, renewal, act, say }: { game: Game; playerId: number; renewal: Decision | null; act: Act; say: Say }) {
  const prev = getContractNegotiationPreview(game, playerId);
  if (!prev) return null;
  const actionable = new Set(renewal?.options.map((o) => o.id) ?? []);
  const resolve = (option: string) => {
    if (!renewal) return;
    say(
      act((g) => {
        const msg = resolveDecision(g, renewal.id, option);
        addNews(g, msg);
        return msg;
      }),
    );
  };
  const release = renewal?.options.find((o) => o.id === 'release');
  const player = game.clubs[game.userId]?.squad.find((x) => x.id === playerId);
  return (
    <div>
      <p className="mb-2 text-xs text-[#A1A1AA]">
        Pide <b className="tabular-nums text-[#F5F5F7]">{fmtWeekly(prev.ask)}</b> · hoy cobra <span className="tabular-nums">{fmtWeekly(prev.currentWage)}</span>
        {prev.starter ? ' · titular' : ''}
      </p>
      <ul className="space-y-1.5">
        {prev.options.map((o) => {
          const can = actionable.has(o.id);
          const body = (
            <>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold text-[#F5F5F7]">{o.label}</span>
                <span className="flex shrink-0 gap-1">
                  <Pill tone={RESPONSE_TONE[o.response]}>{o.response}</Pill>
                  <Pill tone={MOOD_TONE[o.mood]}>{o.mood}</Pill>
                </span>
              </div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#F5F5F7]">
                {fmtWeekly(o.wage)} <span className="text-xs font-normal text-[#A1A1AA]">({delta(o.weeklyDelta)})</span>
              </div>
              <div className="text-xs tabular-nums text-[#A1A1AA]">
                {o.yearsMin}–{o.yearsMax} años{o.note ? ` · ${o.note}` : ''}
              </div>
            </>
          );
          return (
            <li key={o.id}>
              {can ? (
                <button
                  type="button"
                  onClick={() => resolve(o.id)}
                  className="block min-h-[44px] w-full rounded-lg border border-[#10B981]/40 bg-[#121212] px-2.5 py-2 text-left"
                >
                  {body}
                  <div className="mt-1 text-xs font-semibold text-[#10B981]">Ofrecer este contrato</div>
                </button>
              ) : (
                <div className="rounded-lg border border-[#2C2C2E] bg-[#121212] px-2.5 py-2">{body}</div>
              )}
            </li>
          );
        })}
        {release && (
          <li>
            <button
              type="button"
              onClick={() => resolve('release')}
              className="block min-h-[44px] w-full rounded-lg border border-[#2C2C2E] bg-[#121212] px-2.5 py-2 text-left"
            >
              <div className="text-sm font-semibold text-[#F5F5F7]">{release.label}</div>
              <div className="text-xs text-[#A1A1AA]">{qualitative(release.consequence)}</div>
              {player && <div className="text-xs font-semibold tabular-nums text-[#F5F5F7]">Sueldos −{fmtWeekly(player.wage)} desde la próxima temporada</div>}
            </button>
          </li>
        )}
      </ul>
      <p className="mt-2 text-[11px] text-[#A1A1AA]">
        {renewal
          ? '«Lo duda» depende del azar. Los años se definen al firmar. Si no decidís antes del cierre, se decide en el paso de contratos del cierre de temporada.'
          : player && player.years > 1
            ? `Informativo: le quedan ${player.years} años. La renovación se abre en su último año de contrato, desde la semana ${CALENDAR.renewalFrom}, o en el cierre de temporada.`
            : `Informativo: la renovación se abre desde la semana ${CALENDAR.renewalFrom} para contratos en su último año, o en el cierre de temporada.`}
      </p>
    </div>
  );
}
