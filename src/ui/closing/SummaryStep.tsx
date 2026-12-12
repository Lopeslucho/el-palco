import { ACHIEVEMENTS, CALENDAR, PLAYERS, TIERS, advanceClosing, userClub, type ClosingState, type Game } from '../../engine';
import { Card, Empty, Stat, type Act, type Say } from '../kit';
import { Banner, Footer, SquadCount, fmtExact, signed } from './parts';

/** Paso 4: historial de la temporada, trofeos, logros y lo que viene. */
export function SummaryStep({ game, cl, act, say }: { game: Game; cl: ClosingState; act: Act; say: Say }) {
  const u = userClub(game);
  const rec = game.seasonHistory.find((r) => r.season === cl.season) ?? game.seasonHistory[game.seasonHistory.length - 1];
  const trophies = game.trophies.filter((t) => t.season === cl.season);
  const unlocked = Object.entries(game.achievements)
    .filter(([, a]) => a.season === cl.season)
    .map(([id]) => ACHIEVEMENTS.find((d) => d.id === id))
    .filter((d) => d !== undefined);
  const mv = cl.movements[game.userId];
  const short = u.squad.length < PLAYERS.minSquad;
  const noKeeper = !u.squad.some((p) => p.pos === 'POR' && !p.loanFrom);
  const continental = game.continental.includes(u.id);

  return (
    <>
      {rec ? (
        <Card title={`Temporada ${rec.season} (${rec.year}) · ${TIERS[rec.tier].name}`}>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Puesto" value={`${rec.position}°`} sub={`${rec.points} puntos`} />
            <Stat label="Diferencia de gol" value={signed(rec.goalDiff)} tone={rec.goalDiff > 0 ? 'good' : rec.goalDiff < 0 ? 'bad' : undefined} />
            <Stat label="Resultado del año" value={fmtExact(rec.net)} tone={rec.net >= 0 ? 'good' : 'bad'} />
            <Stat label="Caja final" value={fmtExact(rec.finalBalance)} tone={rec.finalBalance < 0 ? 'bad' : undefined} />
            <Stat label="Aprobación" value={String(Math.round(rec.approval))} />
            <Stat label="DT" value={rec.manager} />
            <Stat label="Copa Nacional" value={rec.cupRound} />
            <Stat label="Copa Continental" value={rec.continentalRound === '—' ? 'No jugamos' : rec.continentalRound} />
          </div>
        </Card>
      ) : (
        <Card title="Temporada">
          <Empty>Sin historial de la temporada.</Empty>
        </Card>
      )}

      <Card title="Trofeos">
        {trophies.length === 0 ? (
          <Empty>Esta temporada no hubo títulos.</Empty>
        ) : (
          <ul className="space-y-1.5">
            {trophies.map((t) => (
              <li key={`${t.kind}-${t.name}`} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F59E0B]">
                <span aria-hidden="true">🏆</span>
                <span className="truncate">{t.name}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Logros desbloqueados">
        {unlocked.length === 0 ? (
          <Empty>Ninguno nuevo esta temporada.</Empty>
        ) : (
          <ul className="space-y-2">
            {unlocked.map((a) => (
              <li key={a.id} className="min-w-0">
                <div className="text-sm font-semibold">🎖 {a.name}</div>
                <div className="text-xs text-[#A1A1AA]">{a.description}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`Temporada ${cl.season + 1}`} right={<SquadCount n={u.squad.length} />}>
        <p className="text-sm">
          Jugamos en la <span className="font-semibold">{TIERS[u.tier].name}</span>
          {mv?.promoted ? ' (ascendimos).' : mv?.relegated ? ' (descendimos).' : '.'}
        </p>
        {continental && <p className="mt-1 text-sm text-[#10B981]">Clasificamos a la Copa Continental.</p>}
        {u.sponsor === null && <p className="mt-1 text-xs text-[#A1A1AA]">Sin sponsor principal: vas a elegir uno en la pretemporada.</p>}
      </Card>

      {(short || noKeeper) && (
        <Banner
          tone="warn"
          title="Plantel corto"
          body={`Hay ${u.squad.length} jugadores${noKeeper ? ' y ningún arquero' : ''}. Hay que llegar a ${PLAYERS.minSquad} con arquero antes del cierre de la semana ${CALENDAR.preseason[1]}; si no, se completa de emergencia con jugadores libres.`}
        />
      )}
      {u.adminWeeksLeft !== null && (
        <Banner tone="bad" title="Alerta de administración" body={`La caja quedó bajo el tope de deuda: hay ${u.adminWeeksLeft} semanas para recuperarse desde el arranque de la temporada.`} />
      )}
      <Footer
        label={`Empezar la temporada ${cl.season + 1}`}
        sub={`${TIERS[u.tier].name} · pretemporada de ${CALENDAR.preseason[1]} semanas`}
        say={say}
        onClick={() => {
          const r = act((g) => advanceClosing(g));
          if (r?.ok) say(r.message);
          return r;
        }}
      />
    </>
  );
}
