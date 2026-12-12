import { useCallback, useEffect, useMemo, useState } from 'react';
import { TIMELINE, userClub, type Game, type MatchEvent, type WeekReport } from '../../engine';
import { Btn, Pill, readMatchSpeed, tint } from '../kit';
import { Crest } from '../Crest';
import { Breakdown } from './Breakdown';
import { LiveTable } from './LiveTable';
import { clockLabel, endMinute, liveGames, other, outcome, scoreAt, type LiveGame } from './liveModel';
import { fmtExact, fmtSigned } from './money';

/** Duración real del partido en vivo (1' → 90' + descuento). */
const DURATION_MS = 3000;
/** Minutos de juego durante los que el marcador destaca un gol reciente. */
const GOAL_FLASH = 6;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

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

/** Partido en vivo: marcador, reloj, relato, tabla en vivo (fechas 34–38) y desglose final. */
export function MatchTicker({ game, report, onClose }: { game: Game; report: WeekReport; onClose: () => void }) {
  const games = useMemo(() => liveGames(game, report), [game, report]);
  if (games.length === 0) return null;
  return <Ticker key={`${report.season}-${report.week}`} game={game} report={report} games={games} onClose={onClose} />;
}

function Ticker({ game, report, games, onClose }: { game: Game; report: WeekReport; games: LiveGame[]; onClose: () => void }) {
  const end = useMemo(() => endMinute(games), [games]);
  const { minute, done, skip } = useMatchClock(end);
  const user = userClub(game);
  const live = report.live && games.some((g) => g.league) ? report.live : null;
  const multi = games.length > 1;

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
    <div className="fixed inset-0 z-30 flex justify-center bg-black/80" role="dialog" aria-modal="true" aria-label="Partido en vivo">
      <div className="flex h-full w-full min-w-0 max-w-[480px] flex-col bg-[#121212] text-[#F5F5F7]">
        <header
          className="flex items-center justify-between gap-2 border-b border-[#2C2C2E] px-3 py-2"
          style={{ backgroundImage: `linear-gradient(180deg, ${tint(user.primary, 0.18)}, ${tint(user.primary, 0.06)})` }}
        >
          <div className="min-w-0">
            {done ? (
              <Pill tone="neutral">FINAL</Pill>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EF4444]/15 px-2 py-0.5 text-[11px] font-semibold text-[#EF4444]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444] motion-safe:animate-pulse" />
                EN VIVO
              </span>
            )}
            <div className="mt-0.5 truncate text-[11px] tabular-nums text-[#A1A1AA]">
              Temporada {report.season} · semana {report.week}
            </div>
          </div>
          <div className="font-display text-3xl font-bold tabular-nums">{done ? 'FIN' : clockLabel(minute)}</div>
        </header>
        <div className="h-1 bg-[#2C2C2E]" aria-hidden="true">
          <div className="h-full bg-[#10B981]" style={{ width: `${(100 * minute) / end}%` }} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-3">
          {games.map((lg) => (
            <ScoreCard key={lg.key} lg={lg} minute={minute} done={done} />
          ))}
          {live && <LiveTable game={game} live={live} minute={done ? TIMELINE.maxMinute : minute} />}
          {done && <WeekCash report={report} />}
          <Feed games={games} minute={minute} done={done} multi={multi} />
        </div>

        <footer className="border-t border-[#2C2C2E] bg-[#121212] px-3 pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
          {done ? (
            <Btn tone="primary" full onClick={onClose}>
              Continuar
            </Btn>
          ) : (
            <Btn tone="ghost" full onClick={skip}>
              Saltar
            </Btn>
          )}
        </footer>
      </div>
    </div>
  );
}

function TeamCell({ lg, side, flash }: { lg: LiveGame; side: 'home' | 'away'; flash: boolean }) {
  const t = lg[side];
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      <Crest crest={t.crest} size={40} />
      <span className={`line-clamp-2 max-w-full break-words text-xs font-semibold leading-tight ${t.isUser ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'}`}>{t.name}</span>
      <span className="h-[18px]">{flash && <Pill tone={t.isUser ? 'good' : 'bad'}>¡GOL!</Pill>}</span>
    </div>
  );
}

function ScoreCard({ lg, minute, done }: { lg: LiveGame; minute: number; done: boolean }) {
  const [h, a] = scoreAt(lg, minute, done);
  const recent = (side: 'home' | 'away') =>
    !done && (lg.events ?? []).some((e) => e.side === side && (e.type === 'goal' || e.type === 'own_goal') && e.minute <= minute && minute - e.minute < GOAL_FLASH);
  const flashHome = recent('home');
  const flashAway = recent('away');
  const flashUser = (flashHome && lg.userSide === 'home') || (flashAway && lg.userSide === 'away');
  const border = flashHome || flashAway ? (flashUser ? 'border-[#10B981]' : 'border-[#EF4444]') : 'border-[#2C2C2E]';
  const res = done ? outcome(lg) : null;
  return (
    <section className={`mb-3 min-w-0 rounded-xl border bg-[#1C1C1E] p-3 motion-safe:transition-colors ${border}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">{lg.title}</h2>
        {lg.neutral && <span className="shrink-0 text-[11px] text-[#A1A1AA]">Cancha neutral</span>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
        <TeamCell lg={lg} side="home" flash={flashHome} />
        <div className="flex flex-col items-center pt-1">
          <div className="font-display text-4xl font-bold leading-none tabular-nums" aria-live="polite">
            {!done && !lg.events ? '–' : `${h} – ${a}`}
          </div>
          {done && lg.pens && <div className="mt-1 text-xs font-semibold tabular-nums text-[#F59E0B]">Penales {lg.pens.home} – {lg.pens.away}</div>}
        </div>
        <TeamCell lg={lg} side="away" flash={flashAway} />
      </div>
      {res && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          <Pill tone={res.tone === 'good' ? 'good' : res.tone === 'bad' ? 'bad' : 'neutral'}>{res.text}</Pill>
          {lg.pens && lg.winner && <span className="text-[11px] text-[#A1A1AA]">Empate en el tiempo de juego: {lg[lg.winner].name} ganó la definición.</span>}
        </div>
      )}
      {done && lg.attendance !== null && (
        <p className="mt-2 text-center text-xs tabular-nums text-[#A1A1AA]">
          Asistencia: <span className="font-semibold text-[#F5F5F7]">{lg.attendance.toLocaleString('es-AR')}</span> espectadores
          {lg.userSide === 'home' && !lg.neutral ? ' en nuestra cancha' : ''}
        </p>
      )}
      {done && lg.bars && <Breakdown bars={lg.bars} homeName={lg.home.name} awayName={lg.away.name} />}
      {done && lg.rivalOvr !== null && (
        <p className="mt-3 border-t border-[#2C2C2E] pt-2 text-xs tabular-nums text-[#A1A1AA]">
          Rival continental generado: {lg[other(lg.userSide)].name}, OVR{' '}
          {lg.rivalOvr.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          {lg.neutral ? ' · final en cancha neutral' : lg.userSide === 'home' ? ' · jugamos de local' : ' · jugamos de visitante'}.
        </p>
      )}
    </section>
  );
}

/** Movimiento de caja del club en la semana (todo el club, no solo la taquilla). */
function WeekCash({ report }: { report: WeekReport }) {
  const net = report.income - report.expense;
  return (
    <section className="mb-3 min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3" aria-label="Caja de la semana">
      <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Caja de la semana</h2>
      <dl className="space-y-1 text-sm tabular-nums">
        <div className="flex justify-between gap-2">
          <dt className="min-w-0 text-[#A1A1AA]">Ingresos de la semana</dt>
          <dd className="shrink-0 font-semibold">{fmtExact(report.income)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="min-w-0 text-[#A1A1AA]">Gastos de la semana</dt>
          <dd className="shrink-0 font-semibold">{fmtExact(-report.expense)}</dd>
        </div>
        <div className="flex justify-between gap-2 border-t border-[#2C2C2E] pt-1">
          <dt className="font-semibold">Neto de la semana</dt>
          <dd className={`shrink-0 font-bold ${net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{fmtSigned(net)}</dd>
        </div>
      </dl>
      <p className="mt-1 text-[11px] text-[#A1A1AA]">Todo el club: taquilla y palcos si jugamos de local, TV, sponsors y premios, menos sueldos y estructura.</p>
    </section>
  );
}

interface FeedItem {
  key: string;
  minute: number;
  icon: string;
  text: string;
  sub: string;
  tone: 'good' | 'bad' | 'warn' | 'neutral';
}

function eventItem(lg: LiveGame, e: MatchEvent, i: number, multi: boolean): FeedItem {
  const team = lg[e.side];
  const mine = e.side === lg.userSide;
  const prefix = multi ? `${lg.tag} · ` : '';
  const base = { key: `${lg.key}-${i}`, minute: e.minute };
  if (e.type === 'goal') {
    const who = e.playerId < 0 ? team.name : e.playerName;
    return { ...base, icon: '⚽', text: mine ? `¡Gol de ${who}!` : `Gol de ${who}`, sub: `${prefix}${team.name}`, tone: mine ? 'good' : 'bad' };
  }
  if (e.type === 'own_goal') {
    return { ...base, icon: '⚽', text: `Gol en contra de ${e.playerName}`, sub: `${prefix}a favor de ${team.name}`, tone: mine ? 'good' : 'bad' };
  }
  return { ...base, icon: '🚑', text: `Lesión de ${e.playerName}`, sub: `${prefix}${team.name}`, tone: mine ? 'warn' : 'neutral' };
}

const TONE: Record<FeedItem['tone'], string> = {
  good: 'text-[#10B981]',
  bad: 'text-[#EF4444]',
  warn: 'text-[#F59E0B]',
  neutral: 'text-[#F5F5F7]',
};

function Feed({ games, minute, done, multi }: { games: LiveGame[]; minute: number; done: boolean; multi: boolean }) {
  const items = useMemo(() => {
    const all: FeedItem[] = [];
    for (const lg of games) (lg.events ?? []).forEach((e, i) => all.push(eventItem(lg, e, i, multi)));
    return all.sort((x, y) => x.minute - y.minute);
  }, [games, multi]);
  // Orden cronológico con el entretiempo intercalado; se muestra lo más reciente arriba.
  const upTo = items.filter((it) => it.minute <= minute);
  if (minute > 45) {
    const at = upTo.findIndex((it) => it.minute > 45);
    upTo.splice(at < 0 ? upTo.length : at, 0, { key: 'ht', minute: 45, icon: '⏸', text: 'Entretiempo', sub: '', tone: 'neutral' });
  }
  const shown = upTo.reverse();
  return (
    <section className="mb-3 min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3" aria-label="Relato del partido">
      <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Relato</h2>
      <ol className="space-y-1.5">
        {done && <FeedRow minute={null} icon="🏁" text="Final del partido" sub={games.some((g) => g.pens) ? 'Hubo definición por penales.' : ''} tone="neutral" />}
        {shown.map((it) => (
          <FeedRow key={it.key} minute={it.minute} icon={it.icon} text={it.text} sub={it.sub} tone={it.tone} />
        ))}
        <FeedRow minute={null} icon="⏱" text="Arranca el partido" sub="" tone="neutral" />
      </ol>
    </section>
  );
}

function FeedRow({ minute, icon, text, sub, tone }: { minute: number | null; icon: string; text: string; sub: string; tone: FeedItem['tone'] }) {
  return (
    <li className="grid grid-cols-[40px_20px_minmax(0,1fr)] items-start gap-1 text-sm">
      <span className="pt-0.5 text-right text-xs font-semibold tabular-nums text-[#A1A1AA]">{minute === null ? '' : clockLabel(minute)}</span>
      <span aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className={`block truncate font-semibold ${TONE[tone]}`}>{text}</span>
        {sub && <span className="block truncate text-[11px] text-[#A1A1AA]">{sub}</span>}
      </span>
    </li>
  );
}
