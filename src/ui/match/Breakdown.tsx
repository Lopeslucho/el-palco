import type { Bars } from '../../engine';

/** Barra comparativa local (verde) contra visitante (celeste). */
export function Bar({ label, home, away }: { label: string; home: number; away: number }) {
  const total = Math.abs(home) + Math.abs(away) || 1;
  return (
    <div className="mb-1.5">
      <div className="flex justify-between gap-2 text-[11px] tabular-nums text-[#A1A1AA]">
        <span>{home.toFixed(1)}</span>
        <span className="truncate uppercase tracking-wider">{label}</span>
        <span>{away.toFixed(1)}</span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded bg-[#2C2C2E]">
        <div className="bg-[#10B981]" style={{ width: `${(100 * Math.abs(home)) / total}%` }} />
        <div className="bg-[#38BDF8]" style={{ width: `${(100 * Math.abs(away)) / total}%` }} />
      </div>
    </div>
  );
}

/** Desglose auditable de 3 barras del motor (Calidad Base XI · Moral + Forma · Táctica + Localía + Físico). */
export function Breakdown({ bars, homeName, awayName }: { bars: { home: Bars; away: Bars }; homeName: string; awayName: string }) {
  return (
    <div className="mt-3 border-t border-[#2C2C2E] pt-2">
      <div className="mb-1 flex justify-between gap-2 text-[11px] font-semibold">
        <span className="flex min-w-0 items-center gap-1 text-[#10B981]">
          <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
          <span className="truncate">{homeName}</span>
        </span>
        <span className="flex min-w-0 items-center justify-end gap-1 text-[#38BDF8]">
          <span className="truncate">{awayName}</span>
          <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />
        </span>
      </div>
      <Bar label="Calidad Base XI" home={bars.home.base} away={bars.away.base} />
      <Bar label="Moral + Forma" home={bars.home.moraleForm} away={bars.away.moraleForm} />
      <Bar label="Táctica + Localía + Físico" home={bars.home.tacticHomePhysical} away={bars.away.tacticHomePhysical} />
      <div className="flex justify-between text-[11px] font-semibold tabular-nums text-[#F5F5F7]">
        <span>{bars.home.total.toFixed(1)}</span>
        <span className="uppercase tracking-wider text-[#A1A1AA]">Total · R efectivo</span>
        <span>{bars.away.total.toFixed(1)}</span>
      </div>
    </div>
  );
}
