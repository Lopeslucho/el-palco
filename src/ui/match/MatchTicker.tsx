import { useCallback, useEffect, useMemo, useState } from 'react';
import { CONTINENTAL, TIMELINE, fmtDecimal, userClub, type Game, type WeekReport } from '../../engine';
import { Crest } from '../Crest';
import { SoldOutNote, soldOutOf } from '../club/SoldOut';
import { readMatchSpeed, tint } from '../kit';
import { DockButton, NAV_SPACE } from '../shell/ActionDock';
import { Breakdown } from './Breakdown';
import { Feed } from './Feed';
import { LiveTable } from './LiveTable';
import { clockLabel, endMinute, liveGames, type LiveGame } from './liveModel';
import { fmtExact, fmtSigned } from './money';
import { Scoreboard, prefersReducedMotion, type Density } from './Scoreboard';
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
  const density: Density = games.length >= 3 ? 'tight' : multi ? 'compact' : 'full';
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
    <div
      className="fixed inset-x-0 top-0 z-30 flex animate-enter justify-center bg-black/80"
      style={{ bottom: NAV_SPACE }}
      role="dialog"
      aria-modal="true"
      aria-label="Partido en vivo"
    >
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
          <div className={`stagger shrink-0 ${density === 'tight' ? 'space-y-1.5' : 'space-y-2'}`}>
            {games.map((lg) => (
              <Scoreboard key={lg.key} lg={lg} minute={minute} done={done} density={density} />
            ))}
          </div>
          {views.length > 1 && (
            <div
              role="tablist"
              aria-label="Vista del partido"
              className={`grid shrink-0 gap-1 rounded-2xl border border-line bg-card p-1 ${density === 'tight' ? 'my-1.5' : 'my-2'}`}
              style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}
            >
              {views.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={`relative min-h-[44px] min-w-0 truncate rounded-xl px-1 font-bold uppercase ${views.length > 3 ? 'text-[11px] tracking-[0.03em]' : 'text-xs tracking-[0.08em]'} ${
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

        {/* Mismo rectángulo que el botón fijo del resto de la app: el overlay deja a la vista el lugar de las pestañas. */}
        <div data-dock className="shrink-0 border-t border-line/70 bg-bg px-3 py-1.5">
          <DockButton onClick={done ? onClose : skip}>{done ? 'Continuar' : 'Saltar al final'}</DockButton>
        </div>
      </div>
    </div>
  );
}

/** Desglose final de cada partido (3 barras del motor) o el rival continental generado; con varios partidos, de a uno. */
function Analysis({ games }: { games: LiveGame[] }) {
  // Arranca en el primer partido que trae desglose (el continental no lo tiene).
  const [idx, setIdx] = useState(() => Math.max(0, games.findIndex((g) => g.bars)));
  const lg = games[Math.min(idx, games.length - 1)] ?? games[0];
  if (!lg) return null;
  const multi = games.length > 1;
  const dense = games.length > 2;
  return (
    <section className={`surface max-h-full min-w-0 overflow-hidden rounded-2xl ${dense ? 'p-2' : multi ? 'p-2.5' : 'p-3'}`} aria-label="Desglose del partido">
      {multi && (
        <div
          role="group"
          aria-label="Partido"
          className={`grid gap-1 rounded-xl bg-bg/60 ${dense ? 'mb-2 p-0.5' : 'mb-2.5 p-1'}`}
          style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}
        >
          {games.map((g, i) => (
            <button
              key={g.key}
              type="button"
              aria-pressed={g === lg}
              onClick={() => setIdx(i)}
              className={`min-h-[44px] min-w-0 truncate rounded-lg px-1 text-xs font-bold uppercase ${games.length > 2 ? 'tracking-[0.03em]' : 'tracking-[0.08em]'} ${g === lg ? 'bg-raised text-ink ring-1 ring-inset ring-line' : 'text-mute active:bg-raised'}`}
            >
              {g.tag}
            </button>
          ))}
        </div>
      )}
      <div key={lg.key} className="min-w-0 animate-enter">
        {lg.bars ? (
          <Breakdown bars={lg.bars} home={lg.home} away={lg.away} colors={pairColors(lg.home, lg.away)} density={dense ? 'dense' : multi ? 'compact' : 'full'} />
        ) : lg.rivalOvr !== null ? (
          <RivalCard lg={lg} />
        ) : (
          <p className="text-sm text-mute">Sin desglose del motor para este partido.</p>
        )}
        {lg.bars && !multi && (
          <p className="mt-4 text-[11px] leading-snug text-mute">
            R efectivo: OVR del XI más moral, forma, táctica, localía y físico. Cuanto más alto, más goles esperados.
          </p>
        )}
      </div>
    </section>
  );
}

const fmtOvr = (v: number): string => fmtDecimal(v);

/** Partido continental: el motor no arma las 3 barras; se muestra el rival generado y el nivel de la ronda. */
function RivalCard({ lg }: { lg: LiveGame }) {
  const rival = lg.userSide === 'home' ? lg.away : lg.home;
  const ri = (CONTINENTAL.rounds as readonly string[]).indexOf(lg.round);
  const range = CONTINENTAL.rivalOvr[ri];
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-3">
        <span className="shrink-0 animate-pop">
          <Crest crest={rival.crest} size={52} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="label truncate">{lg.derby ? 'Derbi inglés' : 'Rival generado'}</div>
          <div className="truncate font-display text-lg font-bold uppercase leading-tight">{rival.name}</div>
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="font-display text-[34px] font-bold leading-none tabular-nums text-ink">{fmtOvr(lg.rivalOvr ?? 0)}</span>
            <span className="label">OVR</span>
          </div>
        </div>
        {range && !lg.derby && (
          <div className="shrink-0 rounded-xl bg-bg/60 px-2.5 py-1.5 text-center ring-1 ring-inset ring-line">
            <div className="label">Ronda</div>
            <div className="font-display text-base font-bold leading-tight tabular-nums">
              {range[0]}–{range[1]}
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 text-[11px] leading-snug text-mute">
        {lg.derby
          ? 'Dos clubes de la liga inglesa se cruzan: es un partido entre equipos reales, con su OVR actual.'
          : 'Los rivales de la Copa Continental se generan con un OVR del rango de cada ronda: estos partidos no traen el desglose de 3 barras.'}
      </p>
    </div>
  );
}

/** Movimiento de caja del club en la semana (todo el club, no solo la taquilla). */
export function WeekCash({ report, games }: { report: WeekReport; games: LiveGame[] }) {
  // La devolución de capital de un préstamo sale de la caja, pero no es gasto: va en su propio renglón.
  const capital = report.loanCapital ?? 0;
  const net = report.income - report.expense - capital;
  const att = games.find((g) => g.attendance !== null);
  const lg = games.find((g) => g.league && typeof g.fanDelta === 'number');
  const fans = lg && typeof lg.fanDelta === 'number' ? Math.round(lg.fanDelta) : null;
  const gate = att && att.userSide === 'home' && !att.neutral && typeof att.gate === 'number' ? att.gate : null;
  const sold = att && att.userSide === 'home' && !att.neutral ? soldOutOf(att, true) : null;
  return (
    <section className="surface max-h-full min-w-0 overflow-hidden rounded-2xl p-3" aria-label="Caja de la semana">
      <h2 className="label">Neto de la semana</h2>
      <div className={`mt-1 animate-pop font-display text-[40px] font-bold leading-none tabular-nums ${net >= 0 ? 'text-ok' : 'text-bad'}`}>{fmtSigned(net)}</div>
      <dl className="stagger mt-2.5 space-y-1.5 text-sm tabular-nums">
        <div className="flex min-h-[36px] items-center justify-between gap-2 rounded-xl bg-bg/50 px-3">
          <dt className="min-w-0 text-mute">Ingresos</dt>
          <dd className="shrink-0 font-display text-lg font-bold">{fmtExact(report.income)}</dd>
        </div>
        <div className="flex min-h-[36px] items-center justify-between gap-2 rounded-xl bg-bg/50 px-3">
          <dt className="min-w-0 text-mute">Gastos</dt>
          <dd className="shrink-0 font-display text-lg font-bold">{fmtExact(-report.expense)}</dd>
        </div>
        {capital >= 0.5 && (
          <div className="flex min-h-[36px] items-center justify-between gap-2 rounded-xl bg-bg/50 px-3">
            <dt className="min-w-0 truncate text-mute">Devolución de capital</dt>
            <dd className="shrink-0 font-display text-lg font-bold">{fmtExact(-capital)}</dd>
          </div>
        )}
      </dl>
      {(gate !== null || fans !== null) && (
        <div className={`mt-1.5 grid gap-1.5 ${gate !== null && fans !== null ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {gate !== null && (
            <div className="min-w-0 rounded-xl bg-bg/50 px-3 py-1.5 text-sm tabular-nums">
              <div className="truncate text-[11px] leading-tight text-mute">Taquilla del partido</div>
              <b className="block truncate font-display text-lg font-bold leading-tight text-ok">{fmtExact(gate)}</b>
            </div>
          )}
          {fans !== null && (
            <div data-fan-delta className="min-w-0 rounded-xl bg-bg/50 px-3 py-1.5 text-sm tabular-nums">
              <div className="truncate text-[11px] leading-tight text-mute">Hinchada</div>
              <b className={`block truncate font-display text-lg font-bold leading-tight ${fans > 0 ? 'text-ok' : fans < 0 ? 'text-bad' : 'text-ink'}`}>
                {fans > 0 ? `+${fans.toLocaleString('es-AR')}` : fans < 0 ? `−${Math.abs(fans).toLocaleString('es-AR')}` : 'sin cambios'}
              </b>
            </div>
          )}
        </div>
      )}
      {att && att.attendance !== null && (
        <p className="mt-2 text-xs tabular-nums text-mute">
          Asistencia: <span className="font-display text-base font-bold text-ink">{att.attendance.toLocaleString('es-AR')}</span>
          {att.capacity !== undefined && att.userSide === 'home' && !att.neutral ? ` / ${att.capacity.toLocaleString('es-AR')}` : ''} espectadores
        </p>
      )}
      {sold && (
        <div className="mt-2">
          <SoldOutNote turnedAway={sold.turnedAway} />
        </div>
      )}
      <p className="mt-1 text-[11px] leading-snug text-mute">Todo el club: taquilla, TV, sponsors y premios, menos sueldos y estructura.</p>
    </section>
  );
}
