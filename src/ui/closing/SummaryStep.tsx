import { ACHIEVEMENTS, CALENDAR, PLAYERS, TIERS, advanceClosing, userClub, type ClosingState, type Game } from '../../engine';
import { useState } from 'react';
import { Card, Empty, JumpRow, Screen, Stat, type Act, type Say } from '../kit';
import { Banner, Footer, SquadCount, StepBody, fmtExact, signed } from './parts';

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

  const [open, setOpen] = useState(false);
  const nextLine = `Jugamos en la ${TIERS[u.tier].name}${mv?.promoted ? ' (ascendimos)' : mv?.relegated ? ' (descendimos)' : ''}.`;

  return (
    <>
      <StepBody>
        {rec ? (
          <Card title={`Temporada ${rec.season} (${rec.year}) · ${TIERS[rec.tier].code}`} className="mb-0!">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Puesto" value={`${rec.position}°`} sub={`${rec.points} pts · DG ${signed(rec.goalDiff)}`} />
              <Stat label="Resultado del año" value={fmtExact(rec.net)} tone={rec.net >= 0 ? 'good' : 'bad'} />
              <Stat label="Caja final" value={fmtExact(rec.finalBalance)} tone={rec.finalBalance < 0 ? 'bad' : undefined} />
              <Stat label="Copa Nacional" value={rec.cupRound} sub={rec.continentalRound === '—' ? undefined : `Continental: ${rec.continentalRound}`} />
            </div>
          </Card>
        ) : (
          <Card title="Temporada" className="mb-0!">
            <Empty>Sin historial de la temporada.</Empty>
          </Card>
        )}
        <JumpRow
          title="Trofeos y logros"
          sub={trophies.length + unlocked.length === 0 ? 'Sin títulos ni logros nuevos' : `${trophies.length} trofeo${trophies.length === 1 ? '' : 's'} · ${unlocked.length} logro${unlocked.length === 1 ? '' : 's'} nuevo${unlocked.length === 1 ? '' : 's'}`}
          onClick={() => setOpen(true)}
        />
        <Card title={`Temporada ${cl.season + 1}`} right={<SquadCount n={u.squad.length} />} className="mb-0!">
          <p className="text-sm">{nextLine}</p>
          {continental && <p className="text-sm text-[#10B981]">Clasificamos a la Copa Continental.</p>}
          {u.sponsor === null && <p className="text-xs text-[#A1A1AA]">Sin sponsor principal: lo elegís en la pretemporada.</p>}
        </Card>
        {(short || noKeeper) && (
          <Banner
            tone="warn"
            title="Plantel corto"
            body={`Hay ${u.squad.length} jugadores${noKeeper ? ' y ningún arquero' : ''}. Hay que llegar a ${PLAYERS.minSquad} con arquero antes del cierre de la semana ${CALENDAR.preseason[1]}.`}
          />
        )}
        {u.adminWeeksLeft !== null && <Banner tone="bad" title="Alerta de administración" body={`Caja bajo el tope de deuda: ${u.adminWeeksLeft} semanas para recuperarse desde el arranque.`} />}
      </StepBody>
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
      {open && (
        <Screen title="Trofeos y logros" onBack={() => setOpen(false)} backLabel="Resumen" scroll>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Trofeos</h3>
          {trophies.length === 0 ? (
            <Empty>Esta temporada no hubo títulos.</Empty>
          ) : (
            <ul className="mb-3 space-y-1.5">
              {trophies.map((t) => (
                <li key={`${t.kind}-${t.name}`} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#F59E0B]">
                  <span aria-hidden="true">🏆</span>
                  <span className="truncate">{t.name}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mb-1 mt-2 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Logros desbloqueados</h3>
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
        </Screen>
      )}
    </>
  );
}
