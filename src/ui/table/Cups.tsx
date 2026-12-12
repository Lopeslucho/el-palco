/**
 * Copa Nacional y Copa Continental: estado del usuario, cruce actual, ronda y escalera de premios.
 */
import { clubLabel } from '../clubLabel';
import { CALENDAR, CONTINENTAL, ECONOMY, TIERS, continentalReached, fmtMoney, positionOf, userClub, type Game } from '../../engine';
import { Crest } from '../Crest';
import { useState } from 'react';
import { Card, JumpRow, Pill, Screen } from '../kit';
import { VENUE_LABEL, userView } from './zones';

/** Rondas de la Copa Nacional (mismos nombres que el motor usa en los resultados). */
export const CUP_ROUNDS = ['Primera ronda', 'Segunda ronda', 'Tercera ronda', 'Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'] as const;

type Mark = 'won' | 'lost' | 'next' | 'none';
const MARK_TEXT: Record<Mark, string> = { won: 'Superada', lost: 'Eliminado', next: 'En juego', none: '' };
const MARK_ICON: Record<Mark, string> = { won: '✓', lost: '✕', next: '●', none: '' };
const MARK_COLOR: Record<Mark, string> = { won: 'text-[#10B981]', lost: 'text-[#EF4444]', next: 'text-[#38BDF8]', none: 'text-[#A1A1AA]' };

function Ladder({ caption, rows }: { caption: string; rows: { label: string; week: string; prize: number; mark: Mark }[] }) {
  return (
    <table className="mt-2 w-full table-fixed text-sm tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col />
        <col className="w-12" />
        <col className="w-20" />
      </colgroup>
      <thead>
        <tr className="border-b border-[#2C2C2E] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
          <th scope="col" className="py-1 text-left font-semibold">
            Ronda
          </th>
          <th scope="col" className="py-1 text-right font-semibold">
            Sem.
          </th>
          <th scope="col" className="py-1 text-right font-semibold">
            Premio
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label} className={`border-b border-[#2C2C2E]/50 ${r.mark === 'next' ? 'bg-[#38BDF8]/10' : ''}`}>
            <th scope="row" className="h-8 text-left font-normal">
              <span className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className={`w-3 shrink-0 text-center text-xs ${MARK_COLOR[r.mark]}`}>
                  {MARK_ICON[r.mark]}
                </span>
                <span className="truncate">{r.label}</span>
                {r.mark !== 'none' && <span className="sr-only"> ({MARK_TEXT[r.mark]})</span>}
              </span>
            </th>
            <td className="text-right text-[#A1A1AA]">{r.week}</td>
            <td className="text-right">{fmtMoney(r.prize)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClubChip({ game, id }: { game: Game; id: string }) {
  const c = game.clubs[id];
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {c && (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={20} />
        </span>
      )}
      <span className="min-w-0 truncate">{clubLabel(c, id)}</span>
    </span>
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
  const rows = CUP_ROUNDS.map((label, i) => {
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
    <>
      <Card title="Copa Nacional" right={<Pill tone={status.tone}>{status.label}</Pill>}>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Ronda actual</div>
            <div className="truncate font-display text-lg font-bold leading-tight">{roundLabel}</div>
            {!cup.winner && <div className="text-[11px] tabular-nums text-[#A1A1AA]">semana {roundWeek}</div>}
          </div>
          <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{cup.winner ? 'Campeón' : 'Siguen en carrera'}</div>
            {cup.winner ? (
              <div className="text-sm font-semibold">
                <ClubChip game={game} id={cup.winner} />
              </div>
            ) : (
              <div className="font-display text-lg font-bold leading-tight tabular-nums">{cup.alive.length} clubes</div>
            )}
          </div>
        </div>
        {last.map((m, i) => {
          const v = userView(m, u.id);
          return (
            <div key={i} className="mt-2 flex min-h-[44px] items-center gap-2 rounded-lg bg-[#121212]/60 px-2">
              <div className="min-w-0 flex-1 text-sm">
                <ClubChip game={game} id={v.rival} />
                <div className="text-[11px] tabular-nums text-[#A1A1AA]">
                  Último cruce · {m.round} · {VENUE_LABEL[v.venue]}
                  {v.pens}
                </div>
              </div>
              <span className="shrink-0 font-display text-lg font-bold tabular-nums">
                {v.gf}–{v.ga}
              </span>
            </div>
          );
        })}
        <Ladder caption="Premios de la Copa Nacional por ronda ganada" rows={rows} />
        <p className="mt-1 text-[11px] text-[#A1A1AA]">Premio por ronda ganada. Rival por sorteo; empates por penales.</p>
      </Card>
    </>
  );
}

export function ContinentalCard({ game }: { game: Game }) {
  const u = userClub(game);
  const cc = game.continentalCup;
  const requirement = `Clasifican el Top ${CONTINENTAL.leagueSlots} de la ${TIERS[1].name} (N1) y el campeón de la Copa Nacional (si ya está en el Top ${CONTINENTAL.leagueSlots}, entra el ${CONTINENTAL.leagueSlots + 1}°).`;
  const entrant = cc ? cc.entrants.includes(u.id) : false;
  if (!cc || !entrant) {
    const pos = u.tier === 1 ? positionOf(game, u.id) : null;
    return (
      <>
        <Card title="Copa Continental" right={<Pill>No clasificado</Pill>}>
          <p className="text-sm text-[#F5F5F7]">{requirement}</p>
          <p className="mt-1 text-xs tabular-nums text-[#A1A1AA]">
            {pos !== null
              ? `Hoy tu club está ${pos}° en la ${TIERS[1].name}: ${pos <= CONTINENTAL.leagueSlots ? 'dentro' : 'fuera'} de la zona de clasificación para la próxima temporada.`
              : `Tu club juega en la ${TIERS[u.tier].name}: primero hay que llegar a la ${TIERS[1].name}, o ganar la Copa Nacional.`}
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
  const alive = cc.alive.includes(u.id);
  const nextWeek = CONTINENTAL.weeks[cc.round];
  return (
    <>
      <Card title={`Copa Continental · temporada ${cc.season}`} right={<Pill tone={cc.winner === u.id ? 'good' : alive ? 'info' : 'bad'}>{cc.winner === u.id ? '¡Campeones!' : alive ? 'En carrera' : 'Eliminado'}</Pill>}>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{alive ? 'Próxima ronda' : 'Llegó hasta'}</div>
            <div className="truncate font-display text-lg font-bold leading-tight">{alive ? (CONTINENTAL.rounds[cc.round] ?? reached) : reached}</div>
            {alive && nextWeek !== undefined && (
              <div className="text-[11px] tabular-nums text-[#A1A1AA]">
                semana {nextWeek}
                {cc.round === CONTINENTAL.rounds.length - 1 ? ' · neutral' : ''}
              </div>
            )}
          </div>
          <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{cc.winner ? 'Campeón' : 'Siguen en carrera'}</div>
            {cc.winner ? (
              <div className="text-sm font-semibold">
                <ClubChip game={game} id={cc.winner} />
              </div>
            ) : (
              <div className="font-display text-lg font-bold leading-tight tabular-nums">{cc.alive.length} de la liga</div>
            )}
          </div>
        </div>
        <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Tus cruces</div>
        {ties.length === 0 ? (
          <p className="py-1 text-xs text-[#A1A1AA]">Primer cruce en la semana {CONTINENTAL.weeks[0]}: el rival se genera al jugarse.</p>
        ) : (
          <ul className="divide-y divide-[#2C2C2E]/60">
            {ties.map((t, i) => (
              <li key={i} className="flex min-h-[36px] items-center gap-2 py-0.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{t.rival}</div>
                  <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                    {CONTINENTAL.rounds[i]} · OVR {t.rivalOvr.toFixed(1)} · {t.neutral ? 'Neutral' : t.home ? 'Local' : 'Visitante'}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-display text-lg font-bold leading-tight tabular-nums">
                    {t.gf}–{t.ga}
                  </div>
                  {t.pens && <div className="text-[11px] tabular-nums text-[#A1A1AA]">pen. {t.pens.for}–{t.pens.against}</div>}
                </div>
                <Pill tone={t.won ? 'good' : 'bad'}>{t.won ? 'Pasa' : 'Afuera'}</Pill>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-[11px] text-[#A1A1AA]">Cada partido resta físico en la fecha de liga de esa semana.</p>
      </Card>
      <div className="space-y-2">
        <PrizesJump game={game} />
        <EntrantsJump game={game} />
      </div>
    </>
  );
}

function PrizeLadder({ game }: { game: Game }) {
  const u = userClub(game);
  const cc = game.continentalCup;
  const entrant = cc?.entrants.includes(u.id) ?? false;
  const ties = cc ? cc.ties.filter((t) => t.clubId === u.id) : [];
  const alive = cc?.alive.includes(u.id) ?? false;
  const rows = [
    { label: 'Clasificación', week: '1', prize: CONTINENTAL.prizeEntry, mark: (entrant ? 'won' : 'none') as Mark },
    ...CONTINENTAL.rounds.map((r, i) => {
      const t = ties[i];
      const mark: Mark = !entrant ? 'none' : t ? (t.won ? 'won' : 'lost') : alive && cc?.round === i ? 'next' : 'none';
      return { label: i === CONTINENTAL.rounds.length - 1 ? 'Ganar la final' : `Ganar ${r.toLowerCase()}`, week: String(CONTINENTAL.weeks[i]), prize: CONTINENTAL.prizes[i] as number, mark };
    }),
  ];
  const champion = CONTINENTAL.prizeEntry + CONTINENTAL.prizes.reduce((s, x) => s + x, 0);
  return (
    <>
      <Ladder caption="Premios de la Copa Continental" rows={rows} />
      <div className="mt-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="text-[#A1A1AA]">Campeón (total)</span>
        <span className="font-semibold tabular-nums">{fmtMoney(champion)}</span>
      </div>
    </>
  );
}

/** Fila de salto a la escalera de premios de la Continental (subpantalla). */
function PrizesJump({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  const champion = CONTINENTAL.prizeEntry + CONTINENTAL.prizes.reduce((s, x) => s + x, 0);
  return (
    <>
      <JumpRow title="Premios por ronda" sub={`Clasificar ${fmtMoney(CONTINENTAL.prizeEntry)} · campeón ${fmtMoney(champion)} en total`} onClick={() => setOpen(true)} />
      {open && (
        <Screen title="Premios continentales" onBack={() => setOpen(false)} backLabel="Tabla">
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
      <JumpRow title="Clubes de la liga en la copa" sub="Ronda a la que llegó cada uno" count={cc.entrants.length} onClick={() => setOpen(true)} />
      {open && (
        <Screen title="Clubes en la Continental" onBack={() => setOpen(false)} backLabel="Tabla">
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
      <ul className="divide-y divide-[#2C2C2E]/60">
        {cc.entrants.map((id) => {
          const r = continentalReached(game, id);
          const alive = cc.alive.includes(id);
          return (
            <li key={id} className={`flex min-h-[40px] items-center gap-2 text-sm ${id === game.userId ? 'font-semibold' : ''}`}>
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
