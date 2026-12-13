import { useState } from 'react';
import { TRANSFERS, fmtMoney, userClub, setBudgets, wageRoom, weeklyWages, type Club } from '../../engine';
import { Btn, Card, Stat, type Act, type Say } from '../kit';
import { Change } from '../squad/PlayerActions';
import { Meter } from '../finance/Bars';
import { pct } from '../finance/format';

/** Paso del selector: una décima de la potencia de 10 del valor (ej. £250 mil → £10 mil). */
function stepFor(v: number): number {
  return 10 ** Math.max(1, Math.floor(Math.log10(Math.max(v, 1000))) - 1);
}

/**
 * Campo de monto con − / + de 44 px. El importe se ve una sola vez, dentro del campo, con separador de miles;
 * se puede escribir directo (solo cuentan los dígitos).
 */
function BudgetField({ label, value, unit, onChange }: { label: string; value: number; unit?: string; onChange: (v: number) => void }) {
  const step = stepFor(value);
  return (
    <div className="min-w-0">
      <div className="label mb-1.5">{label}</div>
      <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] gap-1.5">
        <Btn ariaLabel={`Bajar ${label}`} onClick={() => onChange(Math.max(0, value - step))}>
          −
        </Btn>
        <label className="flex min-w-0 items-center gap-1 rounded-xl border border-line bg-bg px-3 focus-within:border-accent/60">
          <span aria-hidden className="shrink-0 font-display text-lg font-bold text-mute">
            £
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={value.toLocaleString('es-AR')}
            aria-label={label}
            onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
            className="h-11 w-full min-w-0 bg-transparent text-center font-display text-xl font-bold tabular-nums text-ink outline-none"
          />
          {unit && (
            <span aria-hidden className="shrink-0 text-xs font-semibold text-mute">
              {unit}
            </span>
          )}
        </label>
        <Btn ariaLabel={`Subir ${label}`} onClick={() => onChange(value + step)}>
          +
        </Btn>
      </div>
    </div>
  );
}

/**
 * Editor del tope de sueldos (setBudgets). El techo de traspasos y primas ya no se edita acá: lo fija el presupuesto
 * de la ventana (4 escalones) al abrir cada ventana. Dos pasos sin scroll: editar y revisar (antes → después).
 */
export function BudgetEditor({ club, act, say }: { club: Club; act: Act; say: Say }) {
  const [wage, setWage] = useState(club.wageBudget);
  const [confirm, setConfirm] = useState(false);
  const wages = weeklyWages(club);
  const changed = wage !== club.wageBudget;
  const roomNow = wageRoom(club);
  const roomNext = wageRoom({ ...club, wageBudget: wage });
  const used = wages / Math.max(1, wage);

  if (confirm && changed) {
    return (
      <Card title="Revisar tope de sueldos">
        <ul className="animate-enter-up text-sm">
          <Change label="Tope de sueldos" from={fmtMoney(club.wageBudget)} to={fmtMoney(wage)} />
          <Change label="Margen salarial" from={fmtMoney(roomNow)} to={fmtMoney(roomNext)} />
        </ul>
        {roomNext <= 0 && <p className="mt-2 text-xs font-semibold text-warn">Sin margen salarial: el DT no puede pedir refuerzos que cobren sueldo.</p>}
        <p className="mt-2 text-xs leading-snug text-mute">
          No mueve dinero: es el tope con el que el DT arma sus pedidos. Un solo fichaje no puede llevarse más del {Math.round(TRANSFERS.maxWageShare * 100)} % del tope de
          sueldos.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={() => setConfirm(false)}>
            Volver a editar
          </Btn>
          <Btn
            tone="primary"
            onClick={() => {
              say(act((g) => setBudgets(g, userClub(g).transferBudget, wage).message));
              setConfirm(false);
            }}
          >
            Confirmar
          </Btn>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Tope de sueldos">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Masa salarial" value={`${fmtMoney(wages)}/sem`} />
        <Stat label="Margen" value={`${fmtMoney(roomNow)}/sem`} tone={roomNow < 0 ? 'bad' : undefined} />
      </div>
      {/* Cuánto del tope (el que se está editando) ya ocupa la masa salarial: se mueve al tocar − / +. */}
      <div className="mb-3 mt-2.5" aria-label={`La masa salarial usa el ${pct(used)} del tope`}>
        <Meter ratio={used} tone={used > 1 ? 'bad' : used >= 0.92 ? 'warn' : 'info'} />
        <div className="mt-1 flex items-baseline justify-between gap-2 text-[11px] text-mute">
          <span className="truncate">Masa salarial sobre el tope</span>
          <b className={`shrink-0 tabular-nums ${used > 1 ? 'text-bad' : 'text-ink'}`}>{pct(used)}</b>
        </div>
      </div>
      <BudgetField label="Tope de sueldos" value={wage} unit="/sem" onChange={setWage} />
      <p className="mt-2 text-xs leading-snug text-mute">El techo de traspasos y primas lo fija el presupuesto de la ventana, al abrir cada ventana.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Btn tone="ghost" disabled={!changed} onClick={() => setWage(club.wageBudget)}>
          Deshacer
        </Btn>
        <Btn tone="primary" disabled={!changed} onClick={() => setConfirm(true)}>
          Revisar
        </Btn>
      </div>
    </Card>
  );
}
