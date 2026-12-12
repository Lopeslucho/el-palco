/**
 * Techo de hinchada (getFanCapBreakdown): División base × Reputación × Comodidad = techo, y la hinchada actual contra ese techo.
 */
import { TIERS, getFanCapBreakdown, type Game } from '../../engine';
import { Card, Pill } from '../kit';
import { Line } from './Solvency';
import { num, pct } from './format';

const factor = (x: number): string => `×${x.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function FanCeiling({ game }: { game: Game }) {
  const b = getFanCapBreakdown(game);
  const top = Math.max(b.ceiling, b.fanbase, 1);
  const fill = (b.fanbase / top) * 100;
  const mark = (b.ceiling / top) * 100;
  const growing = b.gap > 0;
  return (
    <Card title="Techo de hinchada" right={<Pill tone={growing ? 'good' : b.gap < 0 ? 'warn' : 'neutral'}>{growing ? 'Puede crecer' : b.gap < 0 ? 'Por encima del techo' : 'En el techo'}</Pill>}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1 text-center">
        <Factor label="Base div." value={num(b.base)} sub={TIERS[b.tier].code} />
        <span className="pb-3 text-[#A1A1AA]">×</span>
        <Factor label="Reputación" value={factor(b.reputationFactor)} sub={pct(b.reputation)} />
        <span className="pb-3 text-[#A1A1AA]">×</span>
        <Factor label="Comodidad" value={factor(b.comfortFactor)} sub={pct(b.comfort)} />
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 rounded-lg bg-[#121212]/60 px-2 py-1.5">
        <span className="text-sm text-[#A1A1AA]">= Techo</span>
        <span className="font-display text-lg font-bold tabular-nums">{num(b.ceiling)}</span>
      </div>
      <div
        className="mt-2"
        role="meter"
        aria-label="Hinchada sobre el techo"
        aria-valuemin={0}
        aria-valuemax={Math.round(top)}
        aria-valuenow={Math.round(b.fanbase)}
        aria-valuetext={`${num(b.fanbase)} hinchas de un techo de ${num(b.ceiling)}`}
      >
        <div className="relative h-3 overflow-hidden rounded-md bg-[#121212]">
          <div className="absolute inset-y-0 left-0 rounded-r bg-[#38BDF8]" style={{ width: `${fill}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-[#F5F5F7]" style={{ left: `calc(${mark}% - 2px)` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] tabular-nums text-[#A1A1AA]">
          <span>Hinchada {num(b.fanbase)}</span>
          <span>Techo {num(b.ceiling)}</span>
        </div>
      </div>
      <Line label="Distancia al techo" value={Math.abs(b.gap) < 0.5 ? '0' : `${b.gap > 0 ? '+' : '−'}${num(Math.abs(b.gap))}`} tone={b.gap >= 0 ? undefined : 'bad'} />
      <Line label="Al cierre si seguís en la división" value={num(b.projectedIfStay)} />
      <p className="mt-1 text-xs text-[#A1A1AA]">
        Cada temporada la hinchada recorre el {pct(b.convergence.stay)} de la distancia al techo; {pct(b.convergence.promoted)} de golpe al ascender y {pct(b.convergence.relegated)} al descender.
      </p>
    </Card>
  );
}

function Factor({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-[#121212]/60 px-1 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</div>
      <div className="truncate font-display text-base font-bold tabular-nums">{value}</div>
      <div className="truncate text-[10px] tabular-nums text-[#A1A1AA]">{sub}</div>
    </div>
  );
}
