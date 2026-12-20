import { useMemo, useState } from 'react';
import {
  APPROVAL,
  ECONOMY,
  PITCH,
  PITCH_CARE_NAMES,
  closeVenue,
  courseBlocker,
  courseCost,
  fmtMoney,
  fmtWeekly,
  forcedReseedCost,
  infraWeekly,
  pitchCareOf,
  pitchCareWeekly,
  pitchHomeFactor,
  FACILITY_KINDS,
  FACILITY_NAMES,
  facilityOf,
  getFacilityQuotes,
  pitchOf,
  pitchRiskFactor,
  pitchTrend,
  reseedPitch,
  reseedQuote,
  setPitchCare,
  startWorks,
  venueOf,
  venueProjection,
  stdCapacity,
  userClub,
  worksQuote,
  type Club,
  type FacilityKind,
  type Game,
  type PitchCare,
  type VenueKind,
  type WorkKind,
  type WorksQuote,
} from '../../engine';
import { STADIUM_LEVEL_LABELS, StadiumVisual, stadiumLevelFor, type StadiumLevel } from '../StadiumVisual';
import { Btn, JumpRow, Screen, Sheet, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { CampaignScreen, campaignRowSub } from './Campaign';
import { CourseSheet } from './CourseSheet';
import { ExpansionScreen } from './Expansion';
import { FacilitiesScreen } from './Facilities';
import { Badge, CashAfter, KV, fmtInt } from './parts';

const VENUE_LEVELS = 3;

/** Obras del estadio que cotiza `worksQuote` (las instalaciones nuevas se cotizan en `getFacilityQuotes`). */
type StadiumWork = Exclude<WorkKind, FacilityKind>;

const WORK_LABEL: Record<WorkKind, string> = { capacity: 'Tribunas', comfort: 'Comodidad y palcos', academy: 'Cantera', catering: 'Gastronomía', shop: 'Tienda', ...FACILITY_NAMES };

/** Club con la mejora cotizada ya aplicada (WorksQuote.amount: lugares, fracción de comodidad o niveles de cantera). */
function withWork(club: Club, q: WorksQuote): Club {
  const s = club.stadium;
  const stadium =
    q.kind === 'capacity'
      ? { ...s, capacity: s.capacity + q.amount }
      : q.kind === 'comfort'
        ? { ...s, comfort: Math.min(1, s.comfort + q.amount) }
        : q.kind === 'catering' || q.kind === 'shop'
          ? { ...s, [q.kind]: { level: venueOf(club, q.kind).level + q.amount, opex: venueOf(club, q.kind).opex + (q.opex ?? 0) } }
          : { ...s, academy: s.academy + q.amount };
  return { ...club, stadium };
}

function currentValue(club: Club, kind: StadiumWork): string {
  const s = club.stadium;
  if (kind === 'capacity') return `${fmtInt(s.capacity)} lugares`;
  if (kind === 'comfort') return `${Math.round(s.comfort * 100)} %`;
  if (kind === 'catering' || kind === 'shop') return `nivel ${venueOf(club, kind).level}/${VENUE_LEVELS}`;
  return `nivel ${s.academy}/${ECONOMY.works.academy.max}`;
}

function WorksSheet({ kind, onClose, game, act, say }: { kind: StadiumWork | null; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  // Ensayo sobre una copia: el motor decide si hoy se puede (caja, obra en curso, tope).
  const dry = useMemo(() => (kind ? startWorks(structuredClone(game), kind) : null), [game, kind]);
  if (!kind) return null;
  const q = worksQuote(club, kind);
  const after = withWork(club, q);
  const upkeepNow = infraWeekly(club);
  const upkeepAfter = infraWeekly(after);
  const delta = upkeepAfter - upkeepNow;
  const fansLike = club.worksApproval < APPROVAL.worksCapPerSeason;
  return (
    <Sheet open onClose={onClose} title={WORK_LABEL[kind]}>
      <div className="mb-3">
        <KV label="Costo de la obra (se paga ahora)" value={fmtExact(-q.cost)} tone="bad" strong />
        <CashAfter club={club} cost={q.cost} />
        <KV label="Duración" value={`${q.weeks} semanas`} />
        <KV label="Al terminar" value={`${currentValue(club, kind)} → ${currentValue(after, kind)}`} tone="good" strong />
        <KV label="Mantenimiento semanal" value={`${delta >= 0 ? '+' : '−'}${fmtExactWeekly(Math.abs(delta))}`} tone="warn" strong />
        <KV label="Infraestructura" value={`${fmtExactWeekly(upkeepNow)} → ${fmtExactWeekly(upkeepAfter)}`} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {fansLike ? <Badge tone="good">A la hinchada le gusta ver obras</Badge> : <Badge tone="info">La hinchada ya celebró las obras de esta temporada</Badge>}
      </div>
      {dry && !dry.ok && <p className="mb-3 text-sm text-warn">{dry.message}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onClose}>
          Cancelar
        </Btn>
        <Btn
          tone="primary"
          disabled={!dry?.ok}
          onClick={() => {
            say(act((g) => startWorks(g, kind).message));
            onClose();
          }}
        >
          Iniciar · <span className="whitespace-nowrap">{fmtExact(q.cost)}</span>
        </Btn>
      </div>
    </Sheet>
  );
}

/** Riesgo de lesión por el césped, como etiqueta (la política se muestra cualitativa). */
function pitchRiskLabel(f: number): { label: string; tone: 'good' | 'warn' | 'bad' | 'info' } {
  if (f <= 0.92) return { label: 'Riesgo de lesión bajo', tone: 'good' };
  if (f < 1.08) return { label: 'Riesgo de lesión normal', tone: 'info' };
  if (f < 1.25) return { label: 'Riesgo de lesión alto', tone: 'warn' };
  return { label: 'Riesgo de lesión muy alto', tone: 'bad' };
}

const trendLabel = (care: PitchCare): string => {
  const cap = PITCH.care[care].cap;
  if (cap < PITCH.max) return `estable, hasta ${Math.round(cap * 100)} %`;
  const t = pitchTrend(care);
  return t > 0.001 ? 'mejora' : t > -0.012 ? 'se gasta de a poco' : 'se degrada';
};

const CARE_ORDER: PitchCare[] = ['reducido', 'estandar', 'intensivo'];

/** Césped: estado, cuidado semanal (costo exacto) y resiembra. */
function PitchSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const dry = useMemo(() => (open ? reseedPitch(structuredClone(game)) : null), [game, open]);
  if (!open) return null;
  const pitch = pitchOf(club);
  const care = pitchCareOf(club);
  const risk = pitchRiskLabel(pitchRiskFactor(club));
  const rq = reseedQuote(club);
  const signed = (n: number): string => (Math.abs(n) < 0.5 ? '£0/sem' : `${n > 0 ? '+' : '−'}${fmtExactWeekly(Math.abs(n))}`);
  return (
    <Sheet open onClose={onClose} title="Césped">
      <div className="mb-2">
        <KV label="Estado del campo" value={`${Math.round(pitch * 100)} %`} tone={risk.tone === 'info' ? undefined : risk.tone} strong />
        <KV label="Con este cuidado" value={trendLabel(care)} />
      </div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        <Badge tone={risk.tone}>{risk.label} de local</Badge>
      </div>
      <h3 className="label mb-1">Cuidado semanal</h3>
      <div className="mb-2 grid grid-cols-3 gap-1.5">
        {CARE_ORDER.map((c) => {
          const on = c === care;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (!on) say(act((g) => setPitchCare(g, c).message));
              }}
              className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-xl border px-1 text-center ${on ? 'border-accent bg-raised text-ink' : 'border-line text-mute active:bg-raised'}`}
            >
              <span className="block w-full truncate text-xs font-bold uppercase tracking-wide">{PITCH_CARE_NAMES[c]}</span>
              <span className="block w-full truncate text-[11px] tabular-nums">{signed(pitchCareWeekly(club, c))}</span>
            </button>
          );
        })}
      </div>
      <p className="mb-2 text-xs text-mute">Cada partido de local gasta el campo. Cuidarlo más cuesta más por semana y baja las lesiones de local.</p>
      {pitch < PITCH.homeFull && (
        <p className="mb-2 text-sm text-warn">Con el campo debajo del {Math.round(PITCH.homeFull * 100)} % la ventaja de local baja{pitchHomeFactor(club) <= PITCH.homeMinFactor + 1e-9 ? ' a la mitad' : ''}.</p>
      )}
      {pitch < PITCH.warnBelow && (
        <p className="mb-2 text-sm text-bad">Si llega al {Math.round(PITCH.min * 100)} %, la liga obliga a resembrar por {fmtExact(forcedReseedCost(club))}.</p>
      )}
      <div className="mb-3">
        <KV label="Resiembra (se paga ahora)" value={fmtExact(-rq.cost)} tone="bad" strong />
        <KV label="Al resembrar" value={`${Math.round(pitch * 100)} % → ${Math.round(rq.after * 100)} %`} tone="good" />
        <KV label={`Obligatoria al ${Math.round(PITCH.min * 100)} %`} value={fmtExact(-forcedReseedCost(club))} tone="warn" />
      </div>
      {dry && !dry.ok && <p className="mb-2 text-sm text-warn">{dry.message}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onClose}>
          Volver
        </Btn>
        <Btn tone="primary" disabled={!dry?.ok} onClick={() => say(act((g) => reseedPitch(g).message))}>
          Resembrar · <span className="whitespace-nowrap">{fmtExact(rq.cost)}</span>
        </Btn>
      </div>
    </Sheet>
  );
}

const VENUE_TEXT: Record<VenueKind, string> = {
  catering: 'Sube el consumo por asistente en cada partido de local. Rinde con mucha gente en la cancha.',
  shop: 'Sube la venta de camisetas: depende de la hinchada, la división y las figuras. Se recupera lento.',
};

/** Gastronomía o tienda: inversión, OpEx semanal fijo, ingreso extra y recupero, exactos al público de hoy. */
function VenueSheet({ kind, onClose, game, act, say }: { kind: VenueKind | null; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const dry = useMemo(() => (kind ? startWorks(structuredClone(game), kind) : null), [game, kind]);
  const [confirmClose, setConfirmClose] = useState(false);
  if (!kind) return null;
  const v = venueProjection(club, kind);
  const busy = club.stadium.works.find((w) => w.kind === kind);
  const payback = v.paybackSeasons === null ? 'no se recupera' : `${v.paybackSeasons.toFixed(1).replace('.', ',')} temporadas`;
  return (
    <Sheet open onClose={onClose} title={WORK_LABEL[kind]}>
      <p className="mb-2 text-xs text-mute">{VENUE_TEXT[kind]}</p>
      <div className="mb-2">
        <KV label="Nivel" value={`${v.level}/${v.levels}${busy ? ` · en obra ${busy.weeksLeft} sem.` : ''}`} strong />
        {v.level > 0 && (
          <KV
            label="Lo construido, neto por temporada"
            value={fmtExact(v.builtExtraSeason - v.builtOpexSeason)}
            tone={v.builtExtraSeason - v.builtOpexSeason > 0 ? 'good' : 'bad'}
          />
        )}
      </div>
      {v.available ? (
        <div className="mb-2">
          <KV label="Inversión (se paga ahora)" value={fmtExact(-v.cost)} tone="bad" strong />
          <CashAfter club={club} cost={v.cost} />
          <KV label="Gasto fijo" value={`+${fmtExactWeekly(v.opexWeekly)}`} tone="warn" />
          <KV label="Ingreso extra por temporada" value={`+${fmtExact(v.extraSeason)}`} tone="good" />
          <KV label="Neto por temporada" value={fmtExact(v.netSeason)} tone={v.netSeason > 0 ? 'good' : 'bad'} strong />
          <KV label="Recupero" value={payback} tone={v.paybackSeasons === null ? 'bad' : undefined} />
        </div>
      ) : (
        <p className="mb-2 text-sm text-mute">{busy ? 'Hay una obra en curso.' : 'Está al máximo.'}</p>
      )}
      {dry && !dry.ok && v.available && !busy && <p className="mb-2 text-sm text-warn">{dry.message}</p>}
      {confirmClose ? (
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={() => setConfirmClose(false)}>
            No cerrar
          </Btn>
          <Btn
            tone="danger"
            onClick={() => {
              say(act((g) => closeVenue(g, kind).message));
              setConfirmClose(false);
            }}
          >
            Cerrar sin reintegro
          </Btn>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {v.level > 0 && !busy ? (
            <Btn tone="ghost" onClick={() => setConfirmClose(true)}>
              Cerrar
            </Btn>
          ) : (
            <Btn tone="ghost" onClick={onClose}>
              Volver
            </Btn>
          )}
          <Btn
            tone="primary"
            disabled={!dry?.ok}
            onClick={() => {
              say(act((g) => startWorks(g, kind).message));
              onClose();
            }}
          >
            Construir · <span className="whitespace-nowrap">{fmtExact(v.cost)}</span>
          </Btn>
        </div>
      )}
    </Sheet>
  );
}

function Tile({ title, value, status, tone, onClick, disabled }: { title: string; value: string; status: string; tone?: 'busy' | 'max'; onClick: () => void; disabled?: boolean }) {
  // Envuelto en un div: la entrada escalonada anima el envoltorio y no pisa la opacidad del botón deshabilitado.
  return (
    <div className="grid">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="surface relative flex min-h-[88px] min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3 text-left active:bg-raised disabled:opacity-60"
      >
        <span className="label block truncate">{title}</span>
        <span className="block truncate font-display text-xl font-bold leading-tight tabular-nums text-ink">{value}</span>
        <span className={`flex min-w-0 items-center justify-between gap-1 text-xs font-semibold tabular-nums ${tone === 'busy' ? 'text-info' : tone === 'max' ? 'text-dim' : 'text-ok'}`}>
          <span className="min-w-0 truncate">{status}</span>
          {!disabled && (
            <span aria-hidden className="shrink-0 text-base leading-none text-dim">
              ›
            </span>
          )}
        </span>
      </button>
    </div>
  );
}

/** Nivel construido de cada instalación (para dibujarlas en el estadio). */
export const facilityLevelsOf = (club: Club): Record<FacilityKind, number> => ({
  training: facilityOf(club, 'training').level,
  medical: facilityOf(club, 'medical').level,
  museum: facilityOf(club, 'museum').level,
  parking: facilityOf(club, 'parking').level,
});

/** Nivel del estadio (1–6) para el escenario de Club. */
export function stadiumLevel(club: Club): StadiumLevel {
  return stadiumLevelFor(club.stadium.capacity, stdCapacity(club.tier), club.stadium.comfort);
}

/** Resumen de obras para la tarjeta de Club. */
export function worksSummary(club: Club): { value: string; sub: string; tone?: 'info' | 'good' } {
  const busy = club.stadium.works[0];
  const value = fmtInt(club.stadium.capacity);
  if (busy) return { value, sub: `Obra: ${WORK_LABEL[busy.kind].toLowerCase()} · ${busy.weeksLeft} sem.`, tone: 'info' };
  return { value, sub: `lugares · nivel ${stadiumLevel(club)}/6` };
}

/** Subpantalla Estadio y Obras (0 scroll): estadio de 6 etapas y 4 tarjetas que abren su confirmación. */
export function WorksScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const club = userClub(game);
  const s = club.stadium;
  const std = stdCapacity(club.tier);
  const level = stadiumLevel(club);
  const [sheet, setSheet] = useState<StadiumWork | 'training' | 'pitch' | 'facilities' | 'campaign' | null>(null);
  const [menu, setMenu] = useState<'stadium' | 'commercial' | null>(null);
  const m = club.manager;
  const facilityQuotes = getFacilityQuotes(game);
  const facilityLevels = FACILITY_KINDS.reduce((n, k) => n + facilityOf(club, k).level, 0);
  const facilityMax = facilityQuotes.reduce((n, q) => n + q.levels, 0);
  const facilityBusy = facilityQuotes.some((q) => q.building !== null);
  const facilityOpen = facilityQuotes.filter((q) => q.level < q.levels);
  const facilityNext = facilityOpen.length > 0 ? Math.min(...facilityOpen.map((q) => q.cost)) : null;
  const courseBusy = m.course !== undefined;
  const courseDone = courseBlocker(game) !== null;
  const tile = (kind: StadiumWork) => {
    const q = worksQuote(club, kind);
    const busy = s.works.find((w) => w.kind === kind);
    const status = busy ? `En obra · faltan ${busy.weeksLeft} sem.` : q.available ? `Mejorar · ${fmtMoney(q.cost)}` : 'Al máximo';
    return (
      <Tile
        key={kind}
        title={WORK_LABEL[kind]}
        value={currentValue(club, kind)}
        status={status}
        tone={busy ? 'busy' : q.available ? undefined : 'max'}
        disabled={Boolean(busy) || !q.available}
        onClick={() => setSheet(kind)}
      />
    );
  };
  const workSub = (kind: StadiumWork): string => {
    const busy = s.works.find((w) => w.kind === kind);
    if (kind === 'capacity') {
      const temp = s.tempSeats ?? 0;
      if (busy) return `${currentValue(club, kind)} · en obra, faltan ${busy.weeksLeft} sem.${busy.closed ? ` · ${fmtInt(busy.closed)} cerradas` : ''}`;
      return temp > 0 ? `${currentValue(club, kind)} · tribuna temporal +${fmtInt(temp)}` : `${currentValue(club, kind)} · ampliar tribunas`;
    }
    if (busy) return `${currentValue(club, kind)} · en obra, faltan ${busy.weeksLeft} sem.`;
    const q = worksQuote(club, kind);
    return q.available ? `${currentValue(club, kind)} · mejorar por ${fmtMoney(q.cost)}` : `${currentValue(club, kind)} · al máximo`;
  };
  return (
    <Screen title="Estadio y obras" onBack={onBack} backLabel="Club" right={<span className="shrink-0 text-xs font-semibold tabular-nums text-mute">Nivel {level}/6</span>}>
      <section className="surface relative h-[136px] animate-enter overflow-hidden rounded-2xl">
        <StadiumVisual level={level} primary={club.primary} facilities={facilityLevelsOf(club)} fit="slice" framed={false} pad={12} className="absolute inset-0 h-full" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg/95 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-baseline justify-between gap-2 px-3 pb-2 text-xs">
          <span className="min-w-0 truncate font-semibold text-ink">{STADIUM_LEVEL_LABELS[level]}</span>
          <span className="shrink-0 tabular-nums text-mute">estándar {fmtInt(std)}</span>
        </div>
      </section>
      <div className="stagger mt-2.5 grid grid-cols-2 gap-2">
        <Tile
          title="Estadio"
          value={fmtInt(s.capacity)}
          status={s.works.some((w) => w.kind === 'capacity') ? 'Tribunas en obra' : `Césped ${Math.round(pitchOf(club) * 100)} %`}
          tone={s.works.some((w) => w.kind === 'capacity') ? 'busy' : undefined}
          onClick={() => setMenu('stadium')}
        />
        <Tile
          title="Comercial"
          value={currentValue(club, 'comfort')}
          status={s.works.some((w) => w.kind === 'comfort' || w.kind === 'catering' || w.kind === 'shop') ? 'Obra en curso' : `Gastro ${venueOf(club, 'catering').level} · tienda ${venueOf(club, 'shop').level}`}
          tone={s.works.some((w) => w.kind === 'comfort' || w.kind === 'catering' || w.kind === 'shop') ? 'busy' : undefined}
          onClick={() => setMenu('commercial')}
        />
        {tile('academy')}
        <Tile
          title="Entrenamiento"
          value={`${Math.round((m.C / 99) * 100)} %`}
          status={courseBusy ? `Curso · faltan ${m.course?.weeksLeft ?? 0} sem.` : courseDone ? (m.interim ? 'Sin DT titular' : 'Curso hecho') : `Curso · ${fmtMoney(courseCost(club))}`}
          tone={courseBusy ? 'busy' : courseDone ? 'max' : undefined}
          disabled={courseDone}
          onClick={() => setSheet('training')}
        />
      </div>
      <div className="mt-2 grid">
        <Tile
          title="Instalaciones"
          value={`${facilityLevels}/${facilityMax}`}
          status={facilityBusy ? 'Obra en curso' : facilityNext !== null ? `Mejorar · desde ${fmtMoney(facilityNext)}` : 'Todo al máximo'}
          tone={facilityBusy ? 'busy' : facilityNext === null ? 'max' : undefined}
          onClick={() => setSheet('facilities')}
        />
      </div>
      <div className="mt-2.5 flex min-w-0 items-baseline justify-between gap-2 rounded-xl border border-line/70 bg-bg/40 px-3 py-2 text-xs text-mute">
        <span>Infraestructura y staff</span>
        <span className="font-semibold tabular-nums text-ink">{fmtWeekly(infraWeekly(club))}</span>
      </div>
      <Sheet open={menu === 'stadium' && sheet === null} onClose={() => setMenu(null)} title="Estadio">
        <div className="stagger grid gap-2">
          <JumpRow title="Tribunas" sub={workSub('capacity')} onClick={() => setSheet('capacity')} />
          <JumpRow
            title="Césped"
            sub={`${Math.round(pitchOf(club) * 100)} % · cuidado ${PITCH_CARE_NAMES[pitchCareOf(club)]}`}
            tone={pitchOf(club) < PITCH.start - 0.15 ? 'warn' : undefined}
            onClick={() => setSheet('pitch')}
          />
        </div>
      </Sheet>
      <Sheet open={menu === 'commercial' && sheet === null} onClose={() => setMenu(null)} title="Comercial y palcos">
        <div className="stagger grid gap-2">
          <JumpRow title="Comodidad y palcos" sub={workSub('comfort')} onClick={() => setSheet('comfort')} />
          <JumpRow title="Gastronomía" sub={workSub('catering')} onClick={() => setSheet('catering')} />
          <JumpRow title="Tienda" sub={workSub('shop')} onClick={() => setSheet('shop')} />
          <JumpRow title="Campaña en la ciudad" sub={campaignRowSub(game)} onClick={() => setSheet('campaign')} />
        </div>
      </Sheet>
      {sheet === 'facilities' && <FacilitiesScreen game={game} act={act} say={say} onBack={() => setSheet(null)} />}
      {sheet === 'campaign' && <CampaignScreen game={game} act={act} say={say} onBack={() => setSheet(null)} />}
      {sheet === 'capacity' && <ExpansionScreen game={game} act={act} say={say} onBack={() => setSheet(null)} />}
      <WorksSheet
        kind={sheet === 'comfort' || sheet === 'academy' ? sheet : null}
        onClose={() => setSheet(null)}
        game={game}
        act={act}
        say={say}
      />
      <VenueSheet kind={sheet === 'catering' || sheet === 'shop' ? sheet : null} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <PitchSheet open={sheet === 'pitch'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <CourseSheet open={sheet === 'training'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
    </Screen>
  );
}
