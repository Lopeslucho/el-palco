/**
 * Partidos del usuario: próximos (liga, copa, continental, play-off) y últimos resultados de liga con su racha.
 */
import { clubLabel } from '../clubLabel';
import { CALENDAR, CONTINENTAL, positionOf, userClub, type Game, type Result } from '../../engine';
import { Crest } from '../Crest';
import { ClassicTag } from '../soulTags';
import { Card, Empty, Pill } from '../kit';
import { CUP_ROUNDS } from './Cups';
import { PLAYOFF_LAST, VENUE_LABEL, matchdaysPlayed, userView } from './zones';

interface Upcoming {
  week: number;
  comp: string;
  round: string;
  rival: string | null;
  venue: 'L' | 'V' | 'N' | null;
}

const RES_TONE: Record<Result, 'good' | 'neutral' | 'bad'> = { G: 'good', E: 'neutral', P: 'bad' };
const RES_WORD: Record<Result, string> = { G: 'Ganado', E: 'Empate', P: 'Perdido' };

function upcoming(g: Game): Upcoming[] {
  const u = userClub(g);
  const fx = g.fixtures[u.tier] ?? [];
  const out: Upcoming[] = [];
  const played = matchdaysPlayed(g);
  for (let md = played; md < Math.min(fx.length, played + 5); md++) {
    const pair = fx[md]?.find(([h, a]) => h === u.id || a === u.id);
    if (pair) out.push({ week: CALENDAR.leagueStart + md, comp: 'Liga', round: `Fecha ${md + 1}`, rival: pair[0] === u.id ? pair[1] : pair[0], venue: pair[0] === u.id ? 'L' : 'V' });
  }
  const cup = g.cup;
  const cupWeek = CALENDAR.cupWeeks[cup.round];
  if (g.options.userInCup && !cup.winner && cup.alive.includes(u.id) && cupWeek !== undefined && cupWeek >= g.week)
    out.push({ week: cupWeek, comp: 'Copa Nacional', round: CUP_ROUNDS[cup.round] ?? '', rival: null, venue: null });
  const cc = g.continentalCup;
  const ccWeek = cc ? CONTINENTAL.weeks[cc.round] : undefined;
  if (cc && cc.alive.includes(u.id) && ccWeek !== undefined && ccWeek >= g.week)
    out.push({ week: ccWeek, comp: 'Copa Continental', round: CONTINENTAL.rounds[cc.round] ?? '', rival: null, venue: cc.round === CONTINENTAL.rounds.length - 1 ? 'N' : null });
  if (u.tier > 1) {
    const po = g.playoffs[u.tier];
    const pos = positionOf(g, u.id);
    if (g.week === CALENDAR.playoffSemis && !po && pos >= 3 && pos <= PLAYOFF_LAST) {
      const rivalPos = 3 + PLAYOFF_LAST - pos;
      out.push({ week: CALENDAR.playoffSemis, comp: 'Play-off', round: `Semifinal vs. ${rivalPos}°`, rival: null, venue: pos < rivalPos ? 'L' : 'V' });
    }
    if (po && !po.winner && po.finalists.includes(u.id) && g.week <= CALENDAR.playoffFinal)
      out.push({ week: CALENDAR.playoffFinal, comp: 'Play-off', round: 'Final', rival: po.finalists.find((x) => x !== u.id) ?? null, venue: 'N' });
  }
  return out.sort((a, b) => a.week - b.week).slice(0, 6);
}

function RivalName({ game, id, fallback }: { game: Game; id: string | null; fallback: string }) {
  const c = id ? game.clubs[id] : undefined;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {c && (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={18} />
        </span>
      )}
      <span className="min-w-0 truncate text-sm">{clubLabel(c, fallback)}</span>
    </span>
  );
}

export function UserFixtures({ game }: { game: Game }) {
  const u = userClub(game);
  const next = upcoming(game);
  const played = matchdaysPlayed(game);
  const fx = game.fixtures[u.tier] ?? [];
  const report = game.lastReport && game.lastReport.season === game.season ? game.lastReport : null;
  const form = u.form.slice(-5);
  const recent = form
    .map((res, k) => {
      const md = played - form.length + k;
      const pair = fx[md]?.find(([h, a]) => h === u.id || a === u.id);
      const m = report?.matches.find((x) => x.comp === 'Liga' && x.round === `Fecha ${md + 1}`);
      const v = m ? userView(m, u.id) : null;
      return { md, res, rival: pair ? (pair[0] === u.id ? pair[1] : pair[0]) : null, venue: pair ? (pair[0] === u.id ? 'L' : 'V') : null, score: v ? `${v.gf}–${v.ga}` : null };
    })
    .reverse();
  const others = (report?.matches ?? []).filter((m) => m.comp !== 'Liga');
  return (
    <>
      <Card title="Próximos partidos">
        {next.length === 0 ? (
          <Empty>No quedan partidos programados esta temporada.</Empty>
        ) : (
          <ul className="divide-y divide-[#2C2C2E]/60">
            {next.map((n, i) => (
              <li key={i} className="flex min-h-[44px] items-center gap-2 py-1">
                <div className="w-12 shrink-0 text-[11px] leading-tight tabular-nums text-[#A1A1AA]">
                  Sem {n.week}
                  {n.venue && <div className="font-semibold text-[#F5F5F7]">{VENUE_LABEL[n.venue]}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <RivalName game={game} id={n.rival} fallback="Rival por sortear" />
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[11px] text-[#A1A1AA]">
                      {n.comp} · {n.round}
                    </span>
                    <ClassicTag game={game} rivalId={n.rival} />
                  </div>
                </div>
                {n.comp !== 'Liga' && <Pill tone="info">{n.comp === 'Copa Continental' ? 'Continental' : n.comp === 'Copa Nacional' ? 'Copa' : 'Play-off'}</Pill>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Últimos resultados">
        {recent.length === 0 && others.length === 0 && !report?.continental ? (
          <Empty>Todavía no se jugó ningún partido oficial.</Empty>
        ) : (
          <ul className="divide-y divide-[#2C2C2E]/60">
            {report?.continental && (
              <li className="flex min-h-[44px] items-center gap-2 py-1">
                <div className="w-12 shrink-0 text-[11px] tabular-nums text-[#A1A1AA]">Sem {report.week}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{report.continental.rival}</div>
                  <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">Copa Continental · OVR {report.continental.rivalOvr.toFixed(1)}</div>
                </div>
                <span className="shrink-0 font-display text-lg font-bold tabular-nums">
                  {report.continental.gf}–{report.continental.ga}
                </span>
                <Pill tone={report.continental.won ? 'good' : 'bad'}>{report.continental.won ? 'G' : 'P'}</Pill>
              </li>
            )}
            {others.map((m, i) => {
              const v = userView(m, u.id);
              return (
                <li key={`o${i}`} className="flex min-h-[44px] items-center gap-2 py-1">
                  <div className="w-12 shrink-0 text-[11px] tabular-nums text-[#A1A1AA]">Sem {report?.week}</div>
                  <div className="min-w-0 flex-1">
                    <RivalName game={game} id={v.rival} fallback={v.rival} />
                    <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                      {m.comp === 'Copa' ? 'Copa Nacional' : m.comp} · {m.round}
                      {v.pens}
                    </div>
                  </div>
                  <span className="shrink-0 font-display text-lg font-bold tabular-nums">
                    {v.gf}–{v.ga}
                  </span>
                  <Pill tone={RES_TONE[v.res]}>{v.res}</Pill>
                </li>
              );
            })}
            {recent.map((r) => (
              <li key={r.md} className="flex min-h-[44px] items-center gap-2 py-1">
                <div className="w-12 shrink-0 text-[11px] leading-tight tabular-nums text-[#A1A1AA]">
                  F{r.md + 1}
                  {r.venue && <div className="font-semibold text-[#F5F5F7]">{r.venue === 'L' ? 'Local' : 'Visit.'}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <RivalName game={game} id={r.rival} fallback="—" />
                  <ClassicTag game={game} rivalId={r.rival} />
                </div>
                {r.score && <span className="shrink-0 font-display text-lg font-bold tabular-nums">{r.score}</span>}
                <Pill tone={RES_TONE[r.res]}>
                  <span aria-hidden="true">{r.res}</span>
                  <span className="sr-only">{RES_WORD[r.res]}</span>
                </Pill>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
