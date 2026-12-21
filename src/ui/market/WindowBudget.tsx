/**
 * Presupuesto de la ventana del DT en 4 escalones (Austeridad, Bajo, Medio, Alto). Se elige al abrir cada ventana
 * (Sem 1 y Sem 24): con ese techo el DT arma sus pedidos en el momento. Cifras exactas del motor
 * (getWindowBudgetOptions); un escalón que la caja, el FFP o la confianza del DT no permiten queda deshabilitado.
 */
import { CALENDAR, TIERS, currentWindow, getWindowBudgetOptions, userClub, type BudgetTier, type BudgetTierOption, type Game } from '../../engine';
import { Pill } from '../kit';
import { fmtExact, fmtExactWeekly } from '../finance/format';

/** «Ventana de verano · Sem 1–4» / «Ventana de invierno · Sem 24–27». */
export function windowName(week: number): string {
  const i = currentWindow(week) ?? 0;
  const [a, b] = CALENDAR.windows[i];
  return `Ventana de ${i === 0 ? 'verano' : 'invierno'} · Sem ${a}–${b}`;
}

/** «≈ £X por temporada en sueldos»: costo anual del margen de sueldos del escalón; null si el motor no lo calculó (partidas viejas). */
export function wageMarginText(annual: number | undefined): string | null {
  return typeof annual === 'number' ? `≈ ${fmtExact(annual)} por temporada en sueldos` : null;
}

const BAR_H = ['h-1.5', 'h-2.5', 'h-3.5', 'h-[18px]'] as const;

/** Escalera de 4 barras: cuántos escalones sube este presupuesto (Austeridad 1 … Alto 4). */
function Steps({ level, on }: { level: number; on: boolean }) {
  return (
    <span aria-hidden className="flex h-[18px] w-[22px] shrink-0 items-end gap-[2px]">
      {BAR_H.map((h, i) => (
        <span key={h} className={`w-1 rounded-sm ${h} ${i < level ? (on ? 'bg-ink' : 'bg-dim') : 'bg-line'}`} />
      ))}
    </span>
  );
}

/**
 * Los 4 escalones como filas seleccionables (≥56 px), de menor a mayor, con una escalera que marca el nivel. El estándar
 * lleva su insignia; los que no se pueden elegir muestran el motivo. Tocar una fila solo la marca (anillo lima, nunca
 * preseleccionada): el botón fijo confirma y recién ahí el DT pide sus refuerzos.
 */
export function BudgetTierList({
  game,
  selected,
  onSelect,
  options,
}: {
  game: Game;
  selected: string | null;
  onSelect: (tier: BudgetTier) => void;
  /** Escalones a mostrar (por defecto los del motor); solo lo usan las pruebas. */
  options?: readonly BudgetTierOption[];
}) {
  const club = userClub(game);
  const paid = TIERS[club.tier].paidTransfers;
  const opts = options ?? getWindowBudgetOptions(game);
  let lastCap = -1;
  return (
    <div className="stagger space-y-1.5" role="radiogroup" aria-label="Presupuesto de la ventana">
      {opts.map((o, i) => {
        const [lo, hi] = o.proposals;
        // La masa salarial se muestra solo cuando cambia respecto del escalón anterior (sin montos repetidos).
        const cap = o.wageCap !== lastCap ? `masa hasta ${fmtExactWeekly(o.wageCap)}` : 'misma masa';
        lastCap = o.wageCap;
        // Sin traspasos pagos (N6–N5) el techo es £0 en todos: lo que cambia es la cantidad de pedidos y la masa salarial.
        const detail = paid ? `${lo}–${hi} pedidos · ${cap}` : `${o.tier === 'Austeridad' ? 'Solo un puesto flojo, sin costo' : 'Libres y cesiones'} · ${cap}`;
        const on = selected === o.tier;
        const margin = wageMarginText(o.wageMarginAnnual);
        return (
          <div key={o.tier}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!o.available}
              onClick={() => onSelect(o.tier)}
              className={`surface flex min-h-[56px] w-full min-w-0 items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-[background-color,box-shadow] duration-150 disabled:opacity-55 ${
                on ? 'bg-accent/10 ring-2 ring-inset ring-accent' : `active:bg-raised ${o.standard ? 'border-info/45 bg-info/[0.06]' : ''}`
              }`}
            >
              <Steps level={i + 1} on={o.available} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className={`truncate font-display text-[17px] font-bold uppercase leading-tight tracking-wide ${o.available ? 'text-ink' : 'text-mute'}`}>{o.tier}</span>
                    {o.standard && <Pill tone="info">Estándar</Pill>}
                  </span>
                  {/* Con traspasos pagos el monto va en la línea del título: el detalle y el costo anual de sueldos usan todo el ancho. */}
                  {paid && <span className={`shrink-0 font-display text-lg font-bold leading-none tabular-nums ${o.available ? 'text-ink' : 'text-mute'}`}>{fmtExact(o.amount)}</span>}
                </span>
                <span className={`block text-xs leading-snug tabular-nums ${o.available ? 'text-mute' : 'font-semibold text-warn'}`}>{o.available ? detail : o.reason}</span>
                {margin !== null && <span className="block text-xs leading-snug tabular-nums text-mute">{margin}</span>}
              </span>
              {!paid && (
                <span className="shrink-0 text-right leading-none">
                  <span className={`block font-display text-lg font-bold tabular-nums ${o.available ? 'text-ink' : 'text-mute'}`}>
                    {lo}–{hi}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">pedidos</span>
                </span>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
