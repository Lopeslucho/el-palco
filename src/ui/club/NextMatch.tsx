import { CALENDAR, CONTINENTAL, continentalRoundAt, standings, teamOvr, userClub, type Club, type Game } from '../../engine';
import { clubLabel } from '../clubLabel';
import { ClassicTag } from '../soulTags';
import { Crest } from '../Crest';
import { Pill, useMatchSpeed, weekLabel, type MatchSpeed } from '../kit';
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

function SpeedToggle() {
  const [speed, setSpeed] = useMatchSpeed();
  const opts: { id: MatchSpeed; label: string; aria: string }[] = [
    { id: '3s', label: '3s', aria: 'Partido en 3 segundos' },
    { id: 'instant', label: 'Inst.', aria: 'Partido instantáneo' },
  ];
  return (
    <div role="group" aria-label="Velocidad del partido" className="grid shrink-0 grid-cols-2 rounded-lg border border-[#2C2C2E] bg-[#121212] p-0.5">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-label={o.aria}
          aria-pressed={speed === o.id}
          onClick={() => setSpeed(o.id)}
          className={`min-h-[44px] min-w-[48px] rounded-md px-2 text-xs font-semibold ${speed === o.id ? 'bg-[#38BDF8] text-[#121212]' : 'text-[#A1A1AA]'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Próximo partido compacto: escudo, condición, OVR contra OVR, etiqueta de clásico y velocidad del vivo. */
export function NextMatch({ game }: { game: Game }) {
  const club = userClub(game);
  const fx = nextFixture(game);
  const extras: string[] = [];
  const cupWeek = (CALENDAR.cupWeeks as readonly number[]).includes(game.week);
  if (cupWeek && !game.cup.winner && game.cup.alive.includes(game.userId)) extras.push('Copa Nacional');
  const cr = continentalRoundAt(game.week);
  if (cr >= 0 && game.continentalCup?.alive.includes(game.userId)) extras.push(`Continental · ${CONTINENTAL.rounds[cr]}`);
  const when = fx ? (fx.weeksAway === 0 ? 'al continuar' : `en ${fx.weeksAway} sem.`) : '';
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2.5">
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
          {fx ? `${fx.label} · ${fx.venue}` : 'Próximo partido'}
        </h2>
        {fx && <Pill tone="info">{when}</Pill>}
      </div>
      {fx ? (
        <div className="flex min-w-0 items-center gap-2.5">
          <Crest crest={fx.rival.crest} size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-lg font-bold leading-tight text-[#F5F5F7]">{clubLabel(fx.rival)}</div>
            <div className="flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-[#A1A1AA]">
              <span className="shrink-0">
                OVR <span className="font-semibold text-[#F5F5F7]">{fmtDec(teamOvr(club))}</span> vs{' '}
                <span className="font-semibold text-[#F5F5F7]">{fmtDec(teamOvr(fx.rival))}</span>
              </span>
              <ClassicTag game={game} rivalId={fx.rival.id} />
            </div>
          </div>
          <SpeedToggle />
        </div>
      ) : (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm text-[#A1A1AA]">{extras.length > 0 ? 'Esta semana no hay liga.' : `Sin liga por ahora (${weekLabel(game.week)}).`}</p>
          <SpeedToggle />
        </div>
      )}
      {extras.length > 0 && <p className="mt-1 truncate text-xs text-[#38BDF8]">También esta semana: {extras.join(' · ')} (rival por sorteo)</p>}
    </section>
  );
}
