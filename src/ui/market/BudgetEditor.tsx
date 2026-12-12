import { useState } from 'react';
import { TIERS, TRANSFERS, fmtMoney, setBudgets, wageRoom, weeklyWages, type Club } from '../../engine';
import { Btn, Card, Stat, type Act, type Say } from '../kit';

/** Paso del selector: una décima de la potencia de 10 del valor (ej. £250 mil → £10 mil). */
function stepFor(v: number): number {
  return 10 ** Math.max(1, Math.floor(Math.log10(Math.max(v, 1000))) - 1);
}

function BudgetField({ label, value, unit, onChange }: { label: string; value: number; unit: string; onChange: (v: number) => void }) {
  const step = stepFor(value);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</span>
        <span className="truncate font-display text-lg font-bold tabular-nums text-[#F5F5F7]">
          {fmtMoney(value)}
          {unit}
        </span>
      </div>
      <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] gap-1.5">
        <Btn ariaLabel={`Bajar ${label}`} onClick={() => onChange(Math.max(0, value - step))}>
          −
        </Btn>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))}
          className="h-11 w-full min-w-0 rounded-lg border border-[#2C2C2E] bg-[#121212] px-2 text-center text-base tabular-nums text-[#F5F5F7]"
        />
        <Btn ariaLabel={`Subir ${label}`} onClick={() => onChange(value + step)}>
          +
        </Btn>
      </div>
    </div>
  );
}

function Change({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <li className="flex min-w-0 items-baseline justify-between gap-2">
      <span className="shrink-0 text-[#A1A1AA]">{label}</span>
      <span className="min-w-0 truncate text-right font-semibold tabular-nums text-[#F5F5F7]">
        {from} → {to}
      </span>
    </li>
  );
}

/** Editor de presupuestos: guía los pedidos del DT (setBudgets). Las cifras de referencia salen del motor. */
export function BudgetEditor({ club, act, say }: { club: Club; act: Act; say: Say }) {
  const [transfer, setTransfer] = useState(club.transferBudget);
  const [wage, setWage] = useState(club.wageBudget);
  const [confirm, setConfirm] = useState(false);
  const wages = weeklyWages(club);
  const changed = transfer !== club.transferBudget || wage !== club.wageBudget;
  const roomNow = wageRoom(club);
  const roomNext = wageRoom({ ...club, wageBudget: wage });
  const paid = TIERS[club.tier].paidTransfers;
  return (
    <Card title="Presupuestos">
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        <Stat label="Caja" value={fmtMoney(club.balance)} tone={club.balance < 0 ? 'bad' : undefined} />
        <Stat label="Sueldos/sem" value={fmtMoney(wages)} sub={`margen ${fmtMoney(roomNow)}`} tone={roomNow < 0 ? 'bad' : undefined} />
      </div>
      <div className="space-y-3">
        <BudgetField
          label="Traspasos y primas"
          value={transfer}
          unit=""
          onChange={(v) => {
            setTransfer(v);
            setConfirm(false);
          }}
        />
        <BudgetField
          label="Tope de sueldos"
          value={wage}
          unit="/sem"
          onChange={(v) => {
            setWage(v);
            setConfirm(false);
          }}
        />
      </div>
      {!paid && <p className="mt-2 text-xs text-[#A1A1AA]">En esta división no hay traspasos pagos: el presupuesto de traspasos queda para cuando ascienda el club.</p>}
      {confirm && changed ? (
        <div className="mt-3 rounded-lg border border-[#2C2C2E] bg-[#121212] p-2.5 text-sm">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">Antes de confirmar</div>
          <ul className="space-y-1">
            <Change label="Traspasos" from={fmtMoney(club.transferBudget)} to={fmtMoney(transfer)} />
            <Change label="Tope sueldos" from={fmtMoney(club.wageBudget)} to={fmtMoney(wage)} />
            <Change label="Margen salarial" from={fmtMoney(roomNow)} to={fmtMoney(roomNext)} />
          </ul>
          {roomNext <= 0 && <p className="mt-1 text-xs text-[#F59E0B]">Sin margen salarial: el DT no puede pedir refuerzos que cobren sueldo.</p>}
          {transfer > club.balance && <p className="mt-1 text-xs text-[#F59E0B]">Supera la caja actual ({fmtMoney(club.balance)}): cada fichaje igual debe respetar el tope de deuda.</p>}
          <p className="mt-1 text-xs text-[#A1A1AA]">
            No mueve dinero: son los topes con los que el DT arma sus pedidos. Un solo fichaje no puede llevarse más del {Math.round(TRANSFERS.maxWageShare * 100)} % del tope
            de sueldos.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setConfirm(false)}>
              Cancelar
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
        </div>
      ) : (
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
            Revisar cambios
          </Btn>
        </div>
      )}
    </Card>
  );
}
