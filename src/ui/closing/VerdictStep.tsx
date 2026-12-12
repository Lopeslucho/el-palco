import { CALENDAR, PLAYERS, TIERS, advanceClosing, approvalBand, userClub, type ClosingState, type Game } from '../../engine';
import { Card, Pill, Stat, type Act, type Say } from '../kit';
import { confidenceState } from '../club/parts';
import { Banner, Footer, fmtExact, signed } from './parts';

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
  return (
    <>
      {v.position === 1 && <Banner tone="good" title={`¡Campeones de la ${TIERS[v.tier].name}!`} body={`${v.points} puntos. Una temporada para la historia.`} />}
      {v.promoted ? (
        <Banner tone="good" title="¡Ascenso!" body={`La temporada ${cl.season + 1} jugamos en la ${TIERS[next].name}.`} />
      ) : v.relegated ? (
        <Banner tone="bad" title="Descenso" body={`La temporada ${cl.season + 1} jugamos en la ${TIERS[next].name}.`} />
      ) : (
        v.position !== 1 && <Banner tone="neutral" title={`Seguimos en la ${TIERS[v.tier].name}`} body={`Terminamos ${v.position}° con ${v.points} puntos.`} />
      )}

      <Card title={`Temporada ${cl.season} · ${TIERS[v.tier].name}`}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Puesto final" value={`${v.position}°`} sub={`Se esperaba ${u.expectedRank}°`} tone={v.position <= u.expectedRank ? 'good' : 'bad'} />
          <Stat label="Puntos" value={String(v.points)} sub={row ? `${row.w}G ${row.d}E ${row.l}P · DG ${signed(row.gf - row.ga)}` : undefined} />
          <Stat label="TV por mérito" value={fmtExact(v.tvMerit)} sub="Premio por el puesto" tone="good" />
          <Stat label="Receso" value={fmtExact(v.recess)} sub={`${CALENDAR.recessWeeks} semanas sin partidos`} tone={v.recess < 0 ? 'bad' : 'good'} />
        </div>
      </Card>

      {ffp && (
        <Card title="Fair Play Financiero" right={<Pill tone={ffp.level === 'ok' ? 'good' : 'bad'}>{ffp.level === 'ok' ? 'En regla' : ffp.level === 'leve' ? 'Infracción leve' : 'Infracción grave'}</Pill>}>
          <p className="text-sm tabular-nums text-[#F5F5F7]">
            Déficit de 3 temporadas: {fmtExact(ffp.accumulatedDeficit)} sobre un límite de {fmtExact(ffp.allowedLimit)}.
          </p>
          {ffp.level !== 'ok' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Stat label="Multa" value={fmtExact(-ffp.fine)} tone="bad" />
              <Stat label="Quita de puntos" value={`−${ffp.points}`} sub="Para la temporada que viene" tone="bad" />
            </div>
          )}
          {ffp.level === 'grave' && (
            <p className="mt-2 text-xs text-[#F59E0B]">Temporada que viene: el gasto neto en traspasos y primas no puede pasar de £0.</p>
          )}
        </Card>
      )}

      <Card title="Cómo queda el club">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Aprobación" value={String(Math.round(u.approval))} sub={band.name} tone={u.approval >= 40 ? 'good' : u.approval >= 20 ? 'warn' : 'bad'} />
          <Stat label="Hinchada" value={u.fanbase.toLocaleString('es-AR')} sub="Para la temporada que viene" />
          <Stat label="Confianza del DT" value={conf.label} sub={u.manager.name} tone={conf.tone === 'info' ? undefined : conf.tone} />
          <Stat label="Caja" value={fmtExact(u.balance)} tone={u.balance < 0 ? 'bad' : undefined} />
        </div>
        {cut > 0 && (
          <p className="mt-2 text-xs text-[#F59E0B]">
            Cláusula de descenso: {cut} {cut === 1 ? 'jugador cobra' : 'jugadores cobran'} {Math.round(PLAYERS.relegationCut * 100)} % menos desde ahora.
          </p>
        )}
      </Card>
      <Footer label="Siguiente: Contratos" sub="Evolución, retiros y contratos vencidos" say={say} onClick={() => act((g) => advanceClosing(g))} />
    </>
  );
}
