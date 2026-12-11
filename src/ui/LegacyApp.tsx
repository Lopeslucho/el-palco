/** REFERENCIA de la UI de la Fase 1: no se importa. Copiar lo útil a los módulos nuevos; se borra al cerrar la Fase 2B. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ClosingPanel } from './ClosingPanel';
import {
  CALENDAR,
  ECONOMY,
  PLAYERS,
  TIERS,
  addNews,
  advanceWeek,
  approvalBand,
  bestXI,
  clubDebtCap,
  courseCost,
  createCareer,
  fmtMoney,
  fmtWeekly,
  inWindow,
  infraWeekly,
  loanOutCount,
  loanOutPlayer,
  loansOut,
  positionOf,
  projectAnnual,
  releasePlayer,
  requestStyleChange,
  resolveDecision,
  sendManagerToCourse,
  setDirective,
  setPricing,
  severanceCost,
  standings,
  startWorks,
  stdCapacity,
  takeLoan,
  teamOvr,
  userClub,
  weeklyWages,
  worksQuote,
  type Club,
  type Decision,
  type Directive,
  type Game,
  type MatchResult,
  type Player,
  type Style,
  type WorkKind,
} from '../engine';
import { CloudBackup } from './CloudBackup';
import { Crest } from './Crest';
import { STADIUM_LEVEL_LABELS, StadiumVisual, stadiumLevelFor } from './StadiumVisual';
import { clearGame, exportGame, importGame, loadGame, saveGame } from './storage';

type Tab = 'inicio' | 'tabla' | 'plantel' | 'club' | 'noticias';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Inicio', icon: '◉' },
  { id: 'tabla', label: 'Tabla', icon: '☰' },
  { id: 'plantel', label: 'Plantel', icon: '⚑' },
  { id: 'club', label: 'Club', icon: '⌂' },
  { id: 'noticias', label: 'Noticias', icon: '✉' },
];

const DIRECTIVES: Directive[] = ['Formar y Vender', 'Equilibrado', 'Ganar Ya'];
const STYLES: Style[] = ['Posesión', 'Mixto', 'Directo'];
const WORKS: { kind: WorkKind; label: string }[] = [
  { kind: 'capacity', label: 'Ampliar tribunas' },
  { kind: 'comfort', label: 'Comodidad y palcos' },
  { kind: 'academy', label: 'Cantera' },
];

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function weekLabel(week: number): string {
  if (week < CALENDAR.leagueStart) return `Pretemporada · semana ${week}`;
  if (week <= CALENDAR.leagueEnd) return `Fecha ${week - CALENDAR.leagueStart + 1} de 38`;
  return 'Play-offs';
}

function tint(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Aplica una acción del motor sobre una copia: el estado de React nunca se muta. */
function useGameState() {
  const [game, setGame] = useState<Game | null>(() => loadGame());
  useEffect(() => {
    if (game) saveGame(game);
  }, [game]);
  const act = <T,>(fn: (g: Game) => T): T | undefined => {
    if (!game) return undefined;
    const next = structuredClone(game);
    const out = fn(next);
    setGame(next);
    return out;
  };
  return { game, setGame, act };
}

export default function LegacyApp() {
  const { game, setGame, act } = useGameState();
  const [tab, setTab] = useState<Tab>('inicio');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!game) return <StartScreen onStart={(g) => setGame(g)} onError={setToast} toast={toast} />;

  const club = userClub(game);
  const say = (msg: string | undefined) => msg && setToast(msg);

  return (
    <Shell>
      <Header game={game} club={club} />
      {game.gameOver ? (
        <GameOver
          game={game}
          onRestart={() => {
            clearGame();
            setGame(null);
          }}
        />
      ) : (
        <main className="flex-1 overflow-y-auto px-3 pb-36 pt-3">
          {game.closing && <ClosingPanel game={game} act={act} say={say} />}
          {!game.closing && tab === 'inicio' && <Home game={game} act={act} say={say} />}
          {!game.closing && tab === 'tabla' && <Table game={game} />}
          {!game.closing && tab === 'plantel' && <Squad game={game} act={act} say={say} />}
          {!game.closing && tab === 'club' && (
            <ClubTab
              game={game}
              act={act}
              say={say}
              onReset={() => {
                clearGame();
                setGame(null);
              }}
              onImport={(g) => {
                setGame(g);
                say('Partida importada.');
              }}
            />
          )}
          {!game.closing && tab === 'noticias' && <News game={game} />}
        </main>
      )}
      {!game.gameOver && !game.closing && (
        <>
          <AdvanceBar
            game={game}
            onWeek={() => act((g) => advanceWeek(g))}
            onSeason={() =>
              act((g) => {
                // El humano decide el cierre: se simula hasta la semana 44 y se abre el asistente.
                const s = g.season;
                let guard = 0;
                while (!g.gameOver && !g.closing && g.season === s && guard++ < 60) advanceWeek(g);
              })
            }
          />
          <nav className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-[480px] -translate-x-1/2 grid-cols-5 border-t border-[#2C2C2E] bg-[#121212] pb-[env(safe-area-inset-bottom)]">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-xs font-semibold uppercase tracking-wide ${tab === t.id ? 'text-white' : 'text-neutral-500'}`}
              >
                <span aria-hidden className="text-base leading-none">
                  {t.icon}
                </span>
                {t.label}
                {t.id === 'inicio' && game.decisions.length > 0 && (
                  <span className="sr-only">{game.decisions.length} decisiones pendientes</span>
                )}
              </button>
            ))}
          </nav>
        </>
      )}
      {toast && (
        <div className="fixed left-1/2 top-4 z-30 w-[92%] max-w-[440px] -translate-x-1/2 rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-4 py-3 text-sm shadow-lg">
          {toast}
        </div>
      )}
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Estructura                                                          */
/* ------------------------------------------------------------------ */
function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-[#121212] text-neutral-100">{children}</div>;
}

function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mb-3 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3">
      {title && (
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

function Btn({
  children,
  onClick,
  tone = 'neutral',
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: 'neutral' | 'primary' | 'danger';
  disabled?: boolean;
}) {
  const tones = {
    neutral: 'bg-[#2C2C2E] text-neutral-100',
    primary: 'bg-emerald-600 text-white',
    danger: 'bg-red-700/80 text-white',
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">{label}</div>
      <div className="font-display text-lg font-bold leading-tight">{value}</div>
      {sub && <div className="text-[11px] text-neutral-400">{sub}</div>}
    </div>
  );
}

function Header({ game, club }: { game: Game; club: Club }) {
  const played = standings(game, club.tier).some((r) => r.p > 0);
  const pos = played ? `${positionOf(game, club.id)}°` : '—';
  const band = approvalBand(club.approval);
  return (
    <header
      className="sticky top-0 z-10 border-b border-[#2C2C2E] px-3 pb-3 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur"
      style={{ background: `linear-gradient(180deg, ${tint(club.primary, 0.2)}, rgba(18,18,18,0.95))` }}
    >
      <div className="mb-2 flex items-center gap-3">
        <Crest crest={club.crest} size={44} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xl font-bold uppercase leading-tight">{club.name}</div>
          <div className="text-xs text-neutral-300">
            {TIERS[club.tier].name} · Temporada {game.year}/{String((game.year + 1) % 100).padStart(2, '0')} · {weekLabel(game.week)}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <Stat label="Posición" value={pos} sub={TIERS[club.tier].code} />
        <Stat label="Caja" value={fmtMoney(club.balance)} sub={club.adminWeeksLeft !== null ? `¡Alerta! ${club.adminWeeksLeft} sem` : undefined} />
        <Stat label="Aprobación" value={`${Math.round(club.approval)}`} sub={band.name} />
        <Stat label="DT" value={`${Math.round(club.manager.confidence)}`} sub="confianza" />
      </div>
    </header>
  );
}

function AdvanceBar({ game, onWeek, onSeason }: { game: Game; onWeek: () => void; onSeason: () => void }) {
  const pending = game.decisions.length;
  return (
    <div className="fixed bottom-[calc(52px+env(safe-area-inset-bottom))] left-1/2 z-20 w-full max-w-[480px] -translate-x-1/2 border-t border-[#2C2C2E] bg-[#121212]/95 px-3 py-2">
      {pending > 0 && (
        <div className="mb-1 text-center text-[11px] text-amber-300">
          {pending} decisión{pending > 1 ? 'es' : ''} pendiente{pending > 1 ? 's' : ''}: si vencen, se aplica la opción por defecto.
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="primary" onClick={onWeek}>
          Avanzar semana
        </Btn>
        <Btn onClick={onSeason}>Simular temporada</Btn>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pantallas                                                           */
/* ------------------------------------------------------------------ */
function StartScreen({ onStart, onError, toast }: { onStart: (g: Game) => void; onError: (m: string) => void; toast: string | null }) {
  const [seed, setSeed] = useState(randomSeed);
  const preview = useMemo(() => createCareer({ seed }), [seed]);
  const club = userClub(preview);
  const file = useRef<HTMLInputElement>(null);
  return (
    <Shell>
      <main className="flex flex-1 flex-col justify-center gap-4 px-4 py-8">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase tracking-tight">Chairman XI</h1>
          <p className="mt-1 text-neutral-400">Sos el presidente. El DT ficha, vos decidís. Del amateurismo a la Premier.</p>
        </div>
        <Card title="Tu club">
          <div className="flex items-center gap-3 rounded-lg p-2" style={{ background: tint(club.primary, 0.15) }}>
            <Crest crest={club.crest} size={72} />
            <div>
              <div className="font-display text-2xl font-bold uppercase">{club.name}</div>
              <div className="text-sm text-neutral-300">
                {TIERS[club.tier].name} · OVR {teamOvr(club).toFixed(1)} · Caja {fmtMoney(club.balance)}
              </div>
            </div>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={() => setSeed(randomSeed())}>Sortear otro club</Btn>
          <Btn tone="primary" onClick={() => onStart(createCareer({ seed }))}>
            Empezar carrera
          </Btn>
        </div>
        <Btn onClick={() => file.current?.click()}>Importar partida (JSON)</Btn>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              onStart(await importGame(f));
            } catch (err) {
              onError(err instanceof Error ? err.message : 'No se pudo importar.');
            }
          }}
        />
        {toast && <p className="text-center text-sm text-amber-300">{toast}</p>}
      </main>
    </Shell>
  );
}

function GameOver({ game, onRestart }: { game: Game; onRestart: () => void }) {
  return (
    <main className="flex-1 px-3 py-6">
      <Card title="Fin de la gestión">
        <p className="font-display text-2xl font-bold uppercase text-red-400">Game Over</p>
        <p className="mt-1 text-neutral-300">{game.gameOver?.reason}</p>
      </Card>
      <Card title="Tu historia">
        <ul className="space-y-1 text-sm tabular-nums">
          {game.history.map((h) => (
            <li key={h.season} className="flex justify-between">
              <span>
                {h.year} · {TIERS[h.tier].code}
              </span>
              <span>
                {h.position}° {h.promoted ? '↑' : h.relegated ? '↓' : ''}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Btn tone="primary" onClick={onRestart}>
        Nueva carrera
      </Btn>
    </main>
  );
}

type Act = <T>(fn: (g: Game) => T) => T | undefined;
type Say = (m: string | undefined) => void;

function Home({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const report = game.lastReport;
  const mine = report?.matches.filter((m) => m.home === club.id || m.away === club.id) ?? [];
  return (
    <>
      {game.decisions.map((d) => (
        <DecisionCard
          key={d.id}
          d={d}
          onPick={(opt) =>
            say(
              act((g) => {
                const msg = resolveDecision(g, d.id, opt);
                addNews(g, msg);
                return msg;
              }),
            )
          }
        />
      ))}
      {mine.map((m, i) => (
        <MatchCard key={i} game={game} m={m} />
      ))}
      <Card title="Resumen">
        <div className="grid grid-cols-3 gap-1.5">
          <Stat label="OVR XI" value={teamOvr(club).toFixed(1)} />
          <Stat label="Masa salarial" value={fmtMoney(weeklyWages(club))} sub="por semana" />
          <Stat label="Hinchada" value={club.fanbase.toLocaleString('es-AR')} sub={`cap. ${club.stadium.capacity.toLocaleString('es-AR')}`} />
        </div>
        <div className="mt-2 text-xs text-neutral-400">
          DT {club.manager.name} · C {club.manager.C} · M {club.manager.M} · S {club.manager.S} · {club.manager.style} · Directiva:{' '}
          {club.directive}
        </div>
      </Card>
      {report && report.news.length > 0 && (
        <Card title="Esta semana">
          <ul className="space-y-1 text-sm text-neutral-300">
            {report.news.slice(0, 6).map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function DecisionCard({ d, onPick }: { d: Decision; onPick: (option: string) => void }) {
  return (
    <Card title="Decisión" right={<span className="text-[11px] text-neutral-500">vence sem. {d.expires}</span>}>
      <div className="font-display text-lg font-bold leading-tight">{d.title}</div>
      <p className="mb-2 mt-1 text-sm text-neutral-300">{d.body}</p>
      <div className="space-y-2">
        {d.options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onPick(o.id)}
            className="block min-h-[44px] w-full rounded-lg border border-[#2C2C2E] bg-[#121212] px-3 py-2 text-left"
          >
            <div className="text-sm font-semibold">
              {o.label}
              {o.id === d.defaultOption && <span className="ml-2 text-[10px] uppercase text-neutral-500">por defecto</span>}
            </div>
            <div className="text-xs text-neutral-400">{o.consequence}</div>
          </button>
        ))}
      </div>
    </Card>
  );
}

function Bar({ label, home, away }: { label: string; home: number; away: number }) {
  const total = Math.abs(home) + Math.abs(away) || 1;
  return (
    <div className="mb-1.5">
      <div className="flex justify-between text-[11px] tabular-nums text-neutral-400">
        <span>{home.toFixed(1)}</span>
        <span className="uppercase tracking-wider">{label}</span>
        <span>{away.toFixed(1)}</span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded bg-[#2C2C2E]">
        <div className="bg-emerald-500" style={{ width: `${(100 * Math.abs(home)) / total}%` }} />
        <div className="bg-sky-500" style={{ width: `${(100 * Math.abs(away)) / total}%` }} />
      </div>
    </div>
  );
}

function MatchCard({ game, m }: { game: Game; m: MatchResult }) {
  const home = game.clubs[m.home];
  const away = game.clubs[m.away];
  if (!home || !away) return null;
  return (
    <Card title={`${m.comp} · ${m.round}`} right={m.attendance ? <span className="text-[11px] text-neutral-500">{m.attendance.toLocaleString('es-AR')} esp.</span> : undefined}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Crest crest={home.crest} size={32} />
          <span className="truncate text-sm font-semibold">{home.short}</span>
        </div>
        <div className="font-display text-3xl font-bold tabular-nums">
          {m.hg} – {m.ag}
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <span className="truncate text-sm font-semibold">{away.short}</span>
          <Crest crest={away.crest} size={32} />
        </div>
      </div>
      {m.pens && (
        <div className="mb-2 text-center text-xs text-amber-300">
          Penales: {m.pens.home} – {m.pens.away}
        </div>
      )}
      <Bar label="Calidad XI" home={m.bars.home.base} away={m.bars.away.base} />
      <Bar label="Moral + forma" home={m.bars.home.moraleForm} away={m.bars.away.moraleForm} />
      <Bar label="Táctica + localía + físico" home={m.bars.home.tacticHomePhysical} away={m.bars.away.tacticHomePhysical} />
    </Card>
  );
}

function Table({ game }: { game: Game }) {
  const club = userClub(game);
  const rows = standings(game, club.tier);
  return (
    <Card title={TIERS[club.tier].name}>
      <div className="grid grid-cols-[28px_1fr_36px_44px_40px] gap-x-1 border-b border-[#2C2C2E] pb-1 text-[11px] uppercase tracking-wider text-neutral-500">
        <span>#</span>
        <span>Club</span>
        <span className="text-right">PJ</span>
        <span className="text-right">DG</span>
        <span className="text-right">Pts</span>
      </div>
      {rows.map((r, i) => {
        const c = game.clubs[r.id];
        const zone = i < 2 ? 'border-l-emerald-500' : i < 6 ? 'border-l-sky-500' : i >= 17 ? 'border-l-red-500' : 'border-l-transparent';
        return (
          <div
            key={r.id}
            className={`grid min-h-[36px] grid-cols-[28px_1fr_36px_44px_40px] items-center gap-x-1 border-l-2 pl-1 text-sm tabular-nums ${zone} ${r.id === club.id ? 'bg-white/5 font-semibold' : ''}`}
          >
            <span>{i + 1}</span>
            <span className="flex min-w-0 items-center gap-1.5">
              {c && <Crest crest={c.crest} size={20} />}
              <span className="truncate">{c?.name ?? r.id}</span>
            </span>
            <span className="text-right">{r.p}</span>
            <span className="text-right">{r.gf - r.ga > 0 ? `+${r.gf - r.ga}` : r.gf - r.ga}</span>
            <span className="text-right font-semibold">{r.pts}</span>
          </div>
        );
      })}
      <p className="mt-2 text-[11px] text-neutral-500">Verde: ascenso directo · Azul: play-off · Rojo: descenso.</p>
    </Card>
  );
}

const WINDOWS_LABEL = `semanas ${CALENDAR.windows.map(([a, b]) => `${a}–${b}`).join(' y ')}`;

/** Motivo por el que hoy no se puede ceder a un juvenil elegible (null si se puede). */
function loanOutBlock(game: Game, club: Club, p: Player): string | null {
  if (p.years <= 1) return 'Su contrato vence esta temporada: no se puede ceder.';
  if (!inWindow(game.week)) return `Las cesiones se acuerdan en las ventanas (${WINDOWS_LABEL}).`;
  if (loanOutCount(club) >= PLAYERS.maxLoansOut) return `Cupo lleno: ya tenés ${PLAYERS.maxLoansOut} juveniles cedidos.`;
  if (club.squad.length <= PLAYERS.minSquad) return `El plantel no puede bajar de ${PLAYERS.minSquad}.`;
  return null;
}

function Squad({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const xi = new Set(bestXI(club).map((x) => x.player?.id));
  const order = { POR: 0, DEF: 1, MED: 2, DEL: 3 } as const;
  const players = [...club.squad].sort((a, b) => order[a.pos] - order[b.pos] || b.ovr - a.ovr);
  const loaned = loansOut(club);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <Card title={`Plantel · ${club.squad.length} jugadores`}>
        <div className="grid grid-cols-[40px_1fr_40px_44px_72px] gap-x-1 border-b border-[#2C2C2E] pb-1 text-[11px] uppercase tracking-wider text-neutral-500">
          <span>Pos</span>
          <span>Jugador</span>
          <span className="text-right">OVR</span>
          <span className="text-right">Moral</span>
          <span className="text-right">Sueldo</span>
        </div>
        {players.map((p) => (
          <div key={p.id} className="border-b border-[#2C2C2E]/60">
            <button
              type="button"
              onClick={() => setOpen(open === p.id ? null : p.id)}
              className="grid min-h-[44px] w-full grid-cols-[40px_1fr_40px_44px_72px] items-center gap-x-1 text-left text-sm tabular-nums"
            >
              <span className="text-xs text-neutral-400">{p.pos}</span>
              <span className="min-w-0 truncate">
                {xi.has(p.id) ? '● ' : ''}
                {p.name} <span className="text-xs text-neutral-500">{p.age}</span>
              </span>
              <span className="text-right font-semibold">{p.ovr}</span>
              <span className={`text-right ${p.morale < 40 ? 'text-red-400' : p.morale > 70 ? 'text-emerald-400' : ''}`}>{Math.round(p.morale)}</span>
              <span className="text-right text-xs">{fmtMoney(p.wage)}</span>
            </button>
            {open === p.id && (
              <div className="mb-2 rounded-lg bg-[#121212] p-2 text-xs text-neutral-300">
                <div>
                  {p.personality} · potencial {p.pot} · contrato {p.years} año{p.years === 1 ? '' : 's'}
                  {p.loanFrom ? ' · cedido' : ''}
                  {p.underpaid ? ' · mal pago (no renueva)' : ''}
                  {p.injury > 0 ? ` · lesionado ${p.injury} sem` : ''}
                </div>
                {!p.loanFrom && p.age <= PLAYERS.loanOutMaxAge && (
                  <LoanOutAction
                    p={p}
                    squadSize={club.squad.length}
                    block={loanOutBlock(game, club, p)}
                    onLoan={() => say(act((g) => loanOutPlayer(g, p.id).message))}
                  />
                )}
                {!p.loanFrom && (
                  <div className="mt-2">
                    <Btn tone="danger" onClick={() => say(act((g) => releasePlayer(g, p.id).message))}>
                      Rescindir: indemnización {fmtMoney(severanceCost(p, game.week))}
                    </Btn>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        <p className="mt-2 text-[11px] text-neutral-500">● titular. Fichajes (pedidos del DT) y cesiones de juveniles: solo en las ventanas ({WINDOWS_LABEL}).</p>
      </Card>
      {loaned.length > 0 && (
        <Card title={`Cedidos (${loaned.length}/${PLAYERS.maxLoansOut})`}>
          <div className="grid grid-cols-[40px_1fr_40px_minmax(0,1fr)] gap-x-1 border-b border-[#2C2C2E] pb-1 text-[11px] uppercase tracking-wider text-neutral-500">
            <span>Pos</span>
            <span>Jugador</span>
            <span className="text-right">OVR</span>
            <span className="text-right">Cedido a</span>
          </div>
          {loaned.map((p) => (
            <div
              key={p.id}
              className="grid min-h-[44px] grid-cols-[40px_1fr_40px_minmax(0,1fr)] items-center gap-x-1 border-b border-[#2C2C2E]/60 text-sm tabular-nums"
            >
              <span className="text-xs text-neutral-400">{p.pos}</span>
              <span className="min-w-0 truncate">
                {p.name} <span className="text-xs text-neutral-500">{p.age}</span>
              </span>
              <span className="text-right font-semibold">{p.ovr}</span>
              <span className="truncate text-right text-xs text-neutral-300">{(p.loanTo && game.clubs[p.loanTo]?.name) || '—'}</span>
            </div>
          ))}
          <p className="mt-2 text-[11px] text-neutral-500">
            Vuelven a fin de temporada. Seguís pagando el {Math.round((1 - PLAYERS.loanWageShare) * 100)} % de sus sueldos:{' '}
            {fmtWeekly(loaned.reduce((s, p) => s + p.wage * (1 - PLAYERS.loanWageShare), 0))}.
          </p>
        </Card>
      )}
    </>
  );
}

function LoanOutAction({ p, squadSize, block, onLoan }: { p: Player; squadSize: number; block: string | null; onLoan: () => void }) {
  const saving = p.wage * PLAYERS.loanWageShare;
  return (
    <div className="mt-2">
      <Btn disabled={block !== null} onClick={onLoan}>
        Ceder hasta fin de temporada
      </Btn>
      <p className={`mt-1 ${block ? 'text-amber-300' : 'text-neutral-400'}`}>
        {block ??
          `Ahorrás ${fmtWeekly(saving)} (el club que lo recibe paga el ${Math.round(PLAYERS.loanWageShare * 100)} % del sueldo) y liberás un lugar del plantel (quedan ${squadSize - 1}/${PLAYERS.maxSquad}). Vuelve a fin de temporada.`}
      </p>
    </div>
  );
}

function ClubTab({
  game,
  act,
  say,
  onReset,
  onImport,
}: {
  game: Game;
  act: Act;
  say: Say;
  onReset: () => void;
  onImport: (g: Game) => void;
}) {
  const club = userClub(game);
  const proj = projectAnnual(club);
  const file = useRef<HTMLInputElement>(null);
  const course = courseCost(club);
  const canCourse = club.manager.lastCourseSeason !== game.season;
  const std = stdCapacity(club.tier);
  const stadiumLevel = stadiumLevelFor(club.stadium.capacity, std, club.stadium.comfort);
  return (
    <>
      <Card title="Finanzas">
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label="Ingreso proyectado" value={fmtMoney(proj.total)} sub="por temporada" />
          <Stat label="Tope de deuda" value={fmtMoney(-clubDebtCap(club))} sub={`interés ${(ECONOMY.weeklyInterest * 100).toFixed(2)} %/sem`} />
          <Stat label="Sueldos" value={fmtWeekly(weeklyWages(club))} sub={`presupuesto ${fmtMoney(club.wageBudget)}`} />
          <Stat label="Infraestructura" value={fmtWeekly(infraWeekly(club))} />
        </div>
      </Card>

      <Card title="Entradas y abonos">
        <label className="block text-sm">
          Precio de la entrada: <b className="tabular-nums">£{(TIERS[club.tier].refTicket * club.pricing.p).toFixed(2)}</b> ({Math.round(club.pricing.p * 100)} % de la referencia)
          <input
            type="range"
            min={ECONOMY.priceMin}
            max={ECONOMY.priceMax}
            step={0.05}
            value={club.pricing.p}
            onChange={(e) => act((g) => setPricing(g, Number(e.target.value)))}
            className="mt-1 h-11 w-full accent-emerald-500"
          />
        </label>
        <label className="mt-1 block text-sm">
          Descuento de abonos: <b className="tabular-nums">{Math.round(club.pricing.d * 100)} %</b>
          {game.week !== 1 && <span className="text-xs text-neutral-500"> (solo en la semana 1)</span>}
          <input
            type="range"
            min={ECONOMY.discountMin}
            max={ECONOMY.discountMax}
            step={0.01}
            disabled={game.week !== 1}
            value={club.pricing.d}
            onChange={(e) => say(act((g) => setPricing(g, g.clubs[g.userId]?.pricing.p ?? 1, Number(e.target.value)).message))}
            className="mt-1 h-11 w-full accent-emerald-500 disabled:opacity-40"
          />
        </label>
        <p className="text-xs text-neutral-400">
          Subir el precio por encima de la referencia resta aprobación en cada partido de local. Taquilla proyectada {fmtMoney(proj.gate + proj.seasonTickets)}.
        </p>
      </Card>

      <Card title="Directiva de mercado">
        <div className="grid grid-cols-3 gap-1.5">
          {DIRECTIVES.map((d) => (
            <Btn key={d} tone={club.directive === d ? 'primary' : 'neutral'} onClick={() => say(act((g) => setDirective(g, d).message))}>
              {d}
            </Btn>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-400">Guía los pedidos del DT. «Ganar Ya» exige confianza del DT de 40 o más.</p>
      </Card>

      <Card title={`DT · ${club.manager.name}`}>
        <div className="mb-2 text-sm text-neutral-300">
          C {club.manager.C} · M {club.manager.M} · S {club.manager.S} · potencial {club.manager.pot} · confianza {Math.round(club.manager.confidence)}
        </div>
        <Btn disabled={!canCourse} onClick={() => say(act((g) => sendManagerToCourse(g).message))}>
          Curso de capacitación: {fmtMoney(course)} (+1 a +2)
        </Btn>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {STYLES.map((s) => (
            <Btn key={s} tone={club.manager.style === s ? 'primary' : 'neutral'} onClick={() => say(act((g) => requestStyleChange(g, s).message))}>
              {s}
            </Btn>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-400">Cambiar el estilo cuesta −10 de confianza y −1.0 táctico durante 6 partidos.</p>
      </Card>

      <Card title="Estadio" right={<span className="text-xs font-semibold tabular-nums text-neutral-400">Nivel {stadiumLevel}/6</span>}>
        <StadiumVisual level={stadiumLevel} primary={club.primary} />
        <p className="mt-1 text-xs text-neutral-400">
          {STADIUM_LEVEL_LABELS[stadiumLevel]} · {club.stadium.capacity.toLocaleString('es-AR')} lugares (estándar de la división {std.toLocaleString('es-AR')})
        </p>
      </Card>

      <Card title="Obras">
        <div className="space-y-2">
          {WORKS.map((w) => {
            const q = worksQuote(club, w.kind);
            const busy = club.stadium.works.find((x) => x.kind === w.kind);
            return (
              <Btn key={w.kind} disabled={!q.available || Boolean(busy)} onClick={() => say(act((g) => startWorks(g, w.kind).message))}>
                {w.label}: {busy ? `en obra, ${busy.weeksLeft} sem` : q.available ? `${fmtMoney(q.cost)} · ${q.weeks} sem` : 'al máximo'}
              </Btn>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-neutral-400">
          Comodidad {Math.round(club.stadium.comfort * 100)} % · Cantera nivel {club.stadium.academy} · Capacidad {club.stadium.capacity.toLocaleString('es-AR')}
        </p>
      </Card>

      {TIERS[club.tier].bankLoans && (
        <Card title="Banco">
          <Btn onClick={() => say(act((g) => takeLoan(g, TIERS[g.clubs[g.userId]?.tier ?? 4].annualRevenue * 0.1).message))}>
            Pedir préstamo de {fmtMoney(TIERS[club.tier].annualRevenue * 0.1)} a 2 años
          </Btn>
        </Card>
      )}

      <Card title="Partida">
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={() => exportGame(game, club.short)}>Exportar JSON</Btn>
          <Btn onClick={() => file.current?.click()}>Importar JSON</Btn>
        </div>
        <CloudBackup game={game} onReplace={onImport} />
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              onImport(await importGame(f));
            } catch (err) {
              say(err instanceof Error ? err.message : 'No se pudo importar.');
            }
          }}
        />
        <div className="mt-2">
          <Btn
            tone="danger"
            onClick={() => {
              if (window.confirm('¿Abandonar esta carrera? Se borra el guardado automático.')) onReset();
            }}
          >
            Abandonar carrera
          </Btn>
        </div>
        <p className="mt-2 text-xs text-neutral-500">La partida se guarda sola en este navegador después de cada acción.</p>
      </Card>
    </>
  );
}

function News({ game }: { game: Game }) {
  return (
    <Card title="Noticias">
      {game.news.length === 0 && <p className="text-sm text-neutral-400">Sin novedades.</p>}
      <ul className="space-y-2">
        {[...game.news].reverse().map((n, i) => (
          <li key={i} className="border-b border-[#2C2C2E]/60 pb-2 text-sm">
            <div className="text-[11px] text-neutral-500">
              Temporada {n.season} · semana {n.week}
            </div>
            {n.text}
          </li>
        ))}
      </ul>
    </Card>
  );
}
