import { useEffect, useState } from 'react';
import {
  MANAGER,
  MANAGER_MARKET,
  MATCH,
  courseBlocker,
  courseCost,
  fireManager,
  fmtMoney,
  getInterimStatus,
  getStyleChangeImpact,
  managerFireCost,
  requestStyleChange,
  userClub,
  type Game,
  type Manager,
  type Style,
} from '../../engine';
import { Btn, Pill, Screen, Sheet, Stat, tint, type Act, type Say } from '../kit';
import { fmtExact } from '../match/money';
import { fmtPoints } from '../decisions/impact';
import { CourseSheet } from './CourseSheet';
import { ManagerMarketScreen } from './ManagerMarket';
import { Badge, CashAfter, KV, confidenceState, type Tone } from './parts';

const STYLES: Style[] = ['Posesión', 'Mixto', 'Directo'];

/** Margen del DT hasta su potencial, como etiqueta cualitativa. */
function potentialBand(m: Manager): { label: string; tone: Tone } {
  const gap = m.pot - Math.max(m.C, m.M, m.S);
  if (gap >= 15) return { label: 'Mucho margen', tone: 'good' };
  if (gap >= 6) return { label: 'Buen margen', tone: 'info' };
  if (gap > 0) return { label: 'Poco margen', tone: 'warn' };
  return { label: 'En su techo', tone: 'bad' };
}

function ConfidenceBar({ value }: { value: number }) {
  const st = confidenceState(value);
  const alert = MATCH.tactic.lowConfidence;
  const target = Math.max(2, Math.min(100, value));
  // La barra se llena al abrir la pantalla (micro-animación de 500 ms; sin movimiento si el sistema lo pide).
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setWidth(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="label">Confianza</span>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="relative h-2.5 rounded-full bg-bg ring-1 ring-inset ring-line" role="img" aria-label={`Confianza del DT: ${st.label}`}>
        <div className={`h-full rounded-full transition-[width] duration-500 ease-out ${st.bar}`} style={{ width: `${width}%` }} />
        <span aria-hidden className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-bad" style={{ left: `${alert}%` }} />
      </div>
      {value < alert ? (
        <p className="mt-2 rounded-lg bg-bad/15 px-2.5 py-1.5 text-xs leading-snug text-bad">
          Confianza en alerta: su aporte táctico queda anulado y el equipo rinde menos. Si sigue cayendo, renuncia.
        </p>
      ) : (
        <p className="mt-1.5 text-[11px] text-mute">Debajo de la marca roja, el DT pierde el aporte táctico.</p>
      )}
    </div>
  );
}

/** Iniciales del DT en un círculo con el color del club (no hay fotos de personas inventadas). */
function Avatar({ name, color }: { name: string; color: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span
      aria-hidden
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-xl font-bold text-ink ring-1 ring-inset ring-white/15"
      style={{ backgroundImage: `linear-gradient(135deg, ${tint(color, 0.55)}, ${tint(color, 0.15)})` }}
    >
      {initials}
    </span>
  );
}

function StyleSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const m = userClub(game).manager;
  const [pick, setPick] = useState<Style | null>(null);
  const close = () => {
    setPick(null);
    onClose();
  };
  const next = m.confidence + MANAGER.styleChangeConfidence;
  return (
    <Sheet open={open} onClose={close} title="Cambiar estilo">
      <p className="mb-2 text-sm text-mute">
        Hoy juega <span className="font-semibold text-ink">{m.style}</span>. Elegí el nuevo estilo:
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {STYLES.filter((s) => s !== m.style).map((s) => (
          <Btn key={s} tone={pick === s ? 'primary' : 'neutral'} onClick={() => setPick(s)}>
            {s}
          </Btn>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Badge tone="bad">Confianza del DT: baja</Badge>
        <Badge tone="warn">Adaptación: rinde menos unos partidos</Badge>
        {next < MANAGER.resignBelow ? (
          <Badge tone="bad">Riesgo de renuncia</Badge>
        ) : next < MATCH.tactic.lowConfidence && m.confidence >= MATCH.tactic.lowConfidence ? (
          <Badge tone="bad">Entra en zona de alerta</Badge>
        ) : null}
      </div>
      {pick && (
        <p className="mb-3 text-xs font-semibold tabular-nums text-ink">
          ≈ {fmtPoints(getStyleChangeImpact(game, pick).performance.points)} de rendimiento por {MANAGER.styleAdaptMatches} partidos · Confianza del DT {MANAGER.styleChangeConfidence}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={close}>
          Cancelar
        </Btn>
        <Btn
          tone="primary"
          disabled={!pick}
          onClick={() => {
            if (pick) say(act((g) => requestStyleChange(g, pick).message));
            close();
          }}
        >
          {pick ? `Pasar a ${pick}` : 'Elegí un estilo'}
        </Btn>
      </div>
    </Sheet>
  );
}

function FireSheet({ open, onClose, onFired, game, act, say }: { open: boolean; onClose: () => void; onFired: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const cost = managerFireCost(club);
  const [armed, setArmed] = useState(false);
  const close = () => {
    setArmed(false);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={`Despedir a ${club.manager.name}`}>
      <div className="mb-3">
        <KV label="Indemnización (se paga ahora)" value={fmtExact(-cost)} tone="bad" strong />
        <CashAfter club={club} cost={cost} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Badge tone="warn">Asume un interino de nivel más bajo</Badge>
        <Badge tone="info">Elegís al reemplazo en el mercado de DTs</Badge>
        <Badge tone="warn">En la {MANAGER_MARKET.interim.maxWeeks}ª semana elegís sí o sí</Badge>
        {club.manager.course && <Badge tone="bad">Se pierde la capacitación en curso</Badge>}
      </div>
      {armed ? (
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={close}>
            Cancelar
          </Btn>
          <Btn
            tone="danger"
            onClick={() => {
              const r = act((g) => fireManager(g));
              say(r?.message);
              setArmed(false);
              if (r?.ok) onFired();
              else onClose();
            }}
          >
            Confirmar · <span className="whitespace-nowrap">{fmtMoney(cost)}</span>
          </Btn>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={close}>
            Cancelar
          </Btn>
          <Btn tone="danger" onClick={() => setArmed(true)}>
            Despedir
          </Btn>
        </div>
      )}
      {armed && <p className="mt-2 text-xs text-warn">Segundo paso: confirmá el despido. No se puede deshacer.</p>}
    </Sheet>
  );
}

/** Resumen del DT para la tarjeta de Club: nombre y estado (interino, capacitación o confianza). */
export function managerSummary(game: Game): { name: string; sub: string; tone: Tone } {
  const m = userClub(game).manager;
  const it = getInterimStatus(game);
  if (it) return { name: m.name, sub: it.nextSeason || it.week === 0 ? 'Interino' : `Interino · sem ${it.week} de ${it.maxWeeks}`, tone: it.penalized ? 'bad' : 'warn' };
  if (m.course) return { name: m.name, sub: `Capacitación · ${m.course.weeksLeft} sem.`, tone: 'info' };
  const st = confidenceState(m.confidence);
  return { name: m.name, sub: `Confianza ${st.label.toLowerCase()}`, tone: st.tone };
}

/** Aviso del interinato: semanas con el interino y cuándo empieza a doler. */
function InterimNotice({ game }: { game: Game }) {
  const it = getInterimStatus(game);
  if (!it) return null;
  const text = it.nextSeason
    ? 'Interino hasta la pretemporada: ahí elegís DT en el mercado.'
    : it.penalized
      ? `Club sin DT: la hinchada y el plantel se impacientan cada semana. La Sem ${it.deadline} no se juega sin elegir DT.`
      : `Sin castigo hasta la semana ${it.graceWeeks}; después caen la aprobación y la moral. La Sem ${it.deadline} no se juega sin elegir DT.`;
  return <p className={`rounded-xl px-2.5 py-2 text-xs leading-snug ${it.penalized ? 'bg-bad/15 text-bad' : 'bg-warn/15 text-warn'}`}>{text}</p>;
}

/** Subpantalla del DT (0 scroll): perfil, C/M/S, confianza con alerta y acciones (curso, estilo, despido). */
export function ManagerScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const club = userClub(game);
  const m = club.manager;
  const [sheet, setSheet] = useState<'course' | 'style' | 'fire' | 'market' | null>(null);
  const pot = potentialBand(m);
  const fireCost = managerFireCost(club);
  const interim = m.interim === true;
  const contract = interim ? 'interino' : m.years <= 0 ? 'vence al cierre' : m.years === 1 ? 'último año' : `${m.years} años`;
  const courseLabel = m.course
    ? `Curso · ${m.course.weeksLeft} sem.`
    : courseBlocker(game) !== null
      ? m.lastCourseSeason === game.season
        ? 'Curso hecho'
        : 'Curso'
      : `Curso · ${fmtMoney(courseCost(club))}`;
  if (sheet === 'market') return <ManagerMarketScreen game={game} act={act} say={say} onBack={() => setSheet(null)} />;
  return (
    <Screen
      title="Director técnico"
      onBack={onBack}
      backLabel="Club"
      footer={
        <div className="grid grid-cols-2 gap-2">
          {interim ? (
            <div className="col-span-2">
              <Btn full tone="primary" onClick={() => setSheet('market')}>
                Elegir DT en el mercado
              </Btn>
            </div>
          ) : (
            <>
              <Btn full disabled={courseBlocker(game) !== null} onClick={() => setSheet('course')}>
                <span className="whitespace-nowrap">{courseLabel}</span>
              </Btn>
              <Btn full onClick={() => setSheet('market')}>
                Mercado de DTs
              </Btn>
            </>
          )}
          <Btn full onClick={() => setSheet('style')}>
            Cambiar estilo
          </Btn>
          <Btn full tone="ghost" disabled={interim || game.closing !== null} onClick={() => setSheet('fire')}>
            <span className="text-bad">
              Despedir{interim ? '' : <> · <span className="whitespace-nowrap">{fmtMoney(fireCost)}</span></>}
            </span>
          </Btn>
        </div>
      }
    >
      <div className="stagger space-y-2.5">
        <section className="surface flex min-w-0 items-center gap-3 rounded-2xl p-3.5">
          <Avatar name={m.name} color={club.primary} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <div className="min-w-0 truncate font-display text-[26px] font-bold leading-none text-ink">{m.name}</div>
              <div className="shrink-0 text-xs tabular-nums text-mute">{m.age} años</div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mute">
              {m.exIdol && <Pill tone="warn">Ídolo del club</Pill>}
              <Pill tone={interim || m.years <= 1 ? 'warn' : 'neutral'}>{interim ? 'Interino' : `Contrato: ${contract}`}</Pill>
              {m.course && (
                <Pill tone="info">
                  Capacitación en curso · {m.course.weeksLeft} sem.
                </Pill>
              )}
              <span>
                Estilo <span className="font-semibold text-ink">{m.style}</span>
              </span>
            </div>
          </div>
        </section>
        <div className="grid grid-cols-3 gap-1.5">
          <Stat label="Coaching" value={`${m.C}`} />
          <Stat label="Grupo" value={`${m.M}`} />
          <Stat label="Scouting" value={`${m.S}`} />
        </div>
        <section className="surface space-y-3 rounded-2xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="label">Potencial</span>
            <Badge tone={pot.tone}>{pot.label}</Badge>
          </div>
          <ConfidenceBar value={m.confidence} />
        </section>
        {m.styleAdaptLeft > 0 && (
          <p className="rounded-xl bg-warn/15 px-2.5 py-2 text-xs text-warn">
            Adaptándose al estilo {m.style}: {m.styleAdaptLeft === 1 ? 'un partido más' : `${m.styleAdaptLeft} partidos más`}.
          </p>
        )}
        {interim ? (
          <InterimNotice game={game} />
        ) : (
          <p className="px-0.5 text-xs text-mute">La renovación se decide en el cierre de temporada, cuando vence el contrato.</p>
        )}
      </div>

      <CourseSheet open={sheet === 'course'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <StyleSheet open={sheet === 'style'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <FireSheet open={sheet === 'fire'} onClose={() => setSheet(null)} onFired={() => setSheet('market')} game={game} act={act} say={say} />
    </Screen>
  );
}
