import { ACHIEVEMENTS, CALENDAR, PLAYERS, TIERS, advanceClosing, userClub, type ClosingState, type Game } from '../../engine';
import { useState } from 'react';
import { Card, COLORS, Empty, JumpRow, Pill, Screen, Stat, tint, type Act, type Say } from '../kit';
import { fmtSigned } from '../match/money';
import { Crest } from '../Crest';
import { seasonYears } from '../shell/format';
import { ChronicleScreen } from './Chronicle';
import { Footer, SquadCount, StepBody, delay, fmtExact, signed } from './parts';

function TrophyIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M17 6h3v1a4 4 0 0 1-4 4M7 6H4v1a4 4 0 0 0 4 4" />
    </svg>
  );
}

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
  const [chron, setChron] = useState(false);
  const chronicle = game.history.find((h) => h.season === cl.season)?.chronicle;
  const move = mv?.promoted ? { text: '▲ Ascendimos', tone: 'good' as const } : mv?.relegated ? { text: '▼ Descendimos', tone: 'bad' as const } : null;
  const glow = rec ? (rec.net >= 0 ? COLORS.green : COLORS.red) : u.primary;

  return (
    <>
      <StepBody>
        {rec ? (
          <section
            className="surface relative flex flex-[1_0_auto] flex-col overflow-hidden rounded-2xl px-4 pb-2.5 pt-3"
            style={{
              backgroundImage: `radial-gradient(120% 90% at 0% 0%, ${tint(glow, 0.2)}, transparent 60%), linear-gradient(160deg, ${tint(u.primary, 0.16)}, transparent 70%)`,
            }}
          >
            <span aria-hidden className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 opacity-[0.08]">
              <Crest crest={u.crest} size={180} />
            </span>
            <p className="label relative truncate">
              Temporada {rec.season} ({seasonYears(rec.year)}) · {TIERS[rec.tier].code} · cerrada
            </p>
            {/* Con alto de sobra, la cifra del año se separa del renglón deportivo (dos márgenes automáticos). */}
            <div className="relative mt-auto pt-1">
              <div className="label animate-enter text-ink/80" style={delay(120)}>
                Resultado del año
              </div>
              <div
                className={`animate-pop font-display text-5xl font-extrabold leading-none tabular-nums ${rec.net >= 0 ? 'text-ok' : 'text-bad'}`}
                style={delay(160)}
              >
                {fmtSigned(rec.net)}
              </div>
            </div>
            <dl className="relative mt-auto grid grid-cols-3 gap-2 border-t border-line/70 pt-2">
              {[
                { k: 'Puesto', v: `${rec.position}°` },
                { k: 'Puntos', v: String(rec.points) },
                { k: 'Dif. de gol', v: signed(rec.goalDiff) },
              ].map((x, i) => (
                <div key={x.k} className="min-w-0 animate-enter-up" style={delay(300 + i * 60)}>
                  <dt className="label truncate">{x.k}</dt>
                  <dd className="mt-0.5 font-display text-2xl font-bold leading-none tabular-nums text-ink">{x.v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : (
          <Card title="Temporada" className="mb-0!">
            <Empty>Sin historial de la temporada.</Empty>
          </Card>
        )}
        {rec && (
          <div className="stagger grid shrink-0 grid-cols-2 gap-2">
            <Stat label="Caja final" value={fmtExact(rec.finalBalance)} tone={rec.finalBalance < 0 ? 'bad' : undefined} />
            <Stat label="Copa Nacional" value={rec.cupRound} sub={rec.continentalRound === '—' ? undefined : `Continental: ${rec.continentalRound}`} />
          </div>
        )}
        {/* Con crónica, las dos filas de salto comparten renglón (a 320×700 no entraría otra fila entera). */}
        <div className={`shrink-0 animate-enter-up ${chronicle ? 'grid grid-cols-2 gap-2' : ''}`} style={delay(200)}>
          <JumpRow
            compact={Boolean(chronicle)}
            title="Trofeos y logros"
            sub={
              trophies.length + unlocked.length === 0
                ? chronicle
                  ? 'Sin novedades'
                  : 'Sin títulos ni logros nuevos'
                : `${trophies.length} trofeo${trophies.length === 1 ? '' : 's'} · ${unlocked.length} logro${unlocked.length === 1 ? '' : 's'}${chronicle ? '' : ` nuevo${unlocked.length === 1 ? '' : 's'}`}`
            }
            onClick={() => setOpen(true)}
          />
          {chronicle && <JumpRow compact title="Crónica" sub="Cómo fue el año" onClick={() => setChron(true)} />}
        </div>
        <section className="surface shrink-0 animate-enter-up rounded-2xl px-3.5 py-2.5" style={delay(260)}>
          <div className="flex min-w-0 items-center justify-between gap-2">
            <h2 className="label min-w-0 truncate">Temporada {cl.season + 1} · lo que viene</h2>
            <SquadCount n={u.squad.length} />
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-display text-3xl font-extrabold leading-none text-ink">{TIERS[u.tier].code}</span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-tight text-ink">{TIERS[u.tier].name}</span>
            {move && <Pill tone={move.tone}>{move.text}</Pill>}
          </div>
          {continental && <p className="mt-1 text-sm font-semibold text-ok">Clasificamos a la Copa Continental.</p>}
          {u.sponsor === null && <p className="mt-1 text-xs text-mute">Sin sponsor principal: lo elegís en la pretemporada.</p>}
          {/* Avisos dentro de "lo que viene" (no en franjas aparte): así entran todos sin scroll a 320×700. */}
          {(short || noKeeper) && (
            <p role="alert" className="mt-1.5 text-xs leading-snug tabular-nums text-ink">
              <span className="font-bold text-warn">Plantel corto:</span> {u.squad.length} jugadores{noKeeper ? ' y sin arquero' : ''}. Hay que llegar a{' '}
              {PLAYERS.minSquad} con arquero antes del cierre de la semana {CALENDAR.preseason[1]}.
            </p>
          )}
          {u.adminWeeksLeft !== null && (
            <p role="alert" className="mt-1.5 text-xs leading-snug tabular-nums text-ink">
              <span className="font-bold text-bad">Alerta de administración:</span> caja bajo el tope de deuda; {u.adminWeeksLeft}{' '}
              {u.adminWeeksLeft === 1 ? 'semana' : 'semanas'} para recuperarse desde el arranque.
            </p>
          )}
        </section>
      </StepBody>
      <Footer
        label={`Empezar la temporada ${cl.season + 1}`}
        sub={`${TIERS[u.tier].code} · pretemporada de ${CALENDAR.preseason[1]} semanas`}
        say={say}
        onClick={() => {
          const r = act((g) => advanceClosing(g));
          if (r?.ok) say(r.message);
          return r;
        }}
      />
      {chron && chronicle && <ChronicleScreen season={cl.season} year={rec?.year} text={chronicle} backLabel="Resumen" onBack={() => setChron(false)} />}
      {open && (
        <Screen title="Trofeos y logros" onBack={() => setOpen(false)} backLabel="Resumen" scroll>
          <h3 className="label mb-1.5">Trofeos</h3>
          {trophies.length === 0 ? (
            <Empty>Esta temporada no hubo títulos.</Empty>
          ) : (
            <ul className="stagger mb-3 space-y-1.5">
              {trophies.map((t) => (
                <li
                  key={`${t.kind}-${t.name}`}
                  className="surface flex min-h-[48px] min-w-0 items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold text-warn"
                >
                  <TrophyIcon className="shrink-0" />
                  <span className="line-clamp-2 min-w-0 leading-tight">{t.name}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="label mb-1.5 mt-3">Logros desbloqueados</h3>
          {unlocked.length === 0 ? (
            <Empty>Ninguno nuevo esta temporada.</Empty>
          ) : (
            <ul className="stagger space-y-1.5">
              {unlocked.map((a) => (
                <li key={a.id} className="surface flex min-w-0 items-start gap-2.5 rounded-2xl px-3 py-2">
                  <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ok text-[11px] font-bold text-bg">
                    ✓
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{a.name}</span>
                    <span className="block text-xs text-mute">{a.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Screen>
      )}
    </>
  );
}
