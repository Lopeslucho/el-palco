import { useEffect } from 'react';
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
 */
export function ClosingWizard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const cl = game.closing;
  const step = cl?.step;
  useEffect(() => {
    if (step) window.scrollTo({ top: 0 });
  }, [step]);
  if (!cl) return null;
  const idx = STEPS.findIndex((s) => s.id === cl.step);
  const current = STEPS[idx];
  const u = userClub(game);
  const props = { game, cl, act, say };

  return (
    <div className="min-w-0 text-[#F5F5F7]">
      <div
        className="mb-3 rounded-xl border border-[#2C2C2E] px-3 py-2.5"
        style={{ backgroundImage: `linear-gradient(135deg, ${tint(u.primary, 0.2)}, ${tint(u.primary, 0.06)})` }}
      >
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
          Cierre de la temporada <span className="tabular-nums">{cl.season}</span>
        </div>
        <h1 className="font-display text-2xl font-bold uppercase leading-tight">
          Paso <span className="tabular-nums">{idx + 1}</span> de <span className="tabular-nums">{STEPS.length}</span> · {current?.label}
        </h1>
        <ol className="mt-2 grid grid-cols-4 gap-1" aria-label="Pasos del cierre">
          {STEPS.map((s, i) => {
            const state = i < idx ? 'done' : i === idx ? 'current' : 'next';
            return (
              <li key={s.id} aria-current={state === 'current' ? 'step' : undefined} className="min-w-0">
                <div className={`h-1 rounded-full ${state === 'next' ? 'bg-[#2C2C2E]' : 'bg-[#10B981]'}`} />
                <div className={`mt-1 text-[10px] font-semibold uppercase leading-tight ${state === 'current' ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'}`}>
                  <span className="block tabular-nums">{state === 'done' ? '✓' : i + 1}</span>
                  <span className="block break-words">{s.label}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {cl.step === 'STEP_1_VERDICT' && <VerdictStep {...props} />}
      {cl.step === 'STEP_2_SQUAD' && <ContractsStep {...props} />}
      {cl.step === 'STEP_3_YOUTH' && <YouthStep key={cl.youth.map((p) => p.id).join('-')} {...props} />}
      {cl.step === 'STEP_4_SUMMARY' && <SummaryStep {...props} />}
    </div>
  );
}
