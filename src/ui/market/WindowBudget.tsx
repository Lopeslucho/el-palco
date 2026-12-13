/**
 * Presupuesto de la ventana del DT en 4 escalones (Austeridad, Bajo, Medio, Alto). Se elige al abrir cada ventana
 * (Sem 1 y Sem 24): con ese techo el DT arma sus pedidos en el momento. Cifras exactas del motor
 * (getWindowBudgetOptions); un escalón que la caja, el FFP o la confianza del DT no permiten queda deshabilitado.
 */
import { CALENDAR, TIERS, currentWindow, getWindowBudgetOptions, setWindowBudget, userClub, type BudgetTier, type Game } from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../finance/format';

/** «Ventana de verano · Sem 1–4» / «Ventana de invierno · Sem 24–27». */
export function windowName(week: number): string {
  const i = currentWindow(week) ?? 0;
  const [a, b] = CALENDAR.windows[i];
  return `Ventana de ${i === 0 ? 'verano' : 'invierno'} · Sem ${a}–${b}`;
}

/** Los 4 escalones como botones grandes (≥56 px). Al elegir, el DT pide sus refuerzos en el momento. */
export function BudgetTierList({ game, act, say, onPicked }: { game: Game; act: Act; say: Say; onPicked: (tier: BudgetTier) => void }) {
  const club = userClub(game);
  const paid = TIERS[club.tier].paidTransfers;
  const opts = getWindowBudgetOptions(game);
  let lastCap = -1;
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label="Presupuesto de la ventana">
      {opts.map((o) => {
        const [lo, hi] = o.proposals;
        // La masa salarial se muestra solo cuando cambia respecto del escalón anterior (sin montos repetidos).
        const cap = o.wageCap !== lastCap ? `masa hasta ${fmtExactWeekly(o.wageCap)}` : 'misma masa';
        lastCap = o.wageCap;
        // Sin traspasos pagos (N6–N5) el techo es £0 en todos: lo que cambia es la cantidad de pedidos y la masa salarial.
        const detail = paid ? `${lo}–${hi} pedidos · ${cap}` : `${o.tier === 'Austeridad' ? 'Solo un puesto flojo, sin costo' : 'Libres y cesiones'} · ${cap}`;
        return (
          <button
            key={o.tier}
            type="button"
            role="radio"
            aria-checked={false}
            disabled={!o.available}
            onClick={() => {
              say(act((g) => setWindowBudget(g, o.tier).message));
              onPicked(o.tier);
            }}
            className={`flex min-h-[56px] w-full min-w-0 items-center gap-2 rounded-lg border px-3 text-left disabled:opacity-50 ${
              o.standard ? 'border-[#10B981] bg-[#10B981]/10' : 'border-[#2C2C2E] bg-[#1C1C1E]'
            }`}
          >
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-bold text-[#F5F5F7]">{o.tier}</span>
                {o.standard && <Pill tone="good">Estándar</Pill>}
              </span>
              <span className={`block text-xs leading-snug tabular-nums ${o.available ? 'text-[#A1A1AA]' : 'text-[#F59E0B]'}`}>{o.available ? detail : o.reason}</span>
            </span>
            {paid ? (
              <span className="shrink-0 font-display text-base font-bold tabular-nums text-[#F5F5F7]">{fmtExact(o.amount)}</span>
            ) : (
              <span className="shrink-0 text-right leading-tight">
                <span className="block font-display text-base font-bold tabular-nums text-[#F5F5F7]">
                  {lo}–{hi}
                </span>
                <span className="block text-[11px] text-[#A1A1AA]">pedidos</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
