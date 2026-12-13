import { useCallback, useEffect, useMemo, useState } from 'react';
import { TIMELINE, userClub, type Game, type WeekReport } from '../../engine';
import { Btn, readMatchSpeed, tint } from '../kit';
import { Breakdown } from './Breakdown';
import { Feed } from './Feed';
import { LiveTable } from './LiveTable';
import { clockLabel, endMinute, liveGames, type LiveGame } from './liveModel';
import { fmtExact, fmtSigned } from './money';
import { Scoreboard, prefersReducedMotion } from './Scoreboard';
import { pairColors } from './teamColors';

/** Duración real del partido en vivo (1' → 90' + descuento). */
const DURATION_MS = 3000;

/**
 * Reloj del partido con requestAnimationFrame (se cancela al desmontar o al saltar).
 * Con la velocidad "Al instante" o con movimiento reducido arranca en el final.
 */
function useMatchClock(end: number) {
  const [instant] = useState(() => readMatchSpeed() === 'instant' || prefersReducedMotion());
  const [minute, setMinute] = useState(instant ? end : 1);
  const [done, setDone] = useState(instant);
  useEffect(() => {
    if (done) return;
    let raf = 0;
    let start: number | null = null;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const p = Math.min(1, (ts - start) / DURATION_MS);
      setMinute(1 + Math.floor(p * (end - 1)));
      if (p >= 1) {
        setDone(true);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [done, end]);
  const skip = useCallback(() => {
    setMinute(end);
    setDone(true);
  }, [end]);
  return { minute: done ? end : minute, done, skip };
}

type View = 'relato' | 'tabla' | 'desglose' | 'caja';
const VIEW_LABEL: Record<View, string> = { relato: 'Relato', tabla: 'Tabla', desglose: 'Desglose', caja: 'Caja' };

/** Partido en vivo: marcador, reloj, relato, tabla en vivo (fechas 34–38) y desglose final. */
export function MatchTicker({ game, report, onClose }: { game: Game; report: WeekReport; onClose: () => void }) {
  const games = useMemo(() => liveGames(game, report), [game, report]);
  if (games.length === 0) return null;
  return <Ticker key={`${report.season}-${report.week}`} game={game} report={report} games={games} onClose={onClose} />;
}

/** Reloj de transmisión: EN VIVO con pulso, tiempo de juego y minuto destacado. */
function Clock({ minute, done, end }: { minute: number; done: boolean; end: number }) {
  const half = minute > 45 ? '2T' : '1T';
  return (
    <div
      className="flex shrink-0 items-center gap-2 rounded-xl bg-bg/80 py-1 pl-2.5 pr-3 ring-1 ring-line"
      role="timer"
      aria-label={done ? 'Partido terminado' : `Minuto ${clockLabel(minute)}`}
    >
      {!done && <span className="label">{half}</span>}
      <span
        key={done ? 'fin' : 'live'}
        className={`min-w-[4.2ch] text-right font-display text-[34px] font-bold leading-none tabular-nums text-ink ${done ? 'animate-pop' : ''}`}
      >
        {done ? 'FINAL' : clockLabel(minute)}
      </span>
      <span className="sr-only">{`de ${end}`}</span>
    </div>
  );
}

function Ticker({ game, report, games, onClose }: { game: Game; report: WeekReport; games: LiveGame[]; onClose: () => void }) {
  const end = useMemo(() => endMinute(games), [games]);
  const { minute, done, skip } = useMatchClock(end);
  const user = userClub(game);
  const live = report.live && games.some((g) => g.league) ? report.live : null;
  const multi = games.length > 1;
  const views: View[] = ['relato', ...(live ? (['tabla'] as const) : []), ...(done ? (['desglose', 'caja'] as const) : [])];
  const [picked, setPicked] = useState<View | null>(null);
  const view: View = picked && views.includes(picked) ? picked : done ? 'desglose' : live ? 'tabla' : 'relato';
  const setView = (v: View) => setPicked(v);
  const progress = Math.min(100, (100 * minute) / end);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (done) onClose();
      else skip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, onClose, skip]);

  return (
    <div className="fixed inset-0 z-30 flex animate-enter justify-center bg-black/80" role="dialog" aria-modal="true" aria-label="Partido en vivo">
      <div className="flex h-full w-full min-w-0 max-w-[480px] animate-enter-up flex-col bg-bg text-ink">
        <header
          className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))]"
          style={{ backgroundImage: `linear-gradient(180deg, ${tint(user.primary, 0.22)}, ${tint(user.primary, 0.04)})` }}
        >
          <div className="min-w-0">
            {!done && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bad px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-bg">
                <span aria-hidden className="h-1.5 w-1.5 animate-glow rounded-full bg-bg" />
                En vivo
              </span>
            )}
            <div
              className={`truncate font-semibold tabular-nums ${done ? 'font-display text-lg uppercase leading-tight tracking-wide text-ink' : 'mt-1 text-[11px] text-mute'}`}
            >
              Temporada {report.season} · semana {report.week}
            </div>
            {done && <div className="text-[11px] font-semibold text-mute">{multi ? 'Terminaron los partidos' : 'Terminó el partido'}</div>}
          </div>
          <Clock minute={minute} done={done} end={end} />
        </header>
        <div className="relative h-[3px] shrink-0 bg-line" aria-hidden="true">
          <div className={`h-full ${done ? 'bg-mute/60' : 'bg-accent'}`} style={{ width: `${progress}%` }} />
          <span className="absolute inset-y-0 w-0.5 bg-bg" style={{ left: `${(100 * 45) / end}%` }} />
        </div>

        <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-2 pt-2.5">
          <div className="stagger shrink-0 space-y-2">
            {games.map((lg) => (
              <Scoreboard key={lg.key} lg={lg} minute={minute} done={done} compact={multi} />
            ))}
          </div>
          {views.length > 1 && (
            <div
              role="tablist"
              aria-label="Vista del partido"
              className="my-2 grid shrink-0 gap-1 rounded-2xl border border-line bg-card p-1"
              style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}
            >
              {views.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`relative min-h-[44px] min-w-0 truncate rounded-xl px-1 text-xs font-bold uppercase tracking-[0.08em] ${
                    view === v
                      ? 'bg-raised text-ink after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:rounded-full after:bg-accent'
                      : 'text-mute active:bg-raised'
                  }`}
                >
                  {VIEW_LABEL[v]}
                </button>
              ))}
            </div>
          )}
          <div key={view} className={`min-h-0 flex-1 animate-enter overflow-hidden ${views.length > 1 ? '' : 'mt-2'}`}>
            {view === 'relato' && <Feed games={games} minute={minute} done={done} multi={multi} />}
            {view === 'tabla' && live && <LiveTable game={game} live={live} minute={done ? TIMELINE.maxMinute : minute} />}
            {view === 'desglose' && <Analysis games={games} />}
            {view === 'caja' && <WeekCash report={report} games={games} />}
          </div>
        </div>

        <footer className="shrink-0 border-t border-line bg-bg px-3 pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
          {done ? (
            <span key="continue" className="block animate-enter-up">
              <Btn tone="primary" full onClick={onClose}>
                Continuar
              </Btn>
            </span>
          ) : (
            <Btn tone="ghost" full onClick={skip}>
              Saltar al final
            </Btn>
          )}
        </footer>
      </div>
    </div>
  );
}

/** Desglose final de cada partido (3 barras del motor) y el rival continental generado; con varios partidos, de a uno. */
function Analysis({ games }: { games: LiveGame[] }) {
  const [idx, setIdx] = useState(0);
  const lg = games[Math.min(idx, games.length - 1)] ?? games[0];
  if (!lg) return null;
  return (
    <section className="surface h-full min-w-0 overflow-hidden rounded-2xl p-3" aria-label="Desglose del partido">
      {games.length > 1 && (
        <div
          role="group"
          aria-label="Partido"
          className="mb-3 grid gap-1 rounded-xl bg-bg/60 p-1"
          style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}
        >
          {games.map((g, i) => (
            <button
              key={g.key}
              type="button"
              aria-pressed={g === lg}
              onClick={() => setIdx(i)}
              className={`min-h-[44px] min-w-0 truncate rounded-lg px-1 text-xs font-bold uppercase tracking-[0.08em] ${g === lg ? 'bg-raised text-ink ring-1 ring-inset ring-line' : 'text-mute active:bg-raised'}`}
            >
              {g.tag}
            </button>
          ))}
        </div>
      )}
      <div key={lg.key} className="min-w-0 animate-enter">
        {lg.bars ? (
          <Breakdown bars={lg.bars} home={lg.home} away={lg.away} colors={pairColors(lg.home, lg.away)} compact={games.length > 1} />
        ) : (
          <p className="text-sm text-mute">Sin desglose del motor para este partido.</p>
        )}
        {lg.rivalOvr !== null && (
          <p className="mt-2 text-xs tabular-nums text-mute">
            Rival generado:{' '}
            <span className="font-semibold text-ink">OVR {lg.rivalOvr.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
          </p>
        )}
        {lg.bars && games.length === 1 && (
          <p className="mt-4 text-[11px] leading-snug text-mute">
            R efectivo: OVR del XI más moral, forma, táctica, localía y físico. Cuanto más alto, más goles esperados.
          </p>
        )}
      </div>
    </section>
  );
}

/** Movimiento de caja del club en la semana (todo el club, no solo la taquilla). */
function WeekCash({ report, games }: { report: WeekReport; games: LiveGame[] }) {
  const net = report.income - report.expense;
  const att = games.find((g) => g.attendance !== null);
  return (
    <section className="surface h-full min-w-0 overflow-hidden rounded-2xl p-3" aria-label="Caja de la semana">
      <h2 className="label">Neto de la semana</h2>
      <div className={`animate-pop font-display text-[40px] font-bold leading-tight tabular-nums ${net >= 0 ? 'text-ok' : 'text-bad'}`}>{fmtSigned(net)}</div>
      <dl className="stagger mt-2 space-y-1.5 text-sm tabular-nums">
        <div className="flex min-h-[36px] items-center justify-between gap-2 rounded-xl bg-bg/50 px-3">
          <dt className="min-w-0 text-mute">Ingresos</dt>
          <dd className="shrink-0 font-display text-lg font-bold">{fmtExact(report.income)}</dd>
        </div>
        <div className="flex min-h-[36px] items-center justify-between gap-2 rounded-xl bg-bg/50 px-3">
          <dt className="min-w-0 text-mute">Gastos</dt>
          <dd className="shrink-0 font-display text-lg font-bold">{fmtExact(-report.expense)}</dd>
        </div>
      </dl>
      {att && att.attendance !== null && (
        <p className="mt-3 text-xs tabular-nums text-mute">
          Asistencia: <span className="font-display text-base font-bold text-ink">{att.attendance.toLocaleString('es-AR')}</span> espectadores
          {att.userSide === 'home' && !att.neutral ? ' en nuestra cancha' : ''}
        </p>
      )}
      <p className="mt-1 text-[11px] leading-snug text-mute">
        Todo el club: taquilla y palcos si jugamos de local, TV, sponsors y premios, menos sueldos y estructura.
      </p>
    </section>
  );
}
