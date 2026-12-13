import { userClub, type ClosingStep, type Game } from '../../engine';
import { tint, type Act, type Say } from '../kit';
import { ContractsStep } from './ContractsStep';
import { SummaryStep } from './SummaryStep';
import { VerdictStep } from './VerdictStep';
import { YouthStep } from './YouthStep';

const STEPS: { id: ClosingStep; label: string }[] = [
  { id: 'STEP_1_VERDICT', label: 'Veredicto' },
  { id: 'STEP_2_SQUAD', label: 'Contratos' },
  { id: 'STEP_3_YOUTH', label: 'Cantera' },
  { id: 'STEP_4_SUMMARY', label: 'Resumen' },
];

/**
 * Asistente de cierre de temporada en 4 pasos, a pantalla completa mientras exista `game.closing`.
 * 100 % manual: cada paso avanza con advanceClosing (nunca en modo automático) y el motor frena si falta decidir algo.
 * Cada paso entra deslizándose desde la derecha, como el pase de una ceremonia.
 */
export function ClosingWizard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const cl = game.closing;
  if (!cl) return null;
  const idx = STEPS.findIndex((s) => s.id === cl.step);
  const current = STEPS[idx];
  const u = userClub(game);
  const props = { game, cl, act, say };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col text-ink">
      <div
        className="surface mb-2 shrink-0 rounded-2xl px-3.5 pb-2.5 pt-2"
        style={{ backgroundImage: `linear-gradient(135deg, ${tint(u.primary, 0.22)}, ${tint(u.primary, 0.04)} 70%)` }}
      >
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <h1 className="min-w-0 truncate font-display text-xl font-bold uppercase leading-tight tracking-wide">
            <span className="text-mute">
              Paso <span className="tabular-nums">{idx + 1}</span>/<span className="tabular-nums">{STEPS.length}</span> ·{' '}
            </span>
            <span key={current?.id} className="inline-block animate-enter-up">
              {current?.label}
            </span>
          </h1>
          <span className="label shrink-0">
            Cierre <span className="tabular-nums">T{cl.season}</span>
          </span>
        </div>
        <ol className="mt-2 grid grid-cols-4 gap-1.5" aria-label="Pasos del cierre">
          {STEPS.map((s, i) => {
            const state = i < idx ? 'done' : i === idx ? 'current' : 'next';
            return (
              <li
                key={s.id}
                aria-current={state === 'current' ? 'step' : undefined}
                aria-label={`${s.label}${state === 'done' ? ' (hecho)' : ''}`}
                className="min-w-0"
              >
                <div className="h-1 overflow-hidden rounded-full bg-line">
                  {state !== 'next' && <div className={`h-full rounded-full ${state === 'current' ? 'animate-enter bg-accent' : 'bg-ink/45'}`} />}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Sin transform en este contenedor: las subpantallas (position: fixed) quedan como hermanas del cuerpo animado. */}
      <div key={cl.step} className="flex min-h-0 flex-1 flex-col">
        {cl.step === 'STEP_1_VERDICT' && <VerdictStep {...props} />}
        {cl.step === 'STEP_2_SQUAD' && <ContractsStep {...props} />}
        {cl.step === 'STEP_3_YOUTH' && <YouthStep key={cl.youth.map((p) => p.id).join('-')} {...props} />}
        {cl.step === 'STEP_4_SUMMARY' && <SummaryStep {...props} />}
      </div>
    </div>
  );
}
