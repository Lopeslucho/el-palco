import { CALENDAR, PLAYERS, TIERS, advanceClosing, approvalBand, userClub, type AwardWinner, type ClosingState, type Game } from '../../engine';
import { useState } from 'react';
import { Card, JumpRow, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { confidenceState } from '../club/parts';
import { Banner, Footer, StepBody, fmtExact, signed } from './parts';

/** Paso 1: veredicto de la temporada (puesto, premio de TV por mérito, receso, FFP y estado del club). */
export function VerdictStep({ game, cl, act, say }: { game: Game; cl: ClosingState; act: Act; say: Say }) {
  const v = cl.verdict;
  const u = userClub(game);
  if (!v) return <Card title="Veredicto">Sin datos del veredicto.</Card>;
  const next = cl.movements[game.userId]?.next ?? v.tier;
  const band = approvalBand(u.approval);
  const cut = v.relegated ? u.squad.filter((p) => p.relegationCut).length : 0;
  const ffp = v.ffp;
  const row = game.tables[v.tier]?.[game.userId];
  const conf = confidenceState(u.manager.confidence);
  const [sub, setSub] = useState<'ffp' | 'awards' | 'club' | null>(null);
  const back = () => setSub(null);
  const champion = v.position === 1;
  const banner = v.promoted
    ? { tone: 'good' as const, title: champion ? '¡Campeones y ascenso!' : '¡Ascenso!', body: `La temporada ${cl.season + 1} jugamos en la ${TIERS[next].name}.` }
    : v.relegated
      ? { tone: 'bad' as const, title: 'Descenso', body: `La temporada ${cl.season + 1} jugamos en la ${TIERS[next].name}.` }
      : champion
        ? { tone: 'good' as const, title: `¡Campeones de la ${TIERS[v.tier].name}!`, body: `${v.points} puntos. Una temporada para la historia.` }
        : null;
  const ffpLabel = ffp ? (ffp.level === 'ok' ? 'En regla' : ffp.level === 'leve' ? 'Infracción leve' : 'Infracción grave') : '';
  return (
    <>
      <StepBody>
        {banner && <Banner tone={banner.tone} title={banner.title} body={banner.body} />}
        <Card title={`Temporada ${cl.season} · ${TIERS[v.tier].name}`} className="mb-0!">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Puesto final" value={`${v.position}°`} sub={`Se esperaba ${u.expectedRank}°`} tone={v.position <= u.expectedRank ? 'good' : 'bad'} />
            <Stat label="Puntos" value={String(v.points)} sub={row ? `${row.w}G ${row.d}E ${row.l}P · DG ${signed(row.gf - row.ga)}` : undefined} />
            <Stat label="TV por mérito" value={fmtExact(v.tvMerit)} sub="Premio por el puesto" tone="good" />
            <Stat label="Receso" value={fmtExact(v.recess)} sub={`${CALENDAR.recessWeeks} semanas sin partidos`} tone={v.recess < 0 ? 'bad' : 'good'} />
          </div>
        </Card>
        {ffp && (
          <JumpRow
            title="Fair Play Financiero"
            sub={ffp.level === 'ok' ? `En regla · déficit ${fmtExact(ffp.accumulatedDeficit)}` : `${ffpLabel}: multa y −${ffp.points} puntos`}
            tone={ffp.level === 'ok' ? undefined : 'bad'}
            onClick={() => setSub('ffp')}
          />
        )}
        {cl.awards && (
          <JumpRow
            title="Premios de la división"
            sub={cl.awards.topScorer ? `Goleador: ${cl.awards.topScorer.name}` : 'Goleador, mejor jugador y de la hinchada'}
            onClick={() => setSub('awards')}
          />
        )}
        <JumpRow title="Cómo queda el club" sub={`Aprobación: ${band.name} · DT: confianza ${conf.label.toLowerCase()}`} onClick={() => setSub('club')} />
        {cut > 0 && (
          <p className="text-xs text-[#F59E0B]">
            Cláusula de descenso: {cut} {cut === 1 ? 'jugador cobra' : 'jugadores cobran'} {Math.round(PLAYERS.relegationCut * 100)} % menos desde ahora.
          </p>
        )}
      </StepBody>
      <Footer label="Siguiente: Contratos" sub="Evolución, retiros y contratos vencidos" say={say} onClick={() => act((g) => advanceClosing(g))} />

      {sub === 'ffp' && ffp && (
        <Screen title="Fair Play Financiero" onBack={back} backLabel="Veredicto" right={<Pill tone={ffp.level === 'ok' ? 'good' : 'bad'}>{ffpLabel}</Pill>}>
          <p className="text-sm tabular-nums text-[#F5F5F7]">
            Déficit de 3 temporadas: {fmtExact(ffp.accumulatedDeficit)} sobre un límite de {fmtExact(ffp.allowedLimit)}.
          </p>
          {ffp.level !== 'ok' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Stat label="Multa" value={fmtExact(-ffp.fine)} tone="bad" />
              <Stat label="Quita de puntos" value={`−${ffp.points}`} sub="Para la temporada que viene" tone="bad" />
            </div>
          )}
          {ffp.level === 'grave' && <p className="mt-2 text-xs text-[#F59E0B]">Temporada que viene: el gasto neto en traspasos y primas no puede pasar de £0.</p>}
        </Screen>
      )}
      {sub === 'awards' && cl.awards && (
        <Screen title={`Premios · ${TIERS[cl.awards.tier].code}`} onBack={back} backLabel="Veredicto">
          <AwardLine game={game} label="Goleador" w={cl.awards.topScorer} stat={(w) => `${w.goals} goles`} />
          <AwardLine game={game} label="Mejor jugador" w={cl.awards.best} stat={(w) => `${w.apps} PJ · ${w.goals} goles`} />
          <AwardLine game={game} label="Jugador de la hinchada" w={cl.awards.fans} stat={(w) => `${w.apps} PJ`} />
          <p className="mt-2 text-[11px] text-[#A1A1AA]">Goleador y Mejor jugador suben un 15 % su valor de mercado la temporada que viene.</p>
        </Screen>
      )}
      {sub === 'club' && (
        <Screen title="Cómo queda el club" onBack={back} backLabel="Veredicto">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Aprobación" value={band.name} tone={u.approval >= 40 ? 'good' : u.approval >= 20 ? 'warn' : 'bad'} />
            <Stat label="Hinchada" value={u.fanbase.toLocaleString('es-AR')} sub="Para la temporada que viene" />
            <Stat label="Confianza del DT" value={conf.label} sub={u.manager.name} tone={conf.tone === 'info' ? undefined : conf.tone} />
            <Stat label="Caja" value={fmtExact(u.balance)} tone={u.balance < 0 ? 'bad' : undefined} />
          </div>
        </Screen>
      )}
    </>
  );
}

function AwardLine({ game, label, w, stat }: { game: Game; label: string; w: AwardWinner | null; stat: (w: AwardWinner) => string }) {
  const mine = w?.clubId === game.userId;
  return (
    <div className="flex min-h-[44px] min-w-0 items-center gap-2 border-b border-[#2C2C2E]/60 py-1 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11px] uppercase tracking-wider text-[#A1A1AA]">{label}</div>
        <div className="truncate text-sm font-semibold text-[#F5F5F7]">{w ? w.name : 'Sin ganador'}</div>
        {w && <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">{game.clubs[w.clubId]?.name ?? ''} · {stat(w)}</div>}
      </div>
      {mine && <Pill tone="good">Nuestro</Pill>}
    </div>
  );
}
