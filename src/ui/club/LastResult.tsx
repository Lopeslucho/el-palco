import { CONTINENTAL, continentalRoundAt, userClub, type ContinentalTie, type Game, type MatchEvent, type MatchResult } from '../../engine';
import { Crest } from '../Crest';
import { Pill } from '../kit';
import { fmtDec, fmtInt } from './parts';
import { SoldOutNote, soldOutOf } from './SoldOut';

/** Partido del usuario en el último informe, normalizado (liga, copa, play-off o continental). */
export interface UserResult {
  key: string;
  label: string;
  homeName: string;
  awayName: string;
  hg: number;
  ag: number;
  pens: { home: number; away: number } | null;
  outcome: { label: string; tone: 'good' | 'bad' | 'neutral' };
  match: MatchResult | null;
  tie: ContinentalTie | null;
  week: number;
  /** Eliminamos en copa a un club 2+ divisiones arriba (Fase 3). */
  giantKilling: boolean;
  /** Partido de local con las entradas agotadas (Bloque 4); null si no aplica. */
  soldOut: { turnedAway: number } | null;
}

function outcomeOf(won: boolean | null): UserResult['outcome'] {
  if (won === null) return { label: 'Empate', tone: 'neutral' };
  return won ? { label: 'Victoria', tone: 'good' } : { label: 'Derrota', tone: 'bad' };
}

export function lastUserResults(game: Game): UserResult[] {
  const report = game.lastReport;
  if (!report) return [];
  const me = game.userId;
  const out: UserResult[] = [];
  const feats = userClub(game).records.giantKillings ?? [];
  report.matches.forEach((m, i) => {
    if (m.home !== me && m.away !== me) return;
    const won = m.winner ? m.winner === me : m.hg === m.ag ? null : m.hg > m.ag === (m.home === me);
    out.push({
      key: `m${i}`,
      label: `${m.comp === 'Playoff' ? 'Play-off' : m.comp} · ${m.round}`,
      homeName: game.clubs[m.home]?.short ?? m.home,
      awayName: game.clubs[m.away]?.short ?? m.away,
      hg: m.hg,
      ag: m.ag,
      pens: m.pens,
      outcome: outcomeOf(won),
      match: m,
      tie: null,
      week: report.week,
      giantKilling:
        m.comp === 'Copa' &&
        won === true &&
        feats.some((f) => f.season === report.season && f.round === m.round && f.opponent === game.clubs[m.home === me ? m.away : m.home]?.name),
      soldOut: soldOutOf(m, m.home === me && !m.neutral),
    });
  });
  const t = report.continental;
  if (t) {
    const userHome = t.home || t.neutral;
    const r = continentalRoundAt(report.week);
    const short = userClub(game).short;
    out.unshift({
      key: 'cont',
      label: `Copa Continental${r >= 0 ? ` · ${CONTINENTAL.rounds[r]}` : ''}`,
      homeName: userHome ? short : t.rival,
      awayName: userHome ? t.rival : short,
      hg: userHome ? t.gf : t.ga,
      ag: userHome ? t.ga : t.gf,
      pens: t.pens ? (userHome ? { home: t.pens.for, away: t.pens.against } : { home: t.pens.against, away: t.pens.for }) : null,
      outcome: t.won ? { label: 'Pasa', tone: 'good' } : { label: 'Eliminado', tone: 'bad' },
      match: null,
      tie: t,
      week: report.week,
      giantKilling: false,
      soldOut: null,
    });
  }
  return out;
}

/** Línea compacta: competencia, marcador y resultado. */
export function ResultLine({ r }: { r: UserResult }) {
  return (
    <div className="min-w-0">
      {r.giantKilling && (
        <div className="mb-1.5 animate-pop rounded-lg bg-ok/15 px-2 py-1 font-display text-sm font-bold uppercase tracking-wider text-ok">Hazaña de copa</div>
      )}
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <span className="min-w-0 flex-1">
          <span className="label block truncate">{r.label}</span>
          <span className="block truncate font-semibold text-ink">
            {r.homeName}{' '}
            <span className="mx-0.5 inline-block rounded-md bg-bg/70 px-1.5 font-display text-lg font-bold leading-snug tabular-nums ring-1 ring-inset ring-line">
              {r.hg}–{r.ag}
            </span>{' '}
            {r.awayName}
            {r.pens && (
              <span className="ml-1 text-xs font-normal tabular-nums text-warn">
                ({r.pens.home}–{r.pens.away} pen.)
              </span>
            )}
          </span>
        </span>
        <Pill tone={r.outcome.tone}>{r.outcome.label}</Pill>
      </div>
      {r.soldOut && (
        <div className="mt-1.5">
          <SoldOutNote turnedAway={r.soldOut.turnedAway} />
        </div>
      )}
    </div>
  );
}

function Bar({ label, home, away }: { label: string; home: number; away: number }) {
  const total = Math.abs(home) + Math.abs(away) || 1;
  return (
    <div className="mb-1.5">
      <div className="flex justify-between gap-2 text-[11px] tabular-nums text-mute">
        <span>{fmtDec(home)}</span>
        <span className="truncate uppercase tracking-wider">{label}</span>
        <span>{fmtDec(away)}</span>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded bg-line">
        <div className="bg-ok" style={{ width: `${(100 * Math.abs(home)) / total}%` }} />
        <div className="bg-info" style={{ width: `${(100 * Math.abs(away)) / total}%` }} />
      </div>
    </div>
  );
}

const minute = (m: number): string => (m > 90 ? `90+${m - 90}'` : `${m}'`);

function EventLine({ e, align }: { e: MatchEvent; align: 'left' | 'right' }) {
  const injury = e.type === 'injury';
  const suffix = e.type === 'own_goal' ? ' (e.c.)' : injury ? ' (lesión)' : '';
  return (
    <li className={`flex min-w-0 items-baseline gap-1 text-xs ${injury ? 'text-warn' : 'text-ink'} ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <span aria-hidden className="shrink-0 text-[9px]">
        {injury ? '✚' : '●'}
      </span>
      <span className="shrink-0 tabular-nums text-mute">{minute(e.minute)}</span>
      <span className="min-w-0 truncate">
        {e.playerName}
        {suffix}
      </span>
    </li>
  );
}

/** Goleadores (y lesiones) de la línea de tiempo: local a la izquierda, visitante a la derecha. */
function Scorers({ events }: { events: MatchEvent[] | undefined }) {
  if (!events || events.length === 0) return null;
  const sorted = [...events].sort((a, b) => a.minute - b.minute);
  return (
    <div className="mb-2 grid grid-cols-2 gap-2">
      <ul className="min-w-0 space-y-0.5">
        {sorted
          .filter((e) => e.side === 'home')
          .map((e, i) => (
            <EventLine key={i} e={e} align="left" />
          ))}
      </ul>
      <ul className="min-w-0 space-y-0.5">
        {sorted
          .filter((e) => e.side === 'away')
          .map((e, i) => (
            <EventLine key={i} e={e} align="right" />
          ))}
      </ul>
    </div>
  );
}

/** Desglose del partido: escudos, goleadores y las 3 barras auditables del motor. */
export function ResultDetail({ game, r }: { game: Game; r: UserResult }) {
  const m = r.match;
  if (m) {
    const home = game.clubs[m.home];
    const away = game.clubs[m.away];
    return (
      <div className="min-w-0">
        <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {home && <Crest crest={home.crest} size={28} />}
            <span className="truncate text-sm font-semibold">{home?.short}</span>
          </div>
          <div className="shrink-0 font-display text-2xl font-bold tabular-nums">
            {m.hg} – {m.ag}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <span className="truncate text-sm font-semibold">{away?.short}</span>
            {away && <Crest crest={away.crest} size={28} />}
          </div>
        </div>
        <Scorers events={m.events} />
        <Bar label="Calidad XI" home={m.bars.home.base} away={m.bars.away.base} />
        <Bar label="Moral + forma" home={m.bars.home.moraleForm} away={m.bars.away.moraleForm} />
        <Bar label="Táctica + localía + físico" home={m.bars.home.tacticHomePhysical} away={m.bars.away.tacticHomePhysical} />
        {m.attendance !== null && <div className="text-right text-[11px] tabular-nums text-mute">{fmtInt(m.attendance)} espectadores</div>}
      </div>
    );
  }
  const t = r.tie;
  if (!t) return null;
  return (
    <div className="min-w-0">
      <Scorers events={t.events} />
      <p className="text-xs text-mute">
        {t.rivalClubId ? 'Derbi inglés, rival de OVR' : 'Rival generado de OVR'} <span className="tabular-nums">{fmtDec(t.rivalOvr)}</span>, {t.neutral ? 'en cancha neutral' : t.home ? 'de local' : 'de visitante'}.
      </p>
    </div>
  );
}
