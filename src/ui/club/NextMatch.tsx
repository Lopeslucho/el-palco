import { CALENDAR, CONTINENTAL, continentalRoundAt, standings, teamOvr, userClub, type Club, type Game } from '../../engine';
import { clubLabel } from '../clubLabel';
import { ClassicTag } from '../soulTags';
import { Crest } from '../Crest';
import { Pill, tint, weekLabel } from '../kit';
import { fmtDec } from './parts';

interface Fixture {
  label: string;
  rival: Club;
  venue: 'Local' | 'Visitante' | 'Neutral';
  /** Semanas hasta el partido (0 = se juega al continuar). */
  weeksAway: number;
}

/** Próximo partido de liga o play-off del usuario, leído del fixture y la tabla (sin tocar el Game). */
function nextFixture(game: Game): Fixture | null {
  const club = userClub(game);
  const me = game.userId;
  const w = game.week;
  if (w <= CALENDAR.leagueEnd) {
    const md = Math.max(0, w - CALENDAR.leagueStart);
    const pair = (game.fixtures[club.tier][md] ?? []).find(([h, a]) => h === me || a === me);
    const rival = pair ? game.clubs[pair[0] === me ? pair[1] : pair[0]] : undefined;
    if (!pair || !rival) return null;
    return { label: `Liga · Fecha ${md + 1}`, rival, venue: pair[0] === me ? 'Local' : 'Visitante', weeksAway: Math.max(0, CALENDAR.leagueStart - w) };
  }
  if (club.tier === 1) return null;
  if (w === CALENDAR.playoffSemis) {
    // Semis del 3° al 6°: 3° vs 6° y 4° vs 5°, en casa del mejor ubicado.
    const seeds = standings(game, club.tier)
      .slice(2, 6)
      .map((r) => r.id);
    const i = seeds.indexOf(me);
    const rival = i >= 0 ? game.clubs[seeds[seeds.length - 1 - i] as string] : undefined;
    if (!rival) return null;
    return { label: 'Play-off · Semifinal', rival, venue: i < 2 ? 'Local' : 'Visitante', weeksAway: 0 };
  }
  if (w === CALENDAR.playoffFinal) {
    const po = game.playoffs[club.tier];
    if (!po || !po.finalists.includes(me)) return null;
    const rival = game.clubs[po.finalists.find((id) => id !== me) as string];
    return rival ? { label: 'Play-off · Final', rival, venue: 'Neutral', weeksAway: 0 } : null;
  }
  return null;
}

/** Un lado del cartel: escudo, nombre corto y OVR (el más alto de los dos resalta). */
function Side({ club, ovr, ahead, mine }: { club: Club; ovr: number; ahead: boolean; mine: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
      <span className="drop-shadow-md">
        <Crest crest={club.crest} size={38} />
      </span>
      <span className={`line-clamp-2 max-w-full font-display text-[16px] font-bold uppercase leading-[0.95] tracking-wide [overflow-wrap:anywhere] ${mine ? 'text-ink' : 'text-ink/90'}`}>
        {clubLabel(club)}
      </span>
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute tabular-nums">
        OVR <span className={ahead ? 'text-ink' : 'text-mute'}>{fmtDec(ovr)}</span>
      </span>
    </div>
  );
}

/** Próximo partido como cartel de transmisión: local a la izquierda, OVR contra OVR, CLÁSICO y cuándo se juega. */
export function NextMatch({ game }: { game: Game }) {
  const club = userClub(game);
  const fx = nextFixture(game);
  const extras: string[] = [];
  const cupWeek = (CALENDAR.cupWeeks as readonly number[]).includes(game.week);
  if (cupWeek && !game.cup.winner && game.cup.alive.includes(game.userId)) extras.push('Copa Nacional');
  const cr = continentalRoundAt(game.week);
  if (cr >= 0 && game.continentalCup?.alive.includes(game.userId)) extras.push(`Continental · ${CONTINENTAL.rounds[cr]}`);
  const when = fx ? (fx.weeksAway === 0 ? 'al continuar' : `en ${fx.weeksAway} sem.`) : '';
  const home = fx ? (fx.venue === 'Visitante' ? fx.rival : club) : null;
  const away = fx ? (fx.venue === 'Visitante' ? club : fx.rival) : null;
  const ovrMe = teamOvr(club);
  const ovrRival = fx ? teamOvr(fx.rival) : 0;
  const ovrOf = (c: Club) => (c.id === club.id ? ovrMe : ovrRival);
  return (
    <section
      aria-label="Próximo partido"
      className="surface min-w-0 shrink-0 animate-enter-up rounded-2xl px-3 pb-2.5 pt-2.5"
      style={
        home && away
          ? { backgroundImage: `linear-gradient(90deg, ${tint(home.primary, 0.16)}, transparent 38%, transparent 62%, ${tint(away.primary, 0.16)})` }
          : undefined
      }
    >
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-2">
        <h2 className="label min-w-0 truncate">{fx ? `${fx.label} · ${fx.venue}` : 'Próximo partido'}</h2>
        {fx && <Pill tone={fx.weeksAway === 0 ? 'info' : 'neutral'}>{when}</Pill>}
      </div>
      {fx && home && away ? (
        <div className="flex min-w-0 items-center gap-1">
          <Side club={home} ovr={ovrOf(home)} ahead={ovrOf(home) >= ovrOf(away)} mine={home.id === club.id} />
          <div className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
            <span className="font-display text-[22px] font-extrabold italic leading-none tracking-wider text-dim">VS</span>
            {/* CLÁSICO HISTÓRICO entra en dos renglones bajo el VS. */}
            <div className="max-w-full text-center empty:hidden [&>span]:py-1 [&>span]:leading-tight">
              <ClassicTag game={game} rivalId={fx.rival.id} />
            </div>
          </div>
          <Side club={away} ovr={ovrOf(away)} ahead={ovrOf(away) >= ovrOf(home)} mine={away.id === club.id} />
        </div>
      ) : (
        <p className="min-w-0 truncate text-sm text-mute">{extras.length > 0 ? 'Esta semana no hay liga.' : `Sin liga por ahora (${weekLabel(game.week)}).`}</p>
      )}
      {extras.length > 0 && <p className="mt-1.5 line-clamp-2 text-center text-xs font-semibold leading-snug text-info">Además: {extras.join(' · ')} · rival por sorteo</p>}
    </section>
  );
}
