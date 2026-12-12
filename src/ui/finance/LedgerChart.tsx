/**
 * Ingresos vs. Egresos de la temporada: dos columnas de barras horizontales SVG (sin librerías de gráficos)
 * con la misma escala, valor en la punta de cada barra y vista de tabla accesible.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { EXPENSE_KEYS, INCOME_KEYS, fmtMoney, ledgerExpense, ledgerIncome, type Ledger, type LedgerKey } from '../../engine';
import { COLORS, Empty, Screen, Stat } from '../kit';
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

/** Ancho real del contenedor (las barras se dibujan en píxeles para que el redondeo no se deforme). */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      if (e) setWidth(Math.floor(e.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

const ROW_H = 28;
const LABEL_Y = 9;
const BAR_Y = 15;
const BAR_H = 8;
const VALUE_W = 52;
const RADIUS = 4;

/** Barra que crece desde la base: extremo de datos redondeado (4 px), cuadrada en la línea de base. */
function barPath(x0: number, y: number, w: number, h: number): string {
  if (w <= 0) return '';
  const r = Math.min(RADIUS, h / 2, w);
  const x1 = x0 + w;
  return `M${x0} ${y}H${x1 - r}Q${x1} ${y} ${x1} ${y + r}V${y + h - r}Q${x1} ${y + h} ${x1 - r} ${y + h}H${x0}Z`;
}

function BarColumn({ title, rows, total, max, color }: { title: string; rows: Row[]; total: number; max: number; color: string }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const plot = Math.max(24, width - VALUE_W);
  const height = rows.length * ROW_H;
  const summary = `${title}: ${rows.map((r) => `${r.label} ${fmtMoney(r.value)}`).join(', ')}. Total ${fmtMoney(total)}.`;
  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
        <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />
        <span className="truncate">{title}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-[#A1A1AA]">Sin movimientos.</p>
      ) : (
        width > 0 && (
          <svg width={width} height={height} role="img" aria-label={summary} className="block">
            <line x1={0.5} x2={0.5} y1={BAR_Y - 3} y2={height} stroke={COLORS.border} strokeWidth={1} />
            {rows.map((r, i) => {
              const y = i * ROW_H;
              const w = max > 0 ? (Math.abs(r.value) / max) * plot : 0;
              const bw = Math.max(w, 2);
              return (
                <g key={r.key}>
                  <title>{`${r.label}: ${fmtExact(r.value)} (${pct(total > 0 ? r.value / total : 0)} del total)`}</title>
                  <rect x={0} y={y} width={width} height={ROW_H} fill="transparent" />
                  <text x={0} y={y + LABEL_Y} fontSize={11} fill={COLORS.muted}>
                    {r.label}
                  </text>
                  <path d={barPath(0, y + BAR_Y, bw, BAR_H)} fill={color} />
                  <text x={bw + 4} y={y + BAR_Y + BAR_H / 2} dominantBaseline="central" fontSize={11} fill={COLORS.text} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {fmtMoney(r.value)}
                  </text>
                </g>
              );
            })}
          </svg>
        )
      )}
    </div>
  );
}

export function LedgerChart({ ledger, season }: { ledger: Ledger; season: number }) {
  const income = rowsOf(ledger, INCOME_KEYS);
  const expense = rowsOf(ledger, EXPENSE_KEYS);
  const totalIn = ledgerIncome(ledger);
  const totalOut = ledgerExpense(ledger);
  const net = totalIn - totalOut;
  const max = Math.max(0, ...income.map((r) => Math.abs(r.value)), ...expense.map((r) => Math.abs(r.value)));
  const empty = income.length === 0 && expense.length === 0;
  const [table, setTable] = useState(false);
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3" aria-label={`Ingresos y egresos de la temporada ${season}`}>
      <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Ingresos" value={fmtExact(totalIn)} />
        <Stat label="Egresos" value={fmtExact(totalOut)} />
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 rounded-lg bg-[#121212]/60 px-2 py-1">
        <span className="text-xs text-[#A1A1AA]">Resultado</span>
        <span className={`font-display text-lg font-bold tabular-nums ${net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{signedExact(net)}</span>
      </div>
      {empty ? (
        <Empty>Todavía no hay movimientos en esta temporada.</Empty>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <BarColumn title="Ingresos" rows={income} total={totalIn} max={max} color={COLORS.green} />
          <BarColumn title="Egresos" rows={expense} total={totalOut} max={max} color={COLORS.red} />
        </div>
      )}
      {!empty && (
        <button type="button" onClick={() => setTable(true)} className="mt-1 flex min-h-[44px] w-full items-center text-sm font-semibold text-[#38BDF8]">
          Ver como tabla
        </button>
      )}
      {table && (
        <Screen title={`Libro · temporada ${season}`} onBack={() => setTable(false)} backLabel="Ingresos" scroll>
          <table className="w-full table-fixed text-sm tabular-nums">
            <caption className="sr-only">Libro mayor de la temporada {season}</caption>
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">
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
              <tr className="border-t border-[#2C2C2E] font-semibold">
                <th scope="row" className="py-1 text-left">
                  Resultado
                </th>
                <td className={`py-1 text-right ${net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{signedExact(net)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </Screen>
      )}
    </section>
  );
}

function GroupRows({ title, rows, total }: { title: string; rows: Row[]; total: number }) {
  if (rows.length === 0) return null;
  return (
    <>
      <tr className="border-t border-[#2C2C2E]">
        <th scope="rowgroup" colSpan={3} className="pt-2 text-left text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
          {title}
        </th>
      </tr>
      {rows.map((r) => (
        <tr key={r.key}>
          <th scope="row" className="truncate py-0.5 text-left font-normal text-[#A1A1AA]">
            {r.label}
          </th>
          <td className="py-0.5 text-right">{fmtExact(r.value)}</td>
          <td className="py-0.5 text-right text-[#A1A1AA]">{pct(total > 0 ? r.value / total : 0)}</td>
        </tr>
      ))}
    </>
  );
}
