import { useCallback, useEffect, useMemo, useState } from 'react';
import { TIMELINE, userClub, type Game, type MatchEvent, type WeekReport } from '../../engine';
import { Btn, Pill, readMatchSpeed, tint } from '../kit';
import { Crest } from '../Crest';
import { Breakdown } from './Breakdown';
import { LiveTable } from './LiveTable';
import { clockLabel, endMinute, liveGames, outcome, scoreAt, type LiveGame } from './liveModel';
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

type View = 'relato' | 'tabla' | 'desglose' | 'caja';
const VIEW_LABEL: Record<View, string> = { relato: 'Relato', tabla: 'Tabla', desglose: 'Desglose', caja: 'Caja' };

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
  const views: View[] = ['relato', ...(live ? (['tabla'] as const) : []), ...(done ? (['desglose', 'caja'] as const) : [])];
  const [picked, setPicked] = useState<View | null>(null);
  const view: View = picked && views.includes(picked) ? picked : done ? 'desglose' : live ? 'tabla' : 'relato';
  const setView = (v: View) => setPicked(v);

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

        <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col overflow-hidden px-3 pb-2 pt-2">
          <div className="shrink-0 space-y-2">
            {games.map((lg) => (
              <ScoreCard key={lg.key} lg={lg} minute={minute} done={done} />
            ))}
          </div>
          <div role="tablist" aria-label="Vista del partido" className="my-2 grid shrink-0 gap-1 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-1" style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}>
            {views.map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                className={`min-h-[44px] min-w-0 truncate rounded-lg px-1 text-xs font-semibold uppercase ${view === v ? 'bg-[#2C2C2E] text-[#F5F5F7]' : 'text-[#A1A1AA]'}`}
              >
                {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {view === 'relato' && <Feed games={games} minute={minute} done={done} multi={multi} />}
            {view === 'tabla' && live && <LiveTable game={game} live={live} minute={done ? TIMELINE.maxMinute : minute} />}
            {view === 'desglose' && <Analysis games={games} />}
            {view === 'caja' && <WeekCash report={report} games={games} />}
          </div>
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
  // Una palabra larga (Middlesbrough, Huddersfield) va en letra más chica para no cortarse a la mitad.
  const longWord = Math.max(...t.name.split(' ').map((w) => w.length)) > 10;
  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${side === 'away' ? 'flex-row-reverse text-right' : ''}`}>
      <Crest crest={t.crest} size={30} />
      <span className="min-w-0">
        <span lang="en" className={`line-clamp-2 hyphens-auto break-words ${longWord ? "text-[10px] tracking-tight" : "text-xs"} font-semibold leading-tight ${t.isUser ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'}`}>{t.name}</span>
        {flash && <span className={`text-[10px] font-bold ${t.isUser ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>¡GOL!</span>}
      </span>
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
    <section className={`min-w-0 rounded-xl border bg-[#1C1C1E] px-2.5 py-2 motion-safe:transition-colors ${border}`}>
      <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
          {lg.title}
          {lg.neutral ? ' · neutral' : ''}
        </h2>
        {res && <Pill tone={res.tone === 'good' ? 'good' : res.tone === 'bad' ? 'bad' : 'neutral'}>{res.text}</Pill>}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <TeamCell lg={lg} side="home" flash={flashHome} />
        <div className="flex flex-col items-center">
          <div className="font-display text-3xl font-bold leading-none tabular-nums" aria-live="polite">
            {!done && !lg.events ? '–' : `${h} – ${a}`}
          </div>
          {done && lg.pens && <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#F59E0B]">Pen. {lg.pens.home} – {lg.pens.away}</div>}
        </div>
        <TeamCell lg={lg} side="away" flash={flashAway} />
      </div>
    </section>
  );
}

/** Desglose final de cada partido (3 barras del motor) y el rival continental generado. */
function Analysis({ games }: { games: LiveGame[] }) {
  return (
    <section className="h-full min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 pb-2" aria-label="Desglose del partido">
      {games.map((lg) => (
        <div key={lg.key} className="min-w-0">
          {games.length > 1 && <div className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{lg.title}</div>}
          {lg.bars ? <Breakdown bars={lg.bars} homeName={lg.home.name} awayName={lg.away.name} /> : <p className="pt-2 text-xs text-[#A1A1AA]">Sin desglose.</p>}
          {lg.rivalOvr !== null && (
            <p className="mt-1 text-[11px] tabular-nums text-[#A1A1AA]">
              Rival generado: OVR {lg.rivalOvr.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

/** Movimiento de caja del club en la semana (todo el club, no solo la taquilla). */
function WeekCash({ report, games }: { report: WeekReport; games: LiveGame[] }) {
  const net = report.income - report.expense;
  const att = games.find((g) => g.attendance !== null);
  return (
    <section className="h-full min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3" aria-label="Caja de la semana">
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
      {att && att.attendance !== null && (
        <p className="mt-2 text-xs tabular-nums text-[#A1A1AA]">
          Asistencia: <span className="font-semibold text-[#F5F5F7]">{att.attendance.toLocaleString('es-AR')}</span> espectadores
          {att.userSide === 'home' && !att.neutral ? ' en nuestra cancha' : ''}
        </p>
      )}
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
    <section className="flex h-full min-w-0 flex-col rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2" aria-label="Relato del partido">
      <ol data-scroll-body="list" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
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
    <li className="grid grid-cols-[40px_20px_minmax(0,1fr)] items-start gap-1 text-sm leading-tight">
      <span className="pt-0.5 text-right text-xs font-semibold tabular-nums text-[#A1A1AA]">{minute === null ? '' : clockLabel(minute)}</span>
      <span aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className={`block truncate font-semibold ${TONE[tone]}`}>
          {text}
          {sub && <span className="font-normal text-[#A1A1AA]"> · {sub}</span>}
        </span>
      </span>
    </li>
  );
}
