import { useMemo } from 'react';
import { clubLabel } from '../clubLabel';
import { TIERS, getLiveStandingsAtMinute, type Game, type LiveMatchday } from '../../engine';
import { Crest } from '../Crest';
import { COLORS, tint } from '../kit';

/** Corte de 5 filas alrededor del club del usuario (±2). */
const AROUND = 2;

function zoneOf(tier: number, pos: number): string {
  if (pos >= 18) return 'bg-bad';
  if (tier === 1) return pos <= 4 ? 'bg-info' : 'bg-transparent';
  if (pos <= 2) return 'bg-ok';
  if (pos <= 6) return 'bg-info';
  return 'bg-transparent';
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

  const ui = rows.findIndex((r) => r.id === game.userId);
  const size = Math.min(rows.length, AROUND * 2 + 1);
  const start = Math.max(0, Math.min(ui - AROUND, rows.length - size));
  const visible = rows.slice(start, start + size);
  const legend = live.tier === 1 ? 'Azul: Copa Continental · Rojo: descenso' : 'Verde: ascenso · Azul: play-off · Rojo: descenso';
  const userPrimary = game.clubs[game.userId]?.primary ?? COLORS.blue;

  return (
    <section className="surface min-w-0 animate-enter-up rounded-2xl p-3" aria-label="Tabla en vivo">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="label min-w-0 truncate">En vivo · {TIERS[live.tier].name}</h2>
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-mute">Fecha {live.matchday}</span>
      </div>
      <div className="grid grid-cols-[26px_30px_minmax(0,1fr)_34px_34px] gap-x-1 border-b border-line pb-1 text-[10px] font-semibold uppercase tracking-wider text-mute">
        <span className="pl-1.5">#</span>
        <span />
        <span>Club</span>
        <span className="text-right">DG</span>
        <span className="text-right">Pts</span>
      </div>
      <div>
        {visible.map((r, i) => {
          const pos = start + i + 1;
          const moved = (prePos.get(r.id) ?? pos) - pos;
          const c = game.clubs[r.id];
          const me = r.id === game.userId;
          const dg = r.gf - r.ga;
          return (
            <div
              key={r.id}
              className={`relative grid min-h-[40px] grid-cols-[26px_30px_minmax(0,1fr)_34px_34px] items-center gap-x-1 rounded-lg text-sm tabular-nums ${me ? 'font-semibold text-ink' : 'text-ink/90'}`}
              style={me ? { backgroundImage: `linear-gradient(90deg, ${tint(userPrimary, 0.3)}, ${tint(userPrimary, 0.08)})` } : undefined}
            >
              <span aria-hidden className={`absolute inset-y-2 left-0 w-[3px] rounded-full ${zoneOf(live.tier, pos)}`} />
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
      <p className="mt-2 text-[11px] text-mute">{legend}</p>
    </section>
  );
}
