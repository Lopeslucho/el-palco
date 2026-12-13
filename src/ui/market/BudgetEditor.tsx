import { useState } from 'react';
import { TRANSFERS, fmtMoney, userClub, setBudgets, wageRoom, weeklyWages, type Club } from '../../engine';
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

/**
 * Editor del tope de sueldos (setBudgets). El techo de traspasos y primas ya no se edita acá: lo fija el presupuesto
 * de la ventana (4 escalones) al abrir cada ventana.
 */
export function BudgetEditor({ club, act, say }: { club: Club; act: Act; say: Say }) {
  const [wage, setWage] = useState(club.wageBudget);
  const [confirm, setConfirm] = useState(false);
  const wages = weeklyWages(club);
  const changed = wage !== club.wageBudget;
  const roomNow = wageRoom(club);
  const roomNext = wageRoom({ ...club, wageBudget: wage });
  return (
    <Card title="Tope de sueldos">
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        <Stat label="Sueldos/sem" value={fmtMoney(wages)} />
        <Stat label="Margen salarial" value={fmtMoney(roomNow)} tone={roomNow < 0 ? 'bad' : undefined} />
      </div>
      <BudgetField
        label="Tope de sueldos"
        value={wage}
        unit="/sem"
        onChange={(v) => {
          setWage(v);
          setConfirm(false);
        }}
      />
      <p className="mt-2 text-xs text-[#A1A1AA]">El techo de traspasos y primas lo fija el presupuesto de la ventana, al abrir cada ventana.</p>
      {confirm && changed ? (
        <div className="mt-3 rounded-lg border border-[#2C2C2E] bg-[#121212] p-2.5 text-sm">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">Antes de confirmar</div>
          <ul className="space-y-1">
            <Change label="Tope sueldos" from={fmtMoney(club.wageBudget)} to={fmtMoney(wage)} />
            <Change label="Margen salarial" from={fmtMoney(roomNow)} to={fmtMoney(roomNext)} />
          </ul>
          {roomNext <= 0 && <p className="mt-1 text-xs text-[#F59E0B]">Sin margen salarial: el DT no puede pedir refuerzos que cobren sueldo.</p>}
          <p className="mt-1 text-xs text-[#A1A1AA]">
            No mueve dinero: es el tope con el que el DT arma sus pedidos. Un solo fichaje no puede llevarse más del {Math.round(TRANSFERS.maxWageShare * 100)} % del tope de
            sueldos.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setConfirm(false)}>
              Cancelar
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
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="ghost" disabled={!changed} onClick={() => setWage(club.wageBudget)}>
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
