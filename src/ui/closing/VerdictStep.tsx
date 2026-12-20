import { APPROVAL, CALENDAR, FFP, MANAGER, PLAYERS, PROMOTION_BENEFITS, PROMOTION_PRIZE, TIERS, advanceClosing, getPromotionOutlook, approvalBand, OBJECTIVE, getSeasonObjective, userClub, type AwardWinner, type ClosingState, type Game } from '../../engine';
import { useState } from 'react';
import { COLORS, Card, JumpRow, Pill, Screen, Stat, tint, type Act, type Say } from '../kit';
import { Crest } from '../Crest';
import { FitText } from '../FitText';
import { tierVariants } from '../clubLabel';
import { confidenceState } from '../club/parts';
import { LEVEL_NAME } from '../guide/PromiseStory';
import { Footer, StepBody, TONE_TEXT, delay, fmtExact, signed, type Tone } from './parts';

/** Titular del veredicto: ascenso, descenso, título o cómo quedamos frente a lo esperado. */
function headline(v: NonNullable<ClosingState['verdict']>, expected: number, season: number, nextName: string): { tone: Tone; title: string; sub: string } {
  const champion = v.position === 1;
  const next = `La temporada ${season + 1} jugamos en la ${nextName}.`;
  if (v.promoted) {
    if (champion) return { tone: 'good', title: '¡Campeones y ascenso!', sub: next };
    return { tone: 'good', title: v.position <= 2 ? '¡Ascenso directo!' : '¡Ascenso por play-off!', sub: next };
  }
  if (v.relegated) return { tone: 'bad', title: 'Descenso', sub: next };
  if (champion) return { tone: 'good', title: '¡Campeones!', sub: 'Una temporada para la historia.' };
  if (v.position < expected) return { tone: 'good', title: 'Superamos lo esperado', sub: `Se esperaba terminar ${expected}°.` };
  if (v.position === expected) return { tone: 'neutral', title: 'Cumplimos lo esperado', sub: `Se esperaba terminar ${expected}°.` };
  return { tone: 'warn', title: 'Debajo de lo esperado', sub: `Se esperaba terminar ${expected}°.` };
}

const PROMO_LABEL = { champion: 'Campeón', second: 'Ascenso directo', playoff: 'Play-off' } as const;

const HERO_GLOW: Record<Tone, string> = { good: COLORS.green, bad: COLORS.red, warn: COLORS.amber, neutral: '' };

/** Paso 1: veredicto de la temporada (puesto, premio por el puesto y por ascenso, lo que viene, receso, FFP y estado del club). */
export function VerdictStep({ game, cl, act, say }: { game: Game; cl: ClosingState; act: Act; say: Say }) {
  const v = cl.verdict;
  const u = userClub(game);
  const [sub, setSub] = useState<'ffp' | 'awards' | 'club' | null>(null);
  if (!v) return <Card title="Veredicto">Sin datos del veredicto.</Card>;
  const next = cl.movements[game.userId]?.next ?? v.tier;
  const band = approvalBand(u.approval);
  const cut = v.relegated ? u.squad.filter((p) => p.relegationCut).length : 0;
  const ffp = v.ffp;
  const row = game.tables[v.tier]?.[game.userId];
  const clubs = Object.keys(game.tables[v.tier] ?? {}).length || 20;
  const conf = confidenceState(u.manager.confidence);
  const back = () => setSub(null);
  const h = headline(v, u.expectedRank, cl.season, TIERS[next].name);
  const objective = getSeasonObjective(game);
  const objectiveWhy = v.relegated
    ? 'descenso'
    : objective.status === 'above'
      ? 'por encima de lo esperado'
      : objective.status === 'on'
        ? `a ±${OBJECTIVE.onLine} puestos de lo esperado`
        : `a más de ${OBJECTIVE.onLine} puestos por debajo`;
  const promo = v.promotion;
  const outlook = promo ? getPromotionOutlook(v.tier, promo.next) : null;
  const eu = u.euphoria;
  const glow = HERO_GLOW[h.tone] || u.primary;
  const ffpLabel = ffp ? (ffp.level === 'ok' ? 'En regla' : ffp.level === 'leve' ? 'Infracción leve' : 'Infracción grave') : '';

  return (
    <>
      <StepBody>
        <section
          className="surface relative flex flex-[1_0_auto] flex-col overflow-hidden rounded-2xl px-4 pb-3 pt-2.5 max-[339px]:pb-2.5 max-[339px]:pt-2"
          style={{
            backgroundImage: `radial-gradient(120% 90% at 0% 0%, ${tint(glow, 0.26)}, transparent 60%), linear-gradient(160deg, ${tint(u.primary, 0.18)}, transparent 70%)`,
          }}
          aria-label={`Veredicto: ${v.position}° de ${clubs}. ${h.title}`}
        >
          <span aria-hidden className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 opacity-[0.09]">
            <Crest crest={u.crest} size={200} />
          </span>
          <FitText className="label relative" variants={tierVariants(v.tier)} />
          {/* Con alto de sobra, el puesto queda centrado entre la división y la campaña (dos márgenes automáticos). */}
          <div className="relative mt-auto pt-1">
            <div className="flex min-w-0 items-end gap-3">
              <div className="shrink-0 animate-pop font-display font-extrabold leading-[0.82] tabular-nums text-ink" style={delay(80)}>
                <span className="text-[96px] max-[339px]:text-[68px]">{v.position}</span>
                <span className="align-top text-5xl text-mute max-[339px]:text-4xl">°</span>
              </div>
              <div className="min-w-0 pb-1.5">
                <div className="label animate-enter" style={delay(200)}>
                  de {clubs} · puesto final
                </div>
                <div className={`animate-enter-up font-display text-[26px] font-bold uppercase leading-[1.05] max-[339px]:text-[21px] ${TONE_TEXT[h.tone]}`} style={delay(260)}>
                  {h.title}
                </div>
              </div>
            </div>
            <p className="mt-2 animate-enter-up text-sm leading-snug text-ink max-[339px]:mt-1.5" style={delay(380)}>
              {promo && outlook ? `Lo que viene: la ${TIERS[promo.next].name}, con un ingreso esperado de ${fmtExact(outlook.expectedIncome)} al año (×${outlook.multiple.toLocaleString('es-AR', { maximumFractionDigits: 1 })}).` : h.sub}
            </p>
            <p className={`mt-0.5 animate-enter-up text-xs font-semibold leading-snug ${objective.met ? 'text-ok' : 'text-warn'}`} style={delay(400)}>
              Objetivo: {objective.met ? 'cumplido' : 'no cumplido'} · {objectiveWhy}
            </p>
            {v.promise && (
              <p data-verdict-promise className={`mt-0.5 animate-enter-up truncate text-xs font-semibold leading-snug ${v.promise.kept ? 'text-ok' : 'text-warn'}`} style={delay(410)}>
                Promesa ({LEVEL_NAME[v.promise.level].toLowerCase()}): {v.promise.kept ? 'cumplida' : 'incumplida'} · aprobación {signed(v.promise.approval)}
                {v.promise.confidence > 0 ? ` · DT ${signed(v.promise.confidence)}` : ''}
              </p>
            )}
            {v.story && (
              <p data-verdict-story className={`mt-0.5 animate-enter-up truncate text-xs font-semibold leading-snug ${v.story.met ? 'text-ok' : 'text-warn'}`} style={delay(415)}>
                Historia «{v.story.title}»: {v.story.met ? 'cumplida' : 'incumplida'} · aprobación {signed(v.story.approval)}
              </p>
            )}
            {cut > 0 && (
              <p className="mt-0.5 animate-enter-up text-xs leading-snug text-warn" style={delay(420)}>
                Cláusula de descenso: {cut} {cut === 1 ? 'sueldo baja' : 'sueldos bajan'} {Math.round(PLAYERS.relegationCut * 100)} %.
              </p>
            )}
          </div>
          {row && <SeasonBar w={row.w} d={row.d} l={row.l} pts={v.points} gd={row.gf - row.ga} />}
          {!row && (
            <p className="relative mt-auto pt-2 text-xs tabular-nums text-mute">
              <span className="font-semibold text-ink">{v.points} pts</span>
            </p>
          )}
        </section>
        <div className="stagger grid shrink-0 grid-cols-2 gap-2">
          <PrizeStat label="Premio por el puesto" value={fmtExact(v.tvMerit)} sub={`${v.position}° de ${clubs}`} />
          {promo ? (
            <PrizeStat label="Premio por ascenso" value={fmtExact(promo.prize)} sub={PROMO_LABEL[promo.kind] + (promo.repeat ? ' · reducido' : '')} />
          ) : (
            <PrizeStat label="Receso" value={fmtExact(v.recess)} sub={`${CALENDAR.recessWeeks} semanas sin partidos`} tone={v.recess < 0 ? 'bad' : 'good'} />
          )}
        </div>
        <div className="stagger flex shrink-0 flex-col gap-2">
          {ffp && (
            <JumpRow
              compact
              title="Fair Play Financiero"
              sub={ffp.level === 'ok' ? `En regla · déficit ${fmtExact(ffp.accumulatedDeficit)}` : `${ffpLabel}: multa y −${ffp.points} puntos`}
              tone={ffp.level === 'ok' ? undefined : 'bad'}
              onClick={() => setSub('ffp')}
            />
          )}
          <div className={`grid gap-2 ${cl.awards ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {cl.awards && (
              <JumpRow
                compact
                title="Premios"
                sub="de la división"
                onClick={() => setSub('awards')}
              />
            )}
            <JumpRow compact title="El club" sub={band.name} onClick={() => setSub('club')} />
          </div>
        </div>
      </StepBody>
      <Footer label="Siguiente: Contratos" sub="Evolución, retiros y contratos vencidos" say={say} onClick={() => act((g) => advanceClosing(g))} />

      {sub === 'ffp' && ffp && (
        <Screen title="Fair Play Financiero" onBack={back} backLabel="Veredicto">
          <div className="stagger grid grid-cols-2 gap-2">
            <Stat label="Estado" value={ffpLabel} tone={ffp.level === 'ok' ? 'good' : 'bad'} />
            <Stat label={`Déficit de ${FFP.window} temp.`} value={fmtExact(ffp.accumulatedDeficit)} sub={`Límite ${fmtExact(ffp.allowedLimit)}`} />
            {ffp.level !== 'ok' && <Stat label="Multa" value={fmtExact(-ffp.fine)} tone="bad" />}
            {ffp.level !== 'ok' && <Stat label="Quita de puntos" value={`−${ffp.points}`} sub="Temporada que viene" tone="bad" />}
          </div>
          {ffp.level === 'grave' && <p className="mt-2 text-xs text-warn">Temporada que viene: el gasto neto en traspasos y primas no puede pasar de £0.</p>}
          <p className="mt-3 text-[11px] leading-snug text-mute">
            Cuentan las últimas {FFP.window} temporadas jugadas en N2–N1: en cada una se permite perder hasta el {Math.round(FFP.allowedShare * 100)} % del
            ingreso. Las obras no cuentan.
          </p>
        </Screen>
      )}
      {sub === 'awards' && cl.awards && (
        <Screen title={`Premios · ${TIERS[cl.awards.tier].code}`} onBack={back} backLabel="Veredicto">
          <div className="stagger space-y-2">
            <AwardLine game={game} label="Goleador" w={cl.awards.topScorer} stat={(w) => `${w.goals} goles`} />
            <AwardLine game={game} label="Mejor jugador" w={cl.awards.best} stat={(w) => `${w.apps} PJ · ${w.goals} goles`} />
            <AwardLine game={game} label="Jugador de la hinchada" w={cl.awards.fans} stat={(w) => `${w.apps} PJ`} />
          </div>
          <p className="mt-3 text-[11px] text-mute">Goleador y Mejor jugador suben un 15 % su valor de mercado la temporada que viene.</p>
        </Screen>
      )}
      {sub === 'club' && (
        <Screen title="Cómo queda el club" onBack={back} backLabel="Veredicto">
          <div className="stagger grid grid-cols-2 gap-2">
            <Stat label="Aprobación" value={band.name} tone={u.approval >= 40 ? 'good' : u.approval >= 20 ? 'warn' : 'bad'} />
            <Stat label="Hinchada" value={u.fanbase.toLocaleString('es-AR')} sub="Temporada que viene" />
            <Stat label="Confianza del DT" value={conf.label} sub={u.manager.name} tone={conf.tone === 'info' ? undefined : conf.tone} />
            <Stat label="Caja" value={fmtExact(u.balance)} tone={u.balance < 0 ? 'bad' : undefined} />
            {promo && <Stat label="Receso" value={fmtExact(v.recess)} sub={`${CALENDAR.recessWeeks} semanas sin partidos`} tone={v.recess < 0 ? 'bad' : 'good'} />}
          </div>
          {promo && eu && (
            <div className="mt-3 text-[11px] leading-snug text-mute">
              <p className="font-semibold text-ink">Beneficios del ascenso</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {promo.sponsorBonus > 0 && <li>Bono del sponsor: {fmtExact(promo.sponsorBonus)}.</li>}
                <li>
                  Temporada que viene: +{Math.round(eu.tickets * 100)} % de abonados y +{Math.round(eu.merch * 100)} % de camisetas.
                </li>
                <li>Moral del plantel +{PROMOTION_BENEFITS.byKind[promo.kind].bump}; los jugadores aceptan {Math.round(eu.wage * 100)} % menos de sueldo para venir.</li>
                <li>Además: +{APPROVAL.promotion} de aprobación y +{MANAGER.promotionConfidence} de confianza del DT.</li>
                {promo.repeat && (
                  <li className="text-warn">
                    Premio y bono reducidos al {Math.round(PROMOTION_PRIZE.repeatShare * 100)} %: ya habíamos bajado de esta división hace {PROMOTION_PRIZE.repeatSeasons} temporadas o menos.
                  </li>
                )}
              </ul>
            </div>
          )}
        </Screen>
      )}
    </>
  );
}

/**
 * Campaña en una barra: ganados, empatados y perdidos en proporción, con los puntos y la diferencia de gol.
 * Va al pie del veredicto (mt-auto): con alto de sobra, el bloque del puesto respira arriba.
 */
/** Premio del veredicto: el rótulo y el monto achican su letra antes de cortarse (a 320 px un £48.000.000 no entra al tamaño normal). */
function PrizeStat({ label, value, sub, tone = 'good' }: { label: string; value: string; sub: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="min-w-0 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-1.5">
      <FitText
        className="block font-semibold text-mute"
        variants={[
          { text: label.toUpperCase(), className: 'text-[10px] tracking-[0.08em]' },
          { text: label.toUpperCase(), className: 'text-[9px] tracking-normal' },
          { text: label, className: 'text-[10px] tracking-normal' },
        ]}
        label={label}
      />
      <FitText
        className={`block font-display font-bold leading-tight tabular-nums ${tone === 'bad' ? 'text-bad' : 'text-ok'}`}
        variants={[
          { text: value, className: 'text-xl' },
          { text: value, className: 'text-lg' },
          { text: value, className: 'text-base' },
        ]}
      />
      <div className="truncate text-[11px] tabular-nums text-mute">{sub}</div>
    </div>
  );
}

function SeasonBar({ w, d, l, pts, gd }: { w: number; d: number; l: number; pts: number; gd: number }) {
  const total = Math.max(1, w + d + l);
  const parts = [
    { n: w, label: 'G', bar: 'bg-ok', text: 'text-ok' },
    { n: d, label: 'E', bar: 'bg-mute/70', text: 'text-ink' },
    { n: l, label: 'P', bar: 'bg-bad', text: 'text-bad' },
  ];
  return (
    <div className="relative mt-auto pt-2.5 max-[339px]:pt-1.5" aria-label={`${pts} puntos: ${w} ganados, ${d} empatados y ${l} perdidos; diferencia de gol ${signed(gd)}`}>
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs tabular-nums text-mute" aria-hidden>
        <span className="animate-enter-up" style={delay(440)}>
          <span className="font-display text-xl font-bold leading-none text-ink">{pts}</span> pts · DG {signed(gd)}
        </span>
        <span className="flex shrink-0 gap-2.5 animate-enter" style={delay(520)}>
          {parts.map((p) => (
            <span key={p.label}>
              <span className={`font-semibold ${p.text}`}>{p.n}</span> {p.label}
            </span>
          ))}
        </span>
      </div>
      <div className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.map(
          (p, i) =>
            p.n > 0 && (
              <span key={p.label} className={`h-full animate-enter rounded-full ${p.bar}`} style={{ width: `${(100 * p.n) / total}%`, ...delay(560 + i * 80) }} />
            ),
        )}
      </div>
    </div>
  );
}

function AwardLine({ game, label, w, stat }: { game: Game; label: string; w: AwardWinner | null; stat: (w: AwardWinner) => string }) {
  const mine = w?.clubId === game.userId;
  const club = w ? game.clubs[w.clubId] : undefined;
  return (
    <div className={`surface flex min-h-[56px] min-w-0 items-center gap-2.5 rounded-2xl px-3 py-2 ${mine ? 'ring-1 ring-inset ring-ok/40' : ''}`}>
      {club && <Crest crest={club.crest} size={30} />}
      <div className="min-w-0 flex-1">
        <div className="label line-clamp-2 leading-tight">{label}</div>
        <div className="line-clamp-2 text-sm font-semibold leading-tight text-ink">{w ? w.name : 'Sin ganador'}</div>
        {w && (
          <div className="line-clamp-2 text-[11px] leading-snug tabular-nums text-mute">
            {club?.name ?? ''} · {stat(w)}
          </div>
        )}
      </div>
      {mine && <Pill tone="good">Nuestro</Pill>}
    </div>
  );
}
