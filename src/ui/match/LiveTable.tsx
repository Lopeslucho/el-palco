import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clubLabel } from '../clubLabel';
import { TIERS, getLiveStandingsAtMinute, type Game, type LiveMatchday, type Tier } from '../../engine';
import { Crest } from '../Crest';
import { COLORS, tint } from '../kit';
import { ZONE_BG, zoneOf } from '../table/zones';

/** Corte de hasta 5 filas alrededor del club del usuario (±2); con poco alto (varios partidos a 320×700), 3 o 4. */
const AROUND = 2;
const MIN_ROWS = 3;
/** Alto fijo de cada fila (px): con él se calcula cuántas entran sin desplazar. */
const ROW_H = 40;

/** Barra lateral de zona con los mismos colores que Tabla → Liga (ascenso, play-off, continental, descenso). */
function zoneBar(tier: Tier, pos: number): string {
  const z = zoneOf(tier, pos);
  return z ? ZONE_BG[z] : 'bg-transparent';
}

/** Cuántas filas entran en el alto disponible (se recalcula si cambia el tamaño de la pantalla). */
function useFittingRows(max: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setFit(Math.max(MIN_ROWS, Math.min(max, Math.floor(el.clientHeight / ROW_H))));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [max]);
  return { ref, fit };
}

/**
 * Tabla en vivo de la división del usuario (fechas 34–38): se recalcula con cada minuto
 * y marca cuántos puestos subió (▲) o bajó (▼) cada club respecto de la tabla previa.
 */
export function LiveTable({ game, live, minute }: { game: Game; live: LiveMatchday; minute: number }) {
  const prePos = useMemo(() => {
    const pre = getLiveStandingsAtMinute(live.preTable, live.fixtures, 0, game);
    return new Map(pre.map((r, i) => [r.id, i + 1]));
  }, [live, game]);
  const rows = useMemo(() => getLiveStandingsAtMinute(live.preTable, live.fixtures, minute, game), [live, minute, game]);
  const scoreOf = useMemo(() => {
    const out = new Map<string, string>();
    for (const f of live.fixtures) {
      const h = f.goalMinutes.home.filter((m) => m <= minute).length;
      const a = f.goalMinutes.away.filter((m) => m <= minute).length;
      out.set(f.home, `${h}–${a}`);
      out.set(f.away, `${a}–${h}`);
    }
    return out;
  }, [live, minute]);

  const { ref, fit } = useFittingRows(AROUND * 2 + 1);
  const ui = rows.findIndex((r) => r.id === game.userId);
  const size = Math.min(rows.length, fit);
  const start = Math.max(0, Math.min(ui - Math.floor((size - 1) / 2), rows.length - size));
  const visible = rows.slice(start, start + size);
  const legend = live.tier === 1 ? 'Azul: Copa Continental · Rojo: descenso' : 'Verde: ascenso · Ámbar: play-off · Rojo: descenso';
  const userPrimary = game.clubs[game.userId]?.primary ?? COLORS.blue;

  return (
    <section className="surface flex h-full min-w-0 animate-enter-up flex-col rounded-2xl p-3" aria-label="Tabla en vivo">
      <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
        <h2 className="label min-w-0 truncate">En vivo · {TIERS[live.tier].name}</h2>
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-mute">Fecha {live.matchday}</span>
      </div>
      <div className="grid shrink-0 grid-cols-[26px_30px_minmax(0,1fr)_34px_34px] gap-x-1 border-b border-line pb-1 text-[10px] font-semibold uppercase tracking-wider text-mute">
        <span className="pl-1.5">#</span>
        <span />
        <span>Club</span>
        <span className="text-right">DG</span>
        <span className="text-right">Pts</span>
      </div>
      <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
        {visible.map((r, i) => {
          const pos = start + i + 1;
          const moved = (prePos.get(r.id) ?? pos) - pos;
          const c = game.clubs[r.id];
          const me = r.id === game.userId;
          const dg = r.gf - r.ga;
          return (
            <div
              key={r.id}
              className={`relative grid h-10 grid-cols-[26px_30px_minmax(0,1fr)_34px_34px] items-center gap-x-1 rounded-lg text-sm tabular-nums ${me ? 'font-semibold text-ink' : 'text-ink/90'}`}
              style={me ? { backgroundImage: `linear-gradient(90deg, ${tint(userPrimary, 0.3)}, ${tint(userPrimary, 0.08)})` } : undefined}
            >
              <span aria-hidden className={`absolute inset-y-2 left-0 w-[3px] rounded-full ${zoneBar(live.tier, pos)}`} />
              <span className="pl-2 font-display text-base font-bold">{pos}</span>
              <span key={moved} className={`inline-block animate-pop text-[11px] font-bold ${moved > 0 ? 'text-ok' : moved < 0 ? 'text-bad' : 'text-dim'}`}>
                {moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : '·'}
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                {c && <Crest crest={c.crest} size={20} />}
                <span className="truncate">{clubLabel(c, r.id)}</span>
                {scoreOf.has(r.id) && (
                  <span className="shrink-0 rounded bg-bg/60 px-1 text-[11px] font-semibold tabular-nums text-mute">{scoreOf.get(r.id)}</span>
                )}
              </span>
              <span className="text-right">{dg > 0 ? `+${dg}` : dg}</span>
              <span className="text-right font-display text-base font-bold">{r.pts}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 shrink-0 text-[11px] leading-snug text-mute">{legend}</p>
    </section>
  );
}
