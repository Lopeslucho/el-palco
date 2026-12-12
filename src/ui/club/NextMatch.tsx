import { useState } from 'react';
import { CALENDAR, CONTINENTAL, continentalRoundAt, standings, teamOvr, userClub, type Club, type Game, type Result } from '../../engine';
import { ClassicTag } from '../soulTags';
import { Crest } from '../Crest';
import { Card, Pill, useMatchSpeed, weekLabel, type MatchSpeed } from '../kit';
import { ResultDetail, ResultLine, lastUserResults } from './LastResult';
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

const FORM_STYLE: Record<Result, string> = {
  G: 'bg-[#10B981] text-[#121212]',
  E: 'bg-[#A1A1AA] text-[#121212]',
  P: 'bg-[#EF4444] text-[#F5F5F7]',
};

function FormDots({ form, label }: { form: readonly Result[]; label: string }) {
  const last = form.slice(-5);
  return (
    <div className="flex min-w-0 items-center gap-1" aria-label={`${label}: ${last.join(' ') || 'sin partidos'}`}>
      {last.length === 0 && <span className="text-[11px] text-[#A1A1AA]">sin partidos</span>}
      {last.map((r, i) => (
        <span key={i} className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${FORM_STYLE[r]}`}>
          {r}
        </span>
      ))}
    </div>
  );
}

function SpeedToggle() {
  const [speed, setSpeed] = useMatchSpeed();
  const opts: { id: MatchSpeed; label: string }[] = [
    { id: '3s', label: '3 s' },
    { id: 'instant', label: 'Instantáneo' },
  ];
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="text-xs text-[#A1A1AA]">Partido en vivo</span>
      <div role="group" aria-label="Velocidad del partido" className="grid grid-cols-2 rounded-lg border border-[#2C2C2E] bg-[#121212] p-0.5">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={speed === o.id}
            onClick={() => setSpeed(o.id)}
            className={`min-h-[44px] min-w-[56px] rounded-md px-3 text-xs font-semibold ${speed === o.id ? 'bg-[#38BDF8] text-[#121212]' : 'text-[#A1A1AA]'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Próximo partido: rival con escudo, condición, OVR estimados, forma reciente, velocidad del vivo y último resultado. */
export function NextMatch({ game }: { game: Game }) {
  const club = userClub(game);
  const fx = nextFixture(game);
  const results = lastUserResults(game);
  const [open, setOpen] = useState(false);
  const extras: string[] = [];
  const cupWeek = (CALENDAR.cupWeeks as readonly number[]).includes(game.week);
  if (cupWeek && !game.cup.winner && game.cup.alive.includes(game.userId)) extras.push('Copa Nacional (rival por sorteo)');
  const cr = continentalRoundAt(game.week);
  if (cr >= 0 && game.continentalCup?.alive.includes(game.userId)) extras.push(`Copa Continental · ${CONTINENTAL.rounds[cr]} (rival por sorteo)`);
  const when = fx ? (fx.weeksAway === 0 ? 'al continuar' : `en ${fx.weeksAway} semana${fx.weeksAway === 1 ? '' : 's'}`) : '';
  const mine = teamOvr(club);
  return (
    <Card title="Próximo partido" right={fx ? <Pill tone="info">{when}</Pill> : undefined}>
      {fx ? (
        <>
          <div className="mb-1 text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            {fx.label} · {fx.venue}
          </div>
          <div className="mb-1 empty:hidden">
            <ClassicTag game={game} rivalId={fx.rival.id} />
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <Crest crest={fx.rival.crest} size={48} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-xl font-bold leading-tight text-[#F5F5F7]">{fx.rival.name}</div>
              <FormDots form={fx.rival.form} label={`Forma de ${fx.rival.short}`} />
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
              <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">OVR {club.short}</div>
              <div className="font-display text-lg font-bold tabular-nums">{fmtDec(mine)}</div>
            </div>
            <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
              <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">OVR estimado {fx.rival.short}</div>
              <div className="font-display text-lg font-bold tabular-nums">{fmtDec(teamOvr(fx.rival))}</div>
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-[#A1A1AA]">{extras.length > 0 ? 'Esta semana no hay liga.' : `Sin partidos de liga por ahora (${weekLabel(game.week)}).`}</p>
      )}
      {extras.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {extras.map((e) => (
            <li key={e} className="text-xs text-[#38BDF8]">
              Esta semana también: {e}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
        <span className="text-xs text-[#A1A1AA]">Tu forma</span>
        <FormDots form={club.form} label={`Forma de ${club.short}`} />
      </div>
      <div className="mt-2 border-t border-[#2C2C2E] pt-2">
        <SpeedToggle />
      </div>
      {results.length > 0 && (
        <div className="mt-2 border-t border-[#2C2C2E] pt-2">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Último resultado{game.lastReport && game.lastReport.season !== game.season ? ' (temporada anterior)' : ''}
          </div>
          <div className="space-y-1.5">
            {results.map((r) => (
              <ResultLine key={r.key} r={r} />
            ))}
          </div>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="mt-1 flex min-h-[44px] w-full items-center justify-between rounded-lg text-xs font-semibold text-[#38BDF8]"
          >
            <span>{open ? 'Ocultar desglose' : 'Ver desglose (goles y 3 barras)'}</span>
            <span aria-hidden className={open ? 'rotate-180' : ''}>
              ▾
            </span>
          </button>
          {open && (
            <div className="space-y-3">
              {results.map((r) => (
                <div key={r.key} className="min-w-0">
                  {results.length > 1 && <div className="mb-1 text-[11px] uppercase tracking-wider text-[#A1A1AA]">{r.label}</div>}
                  <ResultDetail game={game} r={r} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
