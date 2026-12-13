import type { Bars } from '../../engine';
import { Crest } from '../Crest';
import type { LiveSide } from './liveModel';
import { lift } from './teamColors';

const fmt1 = (v: number): string => v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtSigned1 = (v: number): string => (v > 0 ? `+${fmt1(v)}` : v < 0 ? `−${fmt1(-v)}` : fmt1(0));

/**
 * Barra de ventaja: sale del centro hacia el lado del club que saca ventaja en ese renglón, con su color.
 * `scale` es la diferencia que llena media barra (solo presentación).
 */
function EdgeBar({ home, away, scale, colors, delay }: { home: number; away: number; scale: number; colors: [string, string]; delay: number }) {
  const diff = home - away;
  const pct = diff === 0 ? 0 : Math.max(3, Math.min(50, (Math.abs(diff) / scale) * 50));
  const homeAhead = diff > 0;
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-line/70">
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-mute/60" />
      {pct > 0 && (
        <span
          aria-hidden
          className={`absolute inset-y-0 animate-enter ${homeAhead ? 'rounded-l-full' : 'rounded-r-full'}`}
          style={{ [homeAhead ? 'right' : 'left']: '50%', width: `${pct}%`, background: homeAhead ? colors[0] : colors[1], animationDelay: `${delay}ms` }}
        />
      )}
    </div>
  );
}

function Row({
  label,
  home,
  away,
  scale,
  colors,
  signed,
  delay,
  dense,
}: {
  label: string;
  home: number;
  away: number;
  scale: number;
  colors: [string, string];
  signed: boolean;
  delay: number;
  dense: boolean;
}) {
  const f = signed ? fmtSigned1 : fmt1;
  return (
    <div className="animate-enter-up" style={{ animationDelay: `${delay}ms` }}>
      <div className={`label truncate text-center ${dense ? 'mb-0.5' : 'mb-1'}`}>{label}</div>
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-2">
        <span className={`font-display text-lg font-bold leading-none tabular-nums ${home >= away ? 'text-ink' : 'text-mute'}`}>{f(home)}</span>
        <EdgeBar home={home} away={away} scale={scale} colors={colors} delay={delay + 80} />
        <span className={`text-right font-display text-lg font-bold leading-none tabular-nums ${away >= home ? 'text-ink' : 'text-mute'}`}>{f(away)}</span>
      </div>
    </div>
  );
}

/**
 * Desglose auditable de 3 barras del motor (Calidad Base XI · Moral + Forma · Táctica + Localía + Físico) y el total
 * (R efectivo). Cada barra crece hacia el club que saca ventaja, con su color. `density`: `full` con un partido,
 * `compact` con dos y `dense` con tres (semana 40: liga, semifinal y final de copa).
 */
export function Breakdown({
  bars,
  home,
  away,
  colors: raw,
  density = 'full',
}: {
  bars: { home: Bars; away: Bars };
  home: LiveSide;
  away: LiveSide;
  colors: [string, string];
  density?: 'full' | 'compact' | 'dense';
}) {
  const colors: [string, string] = [lift(raw[0]), lift(raw[1])];
  const ahead = bars.home.total === bars.away.total ? null : bars.home.total > bars.away.total ? home : away;
  const compact = density !== 'full';
  const dense = density === 'dense';
  return (
    <div className={`min-w-0 ${dense ? 'space-y-1.5' : compact ? 'space-y-2' : 'space-y-3'}`}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <Crest crest={home.crest} size={compact ? 22 : 28} />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-1">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: colors[0] }} />
              <span className="truncate font-display text-base font-bold uppercase leading-none">{home.short}</span>
            </span>
            <span className="block font-display text-2xl font-bold leading-none tabular-nums text-ink">{fmt1(bars.home.total)}</span>
          </span>
        </span>
        <span className="shrink-0 text-center">
          <span className="label block">R efectivo</span>
          <span className="block text-[11px] font-semibold text-ink">{ahead ? `Ventaja ${ahead.short}` : 'Parejo'}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-row-reverse items-center gap-1.5 text-right">
          <Crest crest={away.crest} size={compact ? 22 : 28} />
          <span className="min-w-0">
            <span className="flex min-w-0 flex-row-reverse items-center gap-1">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: colors[1] }} />
              <span className="truncate font-display text-base font-bold uppercase leading-none">{away.short}</span>
            </span>
            <span className="block font-display text-2xl font-bold leading-none tabular-nums text-ink">{fmt1(bars.away.total)}</span>
          </span>
        </span>
      </div>
      <Row label="Calidad Base XI" home={bars.home.base} away={bars.away.base} scale={8} colors={colors} signed={false} delay={0} dense={dense} />
      <Row label="Moral + Forma" home={bars.home.moraleForm} away={bars.away.moraleForm} scale={3} colors={colors} signed delay={70} dense={dense} />
      <Row
        label="Táctica + Localía + Físico"
        home={bars.home.tacticHomePhysical}
        away={bars.away.tacticHomePhysical}
        scale={3}
        colors={colors}
        signed
        delay={140}
        dense={dense}
      />
    </div>
  );
}
