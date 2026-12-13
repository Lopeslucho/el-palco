import { useMemo, useState } from 'react';
import {
  APPROVAL,
  ECONOMY,
  courseBlocker,
  courseCost,
  fmtMoney,
  fmtWeekly,
  infraWeekly,
  startWorks,
  stdCapacity,
  userClub,
  worksQuote,
  type Club,
  type Game,
  type WorkKind,
  type WorksQuote,
} from '../../engine';
import { STADIUM_LEVEL_LABELS, StadiumVisual, stadiumLevelFor, type StadiumLevel } from '../StadiumVisual';
import { Btn, Screen, Sheet, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { CourseSheet } from './CourseSheet';
import { Badge, CashAfter, KV, fmtInt } from './parts';

const WORK_LABEL: Record<WorkKind, string> = { capacity: 'Tribunas', comfort: 'Comodidad y palcos', academy: 'Cantera', catering: 'Gastronomía', shop: 'Tienda' };

/** Club con la mejora cotizada ya aplicada (WorksQuote.amount: lugares, fracción de comodidad o niveles de cantera). */
function withWork(club: Club, q: WorksQuote): Club {
  const s = club.stadium;
  const stadium =
    q.kind === 'capacity'
      ? { ...s, capacity: s.capacity + q.amount }
      : q.kind === 'comfort'
        ? { ...s, comfort: Math.min(1, s.comfort + q.amount) }
        : { ...s, academy: s.academy + q.amount };
  return { ...club, stadium };
}

function currentValue(club: Club, kind: WorkKind): string {
  const s = club.stadium;
  if (kind === 'capacity') return `${fmtInt(s.capacity)} lugares`;
  if (kind === 'comfort') return `${Math.round(s.comfort * 100)} %`;
  return `nivel ${s.academy}/${ECONOMY.works.academy.max}`;
}

function WorksSheet({ kind, onClose, game, act, say }: { kind: WorkKind | null; onClose: () => void; game: Game; act: Act; say: Say }) {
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
          Iniciar · <span className="whitespace-nowrap">{fmtMoney(q.cost)}</span>
        </Btn>
      </div>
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
  const [sheet, setSheet] = useState<WorkKind | 'training' | null>(null);
  const m = club.manager;
  const courseBusy = m.course !== undefined;
  const courseDone = courseBlocker(game) !== null;
  const tile = (kind: WorkKind) => {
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
  return (
    <Screen title="Estadio y obras" onBack={onBack} backLabel="Club" right={<span className="shrink-0 text-xs font-semibold tabular-nums text-mute">Nivel {level}/6</span>}>
      <section className="surface relative h-[136px] animate-enter overflow-hidden rounded-2xl">
        <StadiumVisual level={level} primary={club.primary} fit="slice" framed={false} pad={12} className="absolute inset-0 h-full" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg/95 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-baseline justify-between gap-2 px-3 pb-2 text-xs">
          <span className="min-w-0 truncate font-semibold text-ink">{STADIUM_LEVEL_LABELS[level]}</span>
          <span className="shrink-0 tabular-nums text-mute">estándar {fmtInt(std)}</span>
        </div>
      </section>
      <div className="stagger mt-2.5 grid grid-cols-2 gap-2">
        {tile('capacity')}
        {tile('comfort')}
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
      <div className="mt-2.5 flex min-w-0 items-baseline justify-between gap-2 rounded-xl border border-line/70 bg-bg/40 px-3 py-2 text-xs text-mute">
        <span>Infraestructura y staff</span>
        <span className="font-semibold tabular-nums text-ink">{fmtWeekly(infraWeekly(club))}</span>
      </div>
      <WorksSheet kind={sheet === 'training' ? null : sheet} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <CourseSheet open={sheet === 'training'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
    </Screen>
  );
}
