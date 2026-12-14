/**
 * Ingresos vs. Egresos de la temporada: resultado como cifra protagonista, barra partida ingresos/egresos y dos
 * columnas de barras horizontales con la misma escala (crecen al entrar), más una vista de tabla accesible.
 * El capital de un préstamo (recibido y devuelto) es financiación: se muestra aparte, fuera del resultado.
 */
import { EXPENSE_KEYS, FINANCING_KEYS, INCOME_KEYS, fmtMoney, ledgerExpense, ledgerIncome, type Ledger, type LedgerKey } from '../../engine';
import { Empty } from '../kit';
import { HeroFigure, SplitMeter, TONE_BG, useEntered } from './Bars';
import { LEDGER_LABELS, fmtExact, pct, signedExact } from './format';

interface Row {
  key: LedgerKey;
  label: string;
  value: number;
}

function rowsOf(ledger: Ledger, keys: readonly LedgerKey[]): Row[] {
  return keys
    .map((k) => ({ key: k, label: LEDGER_LABELS[k], value: ledger[k] ?? 0 }))
    .filter((r) => Math.abs(r.value) >= 0.5)
    .sort((a, b) => b.value - a.value);
}

/** Ancho reservado para el importe en la punta de la barra. */
const VALUE_W = 54;

function BarColumn({ title, rows, total, max, tone }: { title: string; rows: Row[]; total: number; max: number; tone: 'ok' | 'bad' }) {
  const on = useEntered();
  const summary = `${title}: ${rows.map((r) => `${r.label} ${fmtMoney(r.value)}`).join(', ')}. Total ${fmtMoney(total)}.`;
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span aria-hidden="true" className={`inline-block h-2 w-2 shrink-0 rounded-full ${TONE_BG[tone]}`} />
        <span className="label truncate">{title}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-mute">Sin movimientos.</p>
      ) : (
        <ul role="img" aria-label={summary} className="space-y-1">
          {rows.map((r, i) => {
            const ratio = max > 0 ? Math.abs(r.value) / max : 0;
            return (
              <li key={r.key} className="min-w-0" title={`${r.label}: ${fmtExact(r.value)} (${pct(total > 0 ? r.value / total : 0)} del total)`}>
                <div className="truncate text-[11px] leading-[14px] text-mute">{r.label}</div>
                <div className="flex h-3.5 items-center gap-1">
                  <div
                    className={`h-2 shrink-0 rounded-r-full transition-[width] duration-300 ease-out-soft ${TONE_BG[tone]}`}
                    style={{ width: on ? `calc((100% - ${VALUE_W}px) * ${ratio.toFixed(4)})` : 0, minWidth: 2, transitionDelay: `${i * 30}ms` }}
                  />
                  <span className="shrink-0 text-[11px] font-semibold leading-none tabular-nums text-ink">{fmtMoney(r.value)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Capital del préstamo de la temporada (recibido y devuelto): mueve la caja pero queda fuera del resultado. Un solo
 * renglón, y solo si hubo movimiento (el detalle va en la tabla, en «Fuera del resultado»).
 */
function LoanCapitalStrip({ ledger }: { ledger: Ledger }) {
  const received = ledger.loanIn ?? 0;
  const repaid = ledger.loanCapital ?? 0;
  if (received < 0.5 && repaid < 0.5) return null;
  return (
    <div
      className="mt-1 flex items-baseline justify-between gap-2 text-[11px] tabular-nums"
      aria-label={`Capital del préstamo, fuera del resultado: recibido ${fmtExact(received)}, devuelto ${fmtExact(repaid)}.`}
    >
      <span className="min-w-0 truncate text-mute">
        {received >= 0.5 ? (
          <>
            Préstamo <span className="font-semibold text-ink">{signedExact(received)}</span>
          </>
        ) : (
          'Fuera del resultado'
        )}
      </span>
      {repaid >= 0.5 && (
        <span className="shrink-0 text-mute">
          Capital devuelto <span className="font-semibold text-ink">{signedExact(-repaid)}</span>
        </span>
      )}
    </div>
  );
}

export function LedgerChart({ ledger, season, onTable }: { ledger: Ledger; season: number; onTable: () => void }) {
  const income = rowsOf(ledger, INCOME_KEYS);
  const expense = rowsOf(ledger, EXPENSE_KEYS);
  const totalIn = ledgerIncome(ledger);
  const totalOut = ledgerExpense(ledger);
  const net = totalIn - totalOut;
  const max = Math.max(0, ...income.map((r) => Math.abs(r.value)), ...expense.map((r) => Math.abs(r.value)));
  const empty = income.length === 0 && expense.length === 0;
  return (
    <section className="surface min-w-0 animate-enter-up rounded-2xl p-3.5" aria-label={`Ingresos y egresos de la temporada ${season}`}>
      <HeroFigure label={`Resultado · temporada ${season}`} value={signedExact(net)} tone={net >= 0 ? 'ok' : 'bad'} />
      <div className="mt-2.5">
        <SplitMeter left={totalIn} right={totalOut} height="h-2" />
        <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs tabular-nums">
          <span className="min-w-0 truncate text-mute">
            Ingresos <span className="font-semibold text-ink">{fmtExact(totalIn)}</span>
          </span>
          <span className="shrink-0 text-mute">
            Egresos <span className="font-semibold text-ink">{fmtExact(totalOut)}</span>
          </span>
        </div>
        <LoanCapitalStrip ledger={ledger} />
      </div>
      {empty ? (
        <Empty>Todavía no hay movimientos en esta temporada.</Empty>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-2.5">
            <BarColumn title="Ingresos" rows={income} total={totalIn} max={max} tone="ok" />
            <BarColumn title="Egresos" rows={expense} total={totalOut} max={max} tone="bad" />
          </div>
          <button type="button" onClick={onTable} className="mt-1.5 flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl text-sm font-semibold text-info active:bg-raised">
            Ver como tabla <span aria-hidden="true">›</span>
          </button>
        </>
      )}
    </section>
  );
}

/** Libro mayor de la temporada como tabla accesible (3 columnas: cuenta, importe exacto y % del grupo). */
export function LedgerTable({ ledger, season }: { ledger: Ledger; season: number }) {
  const income = rowsOf(ledger, INCOME_KEYS);
  const expense = rowsOf(ledger, EXPENSE_KEYS);
  const totalIn = ledgerIncome(ledger);
  const totalOut = ledgerExpense(ledger);
  const net = totalIn - totalOut;
  return (
    <table className="w-full table-fixed text-sm tabular-nums">
      <caption className="sr-only">Libro mayor de la temporada {season}</caption>
      <thead>
        <tr className="text-[11px] uppercase tracking-wider text-mute">
          <th scope="col" className="w-[45%] py-1 text-left font-semibold">
            Cuenta
          </th>
          <th scope="col" className="py-1 text-right font-semibold">
            Importe
          </th>
          <th scope="col" className="w-14 py-1 text-right font-semibold">
            %
          </th>
        </tr>
      </thead>
      <tbody>
        <GroupRows title="Ingresos" rows={income} total={totalIn} />
        <GroupRows title="Egresos" rows={expense} total={totalOut} />
        <tr className="border-t border-line font-semibold">
          <th scope="row" className="py-1.5 text-left">
            Resultado
          </th>
          <td className={`py-1.5 text-right ${net >= 0 ? 'text-ok' : 'text-bad'}`}>{signedExact(net)}</td>
          <td />
        </tr>
        <FinancingRows ledger={ledger} />
      </tbody>
    </table>
  );
}

/** Financiación (capital del préstamo recibido y devuelto): mueve la caja, pero no entra en el resultado ni en el FFP. */
function FinancingRows({ ledger }: { ledger: Ledger }) {
  const rows = FINANCING_KEYS.map((k) => ({ key: k, label: LEDGER_LABELS[k], value: (k === 'loanCapital' ? -1 : 1) * (ledger[k] ?? 0) })).filter((r) => Math.abs(r.value) >= 0.5);
  if (rows.length === 0) return null;
  return (
    <>
      <tr className="border-t border-line">
        <th scope="rowgroup" colSpan={3} className="label pt-2 text-left">
          Fuera del resultado
        </th>
      </tr>
      {rows.map((r) => (
        <tr key={r.key}>
          <th scope="row" className="truncate py-0.5 text-left font-normal text-mute">
            {r.label}
          </th>
          <td className="py-0.5 text-right">{signedExact(r.value)}</td>
          <td />
        </tr>
      ))}
    </>
  );
}

function GroupRows({ title, rows, total }: { title: string; rows: Row[]; total: number }) {
  if (rows.length === 0) return null;
  return (
    <>
      <tr className="border-t border-line">
        <th scope="rowgroup" colSpan={3} className="label pt-2 text-left">
          {title}
        </th>
      </tr>
      {rows.map((r) => (
        <tr key={r.key}>
          <th scope="row" className="truncate py-0.5 text-left font-normal text-mute">
            {r.label}
          </th>
          <td className="py-0.5 text-right">{fmtExact(r.value)}</td>
          <td className="py-0.5 text-right text-mute/80">{pct(total > 0 ? r.value / total : 0)}</td>
        </tr>
      ))}
      <tr>
        <th scope="row" className="py-0.5 text-left font-semibold text-ink">
          Total
        </th>
        <td className="py-0.5 text-right font-semibold">{fmtExact(total)}</td>
        <td />
      </tr>
    </>
  );
}
