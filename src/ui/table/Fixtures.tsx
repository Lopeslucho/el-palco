/**
 * Partidos del usuario: próximos (liga, copa, continental, play-off) como agenda por semana, con el primero
 * destacado, y últimos resultados con su sello de resultado (G/E/P) y el marcador cuando el informe lo tiene.
 */
import type { ReactNode } from 'react';
import { clubLabel } from '../clubLabel';
import { CALENDAR, CONTINENTAL, fmtDecimal, positionOf, userClub, type Comp, type Game, type Result } from '../../engine';
import { Crest } from '../Crest';
import { ClassicTag } from '../soulTags';
import { Card, Empty, Pill } from '../kit';
import { CUP_ROUNDS } from './Cups';
import { PLAYOFF_LAST, VENUE_LABEL, matchdaysPlayed, userView } from './zones';

type Venue = 'L' | 'V' | 'N';

interface Upcoming {
  week: number;
  comp: string;
  round: string;
  rival: string | null;
  venue: Venue | null;
}

interface Played {
  key: string;
  /** Rótulo de la columna izquierda (F25, Sem 34). */
  when: string;
  rival: string | null;
  /** Nombre a mostrar si el rival no es un club de la pirámide (Continental). */
  rivalText?: string;
  detail: string;
  score: string | null;
  res: Result;
}

const RES_WORD: Record<Result, string> = { G: 'Ganado', E: 'Empate', P: 'Perdido' };
const RES_STYLE: Record<Result, string> = { G: 'bg-ok/15 text-ok ring-ok/30', E: 'bg-raised text-mute ring-line', P: 'bg-bad/15 text-bad ring-bad/30' };
const COMP_NAME: Record<Comp, string> = { Liga: 'Liga', Copa: 'Copa Nacional', Playoff: 'Play-off', Continental: 'Copa Continental' };
const COMP_SHORT: Record<string, string> = { 'Copa Nacional': 'Copa', 'Copa Continental': 'Continental', 'Play-off': 'Play-off' };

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
  if (cc && !cc.winner && cc.alive.includes(u.id) && ccWeek !== undefined && ccWeek >= g.week)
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

/** Últimos partidos: los de copa, continental o play-off del último informe y las últimas 5 fechas de liga. */
function played(g: Game): Played[] {
  const u = userClub(g);
  const done = matchdaysPlayed(g);
  const fx = g.fixtures[u.tier] ?? [];
  const report = g.lastReport && g.lastReport.season === g.season ? g.lastReport : null;
  const out: Played[] = [];
  const t = report?.continental;
  if (report && t) {
    out.push({
      key: 'cont',
      when: `Sem ${report.week}`,
      rival: null,
      rivalText: t.rival,
      detail: `Continental · OVR ${fmtDecimal(t.rivalOvr)}${t.pens ? ` · pen. ${t.pens.for}–${t.pens.against}` : ''}`,
      score: `${t.gf}–${t.ga}`,
      res: t.won ? 'G' : 'P',
    });
  }
  (report?.matches ?? [])
    .filter((m) => m.comp !== 'Liga')
    .forEach((m, i) => {
      const v = userView(m, u.id);
      out.push({ key: `o${i}`, when: `Sem ${report?.week ?? ''}`, rival: v.rival, detail: `${COMP_SHORT[COMP_NAME[m.comp]] ?? m.comp} · ${m.round}${v.pens}`, score: `${v.gf}–${v.ga}`, res: v.res });
    });
  const form = u.form.slice(-5);
  form
    .map((res, k) => {
      const md = done - form.length + k;
      const pair = fx[md]?.find(([h, a]) => h === u.id || a === u.id);
      const m = report?.matches.find((x) => x.comp === 'Liga' && x.round === `Fecha ${md + 1}`);
      const v = m ? userView(m, u.id) : null;
      const venue: Venue | null = pair ? (pair[0] === u.id ? 'L' : 'V') : null;
      return {
        key: `f${md}`,
        when: `F${md + 1}`,
        rival: pair ? (pair[0] === u.id ? pair[1] : pair[0]) : null,
        detail: `Liga${venue ? ` · ${VENUE_LABEL[venue]}` : ''}`,
        score: v ? `${v.gf}–${v.ga}` : null,
        res,
      };
    })
    .reverse()
    .forEach((p) => out.push(p));
  return out;
}

function RivalName({ game, id, fallback, size = 20, strong }: { game: Game; id: string | null; fallback: string; size?: number; strong?: boolean }) {
  const c = id ? game.clubs[id] : undefined;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {c ? (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={size} />
        </span>
      ) : (
        <span aria-hidden="true" className="shrink-0 rounded-full border border-dashed border-line" style={{ width: size, height: size }} />
      )}
      <span className={`min-w-0 truncate ${strong ? 'text-base font-bold' : 'text-sm font-semibold'} ${c ? 'text-ink' : 'text-mute'}`}>{clubLabel(c, fallback)}</span>
    </span>
  );
}

/** Columna izquierda de la agenda: rótulo chico y número grande (semana o fecha). */
function WhenCol({ top, main, accent }: { top: string; main: ReactNode; accent?: boolean }) {
  return (
    <div className="w-10 shrink-0 text-center">
      <div className={`text-[9px] font-semibold uppercase tracking-[0.1em] ${accent ? 'text-accent' : 'text-dim'}`}>{top}</div>
      <div className="font-display text-lg font-bold leading-none tabular-nums text-ink">{main}</div>
    </div>
  );
}

export function UserFixtures({ game }: { game: Game }) {
  const next = upcoming(game);
  const last = played(game);
  return (
    <>
      <Card title="Próximos partidos">
        {next.length === 0 ? (
          <Empty>No quedan partidos programados esta temporada.</Empty>
        ) : (
          <ol className="stagger -mx-1 space-y-1">
            {next.map((n, i) => {
              const first = i === 0;
              const pill = COMP_SHORT[n.comp];
              return (
                <li
                  key={`${n.week}-${n.comp}`}
                  aria-current={first ? 'true' : undefined}
                  className={`flex min-h-[48px] items-center gap-2.5 rounded-xl px-1.5 py-1.5 ${first ? 'bg-raised/70 ring-1 ring-inset ring-line' : ''}`}
                >
                  <WhenCol top={first ? 'Próx.' : 'Sem'} main={n.week} accent={first} />
                  <div className="min-w-0 flex-1">
                    <RivalName game={game} id={n.rival} fallback={n.comp === 'Liga' ? '—' : 'Rival por sortear'} size={first ? 24 : 20} strong={first} />
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="max-w-full shrink-0 truncate text-[11px] text-mute">
                        {n.round}
                        {n.venue ? ` · ${VENUE_LABEL[n.venue]}` : ''}
                      </span>
                      <ClassicTag game={game} rivalId={n.rival} />
                    </div>
                  </div>
                  {pill && <Pill tone="info">{pill}</Pill>}
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      <Card title="Últimos resultados">
        {last.length === 0 ? (
          <Empty>Todavía no se jugó ningún partido oficial.</Empty>
        ) : (
          <ol className="stagger divide-y divide-line/50">
            {last.map((r) => (
              <li key={r.key} className="flex min-h-[48px] items-center gap-2.5 py-1">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-base font-bold ring-1 ring-inset ${RES_STYLE[r.res]}`}
                  title={RES_WORD[r.res]}
                >
                  <span aria-hidden="true">{r.res}</span>
                  <span className="sr-only">{RES_WORD[r.res]}</span>
                </span>
                <div className="min-w-0 flex-1">
                  {r.rivalText ? (
                    <span className="block truncate text-sm font-semibold text-ink">{r.rivalText}</span>
                  ) : (
                    <RivalName game={game} id={r.rival} fallback="—" size={18} />
                  )}
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="max-w-full shrink-0 truncate text-[11px] tabular-nums text-mute">
                      {r.when} · {r.detail}
                    </span>
                    <ClassicTag game={game} rivalId={r.rival} />
                  </div>
                </div>
                {r.score && <span className="shrink-0 font-display text-xl font-bold tabular-nums text-ink">{r.score}</span>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
