import { useState } from 'react';
import { TIERS, TRANSFERS, fmtMoney, setBudgets, wageRoom, weeklyWages, type Club } from '../../engine';
import { Btn, Card, Stat, type Act, type Say } from '../kit';
import { Change } from '../squad/PlayerActions';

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
 * Editor de presupuestos: guía los pedidos del DT (setBudgets). Dos pasos sin scroll: editar los topes y revisar
 * los cambios (antes → después) antes de confirmar. La caja no se repite: ya está en la barra superior.
 */
export function BudgetEditor({ club, act, say }: { club: Club; act: Act; say: Say }) {
  const [transfer, setTransfer] = useState(club.transferBudget);
  const [wage, setWage] = useState(club.wageBudget);
  const [confirm, setConfirm] = useState(false);
  const wages = weeklyWages(club);
  const changed = transfer !== club.transferBudget || wage !== club.wageBudget;
  const roomNow = wageRoom(club);
  const roomNext = wageRoom({ ...club, wageBudget: wage });
  const paid = TIERS[club.tier].paidTransfers;

  if (confirm && changed) {
    return (
      <Card title="Revisar presupuestos">
        <ul className="animate-enter-up text-sm">
          {transfer !== club.transferBudget && <Change label="Traspasos y primas" from={fmtMoney(club.transferBudget)} to={fmtMoney(transfer)} />}
          {wage !== club.wageBudget && <Change label="Tope de sueldos" from={fmtMoney(club.wageBudget)} to={fmtMoney(wage)} />}
          <Change label="Margen salarial" from={fmtMoney(roomNow)} to={fmtMoney(roomNext)} />
        </ul>
        {roomNext <= 0 && <p className="mt-2 text-xs font-semibold text-warn">Sin margen salarial: el DT no puede pedir refuerzos que cobren sueldo.</p>}
        {transfer > club.balance && <p className="mt-2 text-xs font-semibold text-warn">Supera la caja actual: cada fichaje igual debe respetar el tope de deuda.</p>}
        <p className="mt-2 text-xs leading-snug text-mute">
          No mueve dinero: son los topes con los que el DT arma sus pedidos. Un solo fichaje no puede llevarse más del {Math.round(TRANSFERS.maxWageShare * 100)} % del tope de
          sueldos.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={() => setConfirm(false)}>
            Volver a editar
          </Btn>
          <Btn
            tone="primary"
            onClick={() => {
              say(act((g) => setBudgets(g, transfer, wage).message));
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
    <Card title="Presupuestos">
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Stat label="Masa salarial" value={`${fmtMoney(wages)}/sem`} />
        <Stat label="Margen" value={`${fmtMoney(roomNow)}/sem`} tone={roomNow < 0 ? 'bad' : undefined} />
      </div>
      <div className="space-y-3">
        <BudgetField label="Traspasos y primas" value={transfer} onChange={setTransfer} />
        <BudgetField label="Tope de sueldos" value={wage} unit="/sem" onChange={setWage} />
      </div>
      {!paid && <p className="mt-2 text-xs leading-snug text-mute">En esta división no hay traspasos pagos: el presupuesto de traspasos queda para cuando ascienda el club.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Btn
          tone="ghost"
          disabled={!changed}
          onClick={() => {
            setTransfer(club.transferBudget);
            setWage(club.wageBudget);
          }}
        >
          Deshacer
        </Btn>
        <Btn tone="primary" disabled={!changed} onClick={() => setConfirm(true)}>
          Revisar
        </Btn>
      </div>
    </Card>
  );
}
