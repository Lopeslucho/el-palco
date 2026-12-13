/**
 * Copa Nacional y Copa Continental: estado del usuario como cifra protagonista, último cruce y el camino ronda
 * por ronda (nodos conectados: superada, eliminado, en juego, por jugar) con su premio.
 */
import { clubLabel } from '../clubLabel';
import { CALENDAR, CONTINENTAL, ECONOMY, TIERS, continentalReached, fmtDecimal, fmtMoney, positionOf, userClub, type Game } from '../../engine';
import { Crest } from '../Crest';
import { useState, type ReactNode } from 'react';
import { Card, JumpRow, JumpTile, Pill, Screen } from '../kit';
import { VENUE_LABEL, userView } from './zones';

/** Rondas de la Copa Nacional (mismos nombres que el motor usa en los resultados). */
export const CUP_ROUNDS = ['Primera ronda', 'Segunda ronda', 'Tercera ronda', 'Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'] as const;

type Mark = 'won' | 'lost' | 'next' | 'none';
const MARK_TEXT: Record<Mark, string> = { won: 'superada', lost: 'eliminado', next: 'en juego', none: 'por jugar' };

interface PathRow {
  label: string;
  week: string;
  prize: number;
  mark: Mark;
}

function Node({ mark }: { mark: Mark }) {
  if (mark === 'won')
    return (
      <span className="relative flex h-4 w-4 items-center justify-center rounded-full bg-ok text-[9px] font-black leading-none text-bg" aria-hidden="true">
        ✓
      </span>
    );
  if (mark === 'lost')
    return (
      <span className="relative flex h-4 w-4 animate-pop items-center justify-center rounded-full bg-bad text-[9px] font-black leading-none text-bg" aria-hidden="true">
        ✕
      </span>
    );
  if (mark === 'next')
    return (
      <span className="relative flex h-4 w-4 animate-pop items-center justify-center rounded-full bg-bg ring-2 ring-accent" aria-hidden="true">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
      </span>
    );
  return <span className="relative h-2.5 w-2.5 rounded-full bg-raised ring-1 ring-line" aria-hidden="true" />;
}

/**
 * Camino de una copa: una fila por ronda con nodo, nombre, semana y premio. La línea que une los nodos se pinta
 * en verde mientras el club sigue avanzando.
 */
function RoundPath({ caption, rows, head = 'Ronda' }: { caption: string; rows: PathRow[]; head?: string }) {
  return (
    <div className="mt-2">
      <div className="flex items-center gap-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-mute" aria-hidden="true">
        <span className="w-5 shrink-0" />
        <span className="min-w-0 flex-1">{head}</span>
        <span className="w-11 shrink-0 text-right">Sem.</span>
        <span className="w-[68px] shrink-0 text-right">Premio</span>
      </div>
      <ol aria-label={caption} className="stagger">
        {rows.map((r, i) => {
          const last = i === rows.length - 1;
          return (
            <li key={r.label} className={`relative flex h-[31px] items-center gap-2.5 rounded-lg pr-1.5 ${r.mark === 'next' ? 'bg-accent/10' : ''}`}>
              <span className="relative flex h-full w-5 shrink-0 items-center justify-center">
                {!last && <span aria-hidden="true" className={`absolute left-1/2 top-1/2 h-full w-0.5 -translate-x-1/2 ${r.mark === 'won' ? 'bg-ok/60' : 'bg-line'}`} />}
                <Node mark={r.mark} />
              </span>
              <span className={`min-w-0 flex-1 truncate text-sm ${r.mark === 'none' ? 'text-mute' : 'text-ink'} ${r.mark === 'next' ? 'font-bold' : ''} ${r.mark === 'lost' ? 'text-bad' : ''}`}>
                {r.label}
                <span className="sr-only"> ({MARK_TEXT[r.mark]})</span>
              </span>
              <span className="w-11 shrink-0 text-right text-xs tabular-nums text-mute">{r.week}</span>
              <span className={`w-[68px] shrink-0 text-right text-sm font-semibold tabular-nums ${r.mark === 'won' ? 'text-ok' : r.mark === 'none' || r.mark === 'lost' ? 'text-mute' : 'text-ink'}`}>
                {fmtMoney(r.prize)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ClubChip({ game, id, size = 20 }: { game: Game; id: string; size?: number }) {
  const c = game.clubs[id];
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {c && (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={size} />
        </span>
      )}
      <span className="min-w-0 truncate">{clubLabel(c, id)}</span>
    </span>
  );
}

/**
 * Cabecera de una copa: ronda (o resultado) grande a la izquierda y clubes en carrera a la derecha. La semana va en
 * el rótulo y el lado derecho es angosto, así la ronda entra entera a 320 px.
 */
function CupHero({ label, value, suffix, sub, rightLabel, right }: { label: string; value: string; suffix?: string; sub?: string; rightLabel: string; right: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="label truncate">{label}</div>
        <div className="mt-0.5 truncate font-display text-[28px] font-bold leading-none">
          {value}
          {suffix && <span className="ml-1.5 font-sans text-xs font-normal text-mute">{suffix}</span>}
        </div>
        {sub && <div className="mt-1 truncate text-xs text-mute">{sub}</div>}
      </div>
      <div className="min-w-0 max-w-[52%] shrink-0 text-right">
        <div className="label truncate">{rightLabel}</div>
        <div className="mt-0.5">{right}</div>
      </div>
    </div>
  );
}

/** Cifra del lado derecho de la cabecera: número grande y unidad chica. */
function Count({ n, unit }: { n: number; unit: string }) {
  return (
    <div className="font-display text-[28px] font-bold leading-none tabular-nums">
      {n}
      <span className="ml-1 font-sans text-xs font-normal text-mute">{unit}</span>
    </div>
  );
}

export function NationalCupCard({ game }: { game: Game }) {
  const u = userClub(game);
  const cup = game.cup;
  const inCup = game.options.userInCup;
  const out = cup.eliminated[u.id];
  const outIdx = out ? CUP_ROUNDS.indexOf(out as (typeof CUP_ROUNDS)[number]) : -1;
  const champion = cup.winner === u.id;
  const alive = inCup && !out && cup.alive.includes(u.id) && !cup.winner;
  const roundLabel = cup.winner ? 'Terminada' : cup.round >= 5 ? 'Semifinal y final' : (CUP_ROUNDS[cup.round] ?? '—');
  const roundWeek = CALENDAR.cupWeeks[Math.min(cup.round, CALENDAR.cupWeeks.length - 1)];
  const report = game.lastReport && game.lastReport.season === game.season ? game.lastReport : null;
  const last = report?.matches.filter((m) => m.comp === 'Copa') ?? [];
  const status = !inCup
    ? { label: 'No participa', tone: 'neutral' as const }
    : champion
      ? { label: '¡Campeones!', tone: 'good' as const }
      : out
        ? { label: `Eliminado en ${out.toLowerCase()}`, tone: 'bad' as const }
        : { label: 'En carrera', tone: 'good' as const };
  const rows: PathRow[] = CUP_ROUNDS.map((label, i) => {
    let mark: Mark = 'none';
    if (inCup) {
      if (champion) mark = 'won';
      else if (out) mark = i < outIdx ? 'won' : i === outIdx ? 'lost' : 'none';
      else if (alive) mark = i < cup.round ? 'won' : i === cup.round || (cup.round === 5 && i === 6) ? 'next' : 'none';
    }
    const week = CALENDAR.cupWeeks[Math.min(i, CALENDAR.cupWeeks.length - 1)];
    return { label, week: String(week), prize: ECONOMY.cupPrizes[i] ?? 0, mark };
  });
  return (
    <Card title="Copa Nacional" right={<Pill tone={status.tone}>{status.label}</Pill>}>
      <CupHero
        label={cup.winner ? 'Copa' : `Ronda actual · sem. ${roundWeek}`}
        value={roundLabel}
        rightLabel={cup.winner ? 'Campeón' : 'En carrera'}
        right={
          cup.winner ? (
            <div className="flex justify-end text-sm font-semibold">
              <ClubChip game={game} id={cup.winner} />
            </div>
          ) : (
            <Count n={cup.alive.length} unit="clubes" />
          )
        }
      />
      {last.map((m, i) => {
        const v = userView(m, u.id);
        return (
          <div key={i} className="mt-2.5 flex min-h-[44px] animate-enter items-center gap-2 rounded-xl border border-line/60 bg-bg/50 px-2.5">
            <div className="min-w-0 flex-1 text-sm">
              <ClubChip game={game} id={v.rival} />
              <div className="truncate text-[11px] tabular-nums text-mute">
                Último cruce · {m.round} · {VENUE_LABEL[v.venue]}
                {v.pens}
              </div>
            </div>
            <span className={`shrink-0 font-display text-xl font-bold tabular-nums ${v.res === 'G' ? 'text-ok' : v.res === 'P' ? 'text-bad' : 'text-ink'}`}>
              {v.gf}–{v.ga}
            </span>
          </div>
        );
      })}
      <RoundPath caption="Camino y premios de la Copa Nacional por ronda ganada" rows={rows} />
      <p className="mt-1 truncate text-[11px] text-mute">Premio por ronda ganada · rival por sorteo · penales</p>
    </Card>
  );
}

export function ContinentalCard({ game }: { game: Game }) {
  const u = userClub(game);
  const cc = game.continentalCup;
  const requirement = `Clasifican el Top ${CONTINENTAL.leagueSlots} de la ${TIERS[1].name} (N1) y el campeón de la Copa Nacional (si ya está en el Top ${CONTINENTAL.leagueSlots}, entra el ${CONTINENTAL.leagueSlots + 1}°).`;
  const entrant = cc ? cc.entrants.includes(u.id) : false;
  if (!cc || !entrant) {
    const pos = u.tier === 1 ? positionOf(game, u.id) : null;
    const inZone = pos !== null && pos <= CONTINENTAL.leagueSlots;
    return (
      <>
        <Card title="Copa Continental" right={<Pill>No clasificado</Pill>}>
          <CupHero
            label={pos !== null ? `Hoy en la ${TIERS[1].code}` : 'Tu división'}
            value={pos !== null ? `${pos}°` : TIERS[u.tier].code}
            sub={pos !== null ? (inZone ? 'Dentro de la zona para la próxima temporada' : 'Fuera de la zona de clasificación') : TIERS[u.tier].name}
            rightLabel="Clasifican"
            right={<div className="font-display text-[28px] font-bold leading-none tabular-nums">Top {CONTINENTAL.leagueSlots}</div>}
          />
          <p className="mt-2.5 border-t border-line pt-2 text-xs text-mute">
            {requirement}
            {pos === null ? ` Primero hay que llegar a la ${TIERS[1].name}, o ganar la Copa Nacional.` : ''}
          </p>
        </Card>
        <div className="space-y-2">
          <PrizesJump game={game} />
          {cc && <EntrantsJump game={game} />}
        </div>
      </>
    );
  }
  const ties = cc.ties.filter((t) => t.clubId === u.id);
  const reached = continentalReached(game, u.id);
  const alive = cc.alive.includes(u.id) && !cc.winner;
  const champion = cc.winner === u.id;
  const nextWeek = CONTINENTAL.weeks[cc.round];
  const isFinal = cc.round === CONTINENTAL.rounds.length - 1;
  return (
    <>
      <Card title="Copa Continental" right={<Pill tone={champion ? 'good' : alive ? 'info' : 'bad'}>{champion ? '¡Campeones!' : alive ? 'En carrera' : 'Eliminado'}</Pill>}>
        <CupHero
          label={champion ? `Temporada ${cc.season}` : alive ? `Próxima ronda${nextWeek !== undefined ? ` · sem. ${nextWeek}` : ''}` : 'Llegó hasta'}
          value={alive ? (CONTINENTAL.rounds[cc.round] ?? reached) : reached}
          suffix={alive && isFinal ? 'neutral' : undefined}
          rightLabel={champion ? 'Cruces' : cc.winner ? 'Campeón' : 'En carrera'}
          right={
            champion ? (
              <Count n={ties.filter((t) => t.won).length} unit="ganados" />
            ) : cc.winner ? (
              <div className="flex justify-end text-sm font-semibold">
                <ClubChip game={game} id={cc.winner} />
              </div>
            ) : (
              <Count n={cc.alive.length} unit={`de ${cc.entrants.length}`} />
            )
          }
        />
        <div className="label mt-3">Tus cruces</div>
        {ties.length === 0 ? (
          <p className="py-1 text-xs text-mute">Primer cruce en la semana {CONTINENTAL.weeks[0]}: el rival se genera al jugarse.</p>
        ) : (
          <ul className="stagger mt-1 space-y-1.5">
            {ties.map((t, i) => (
              <li key={i} className="flex min-h-[40px] items-center gap-2 rounded-xl border border-line/60 bg-bg/50 py-1 pl-2.5 pr-2">
                <span aria-hidden="true" className={`h-7 w-[3px] shrink-0 rounded-full ${t.won ? 'bg-ok' : 'bg-bad'}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold leading-tight">{t.rival}</div>
                  <div className="truncate text-[11px] leading-tight tabular-nums text-mute">
                    {CONTINENTAL.rounds[i]} · OVR {fmtDecimal(t.rivalOvr)} · {t.neutral ? 'Neutral' : t.home ? 'Local' : 'Visitante'}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`font-display text-xl font-bold leading-tight tabular-nums ${t.won ? 'text-ok' : 'text-bad'}`}>
                    {t.gf}–{t.ga}
                  </div>
                  {t.pens && (
                    <div className="text-[11px] leading-tight tabular-nums text-mute">
                      pen. {t.pens.for}–{t.pens.against}
                    </div>
                  )}
                </div>
                <span className="sr-only">{t.won ? 'Pasa' : 'Eliminado'}</span>
              </li>
            ))}
          </ul>
        )}
        {alive && <p className="mt-1.5 truncate text-[11px] text-mute">Cada cruce resta físico en la fecha de liga de esa semana.</p>}
      </Card>
      <ContinentalJumps game={game} />
    </>
  );
}

function PrizeLadder({ game }: { game: Game }) {
  const u = userClub(game);
  const cc = game.continentalCup;
  const entrant = cc?.entrants.includes(u.id) ?? false;
  const ties = cc ? cc.ties.filter((t) => t.clubId === u.id) : [];
  const alive = cc?.alive.includes(u.id) ?? false;
  const rows: PathRow[] = [
    { label: 'Clasificación', week: '1', prize: CONTINENTAL.prizeEntry, mark: entrant ? 'won' : 'none' },
    ...CONTINENTAL.rounds.map((r, i) => {
      const t = ties[i];
      const mark: Mark = !entrant ? 'none' : t ? (t.won ? 'won' : 'lost') : alive && cc?.round === i ? 'next' : 'none';
      return { label: r, week: String(CONTINENTAL.weeks[i]), prize: CONTINENTAL.prizes[i] as number, mark };
    }),
  ];
  const champion = CONTINENTAL.prizeEntry + CONTINENTAL.prizes.reduce((s, x) => s + x, 0);
  return (
    <section className="surface animate-enter-up rounded-2xl p-3.5">
      <div className="label">Campeón (total)</div>
      <div className="font-display text-[38px] font-bold leading-none tabular-nums">{fmtMoney(champion)}</div>
      <div className="mt-1 text-xs text-mute">Se cobra cada ronda ganada; clasificar ya paga.</div>
      <div className="mt-2 border-t border-line pt-1">
        <RoundPath caption="Premios de la Copa Continental" head="Ronda ganada" rows={rows} />
      </div>
    </section>
  );
}

const PRIZES_TITLE = 'Premios continentales';
const ENTRANTS_TITLE = 'Clubes en la Continental';

/** Fila de salto a la escalera de premios de la Continental (subpantalla). */
function PrizesJump({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <JumpRow title="Premios por ronda" sub={`Clasificar ya paga ${fmtMoney(CONTINENTAL.prizeEntry)}`} onClick={() => setOpen(true)} />
      {open && (
        <Screen title={PRIZES_TITLE} onBack={() => setOpen(false)} backLabel="Tabla">
          <PrizeLadder game={game} />
        </Screen>
      )}
    </>
  );
}

/** Fila de salto a la lista de clubes de la liga en la copa (subpantalla). */
function EntrantsJump({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  const cc = game.continentalCup;
  if (!cc) return null;
  return (
    <>
      <JumpRow title="Clubes de la liga en la copa" sub={`${cc.entrants.length} clubes · ronda a la que llegó cada uno`} onClick={() => setOpen(true)} />
      {open && (
        <Screen title={ENTRANTS_TITLE} onBack={() => setOpen(false)} backLabel="Tabla">
          <Entrants game={game} />
        </Screen>
      )}
    </>
  );
}

/**
 * Saltos de la Continental cuando el club juega: dos mosaicos lado a lado (premios y clubes de la liga). Las
 * subpantallas se dibujan como hermanas de la grilla, nunca dentro de un ancestro animado.
 */
function ContinentalJumps({ game }: { game: Game }) {
  const [open, setOpen] = useState<'prizes' | 'entrants' | null>(null);
  const cc = game.continentalCup;
  if (!cc) return null;
  const champion = CONTINENTAL.prizeEntry + CONTINENTAL.prizes.reduce((s, x) => s + x, 0);
  const close = () => setOpen(null);
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <JumpTile title="Premios" value={fmtMoney(champion)} sub="Total al campeón" onClick={() => setOpen('prizes')} />
        <JumpTile title="Clubes de la liga" value={`${cc.entrants.length} clubes`} sub="Ronda de cada uno" onClick={() => setOpen('entrants')} />
      </div>
      {open === 'prizes' && (
        <Screen title={PRIZES_TITLE} onBack={close} backLabel="Tabla">
          <PrizeLadder game={game} />
        </Screen>
      )}
      {open === 'entrants' && (
        <Screen title={ENTRANTS_TITLE} onBack={close} backLabel="Tabla">
          <Entrants game={game} />
        </Screen>
      )}
    </>
  );
}

function Entrants({ game }: { game: Game }) {
  const cc = game.continentalCup;
  if (!cc) return null;
  return (
    <Card title={`Clubes de la liga en la copa (${cc.entrants.length})`}>
      <ul className="stagger divide-y divide-line/60">
        {cc.entrants.map((id) => {
          const r = continentalReached(game, id);
          const alive = cc.alive.includes(id);
          const mine = id === game.userId;
          return (
            <li key={id} className={`flex min-h-[44px] items-center gap-2 text-sm ${mine ? 'font-semibold text-accent' : ''}`}>
              <span className="min-w-0 flex-1">
                <ClubChip game={game} id={id} />
              </span>
              <Pill tone={cc.winner === id ? 'good' : alive ? 'info' : 'neutral'}>{cc.winner === id ? 'Campeón' : alive ? `En ${r.toLowerCase()}` : r}</Pill>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
