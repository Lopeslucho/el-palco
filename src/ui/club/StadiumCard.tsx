import { useMemo, useState } from 'react';
import {
  APPROVAL,
  ECONOMY,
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
import { STADIUM_LEVEL_LABELS, StadiumVisual, stadiumLevelFor } from '../StadiumVisual';
import { Btn, Card, Sheet, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { CourseSheet } from './CourseSheet';
import { Badge, CashAfter, KV, fmtInt } from './parts';

const WORK_LABEL: Record<WorkKind, string> = { capacity: 'Tribunas', comfort: 'Comodidad y palcos', academy: 'Cantera' };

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
      {dry && !dry.ok && <p className="mb-3 text-sm text-[#F59E0B]">{dry.message}</p>}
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
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[88px] min-w-0 flex-col justify-between rounded-lg border border-[#2C2C2E] bg-[#121212] p-2 text-left disabled:opacity-60"
    >
      <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{title}</span>
      <span className="block truncate font-display text-lg font-bold leading-tight tabular-nums text-[#F5F5F7]">{value}</span>
      <span className={`block truncate text-xs font-semibold tabular-nums ${tone === 'busy' ? 'text-[#38BDF8]' : tone === 'max' ? 'text-[#A1A1AA]' : 'text-[#10B981]'}`}>{status}</span>
    </button>
  );
}

/** Estadio evolutivo (6 etapas) y grilla de infraestructura 2×2 con obras y curso del DT. */
export function StadiumCard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const s = club.stadium;
  const std = stdCapacity(club.tier);
  const level = stadiumLevelFor(s.capacity, std, s.comfort);
  const [sheet, setSheet] = useState<WorkKind | 'training' | null>(null);
  const m = club.manager;
  const courseDone = m.lastCourseSeason === game.season;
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
    <Card title="Estadio" right={<span className="shrink-0 text-xs font-semibold tabular-nums text-[#A1A1AA]">Nivel {level}/6</span>}>
      <div className="overflow-hidden rounded-lg">
        <StadiumVisual level={level} primary={club.primary} />
      </div>
      <div className="mt-1 flex min-w-0 items-baseline justify-between gap-2 text-xs text-[#A1A1AA]">
        <span className="min-w-0 truncate">{STADIUM_LEVEL_LABELS[level]}</span>
        <span className="shrink-0 tabular-nums">estándar {fmtInt(std)}</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {tile('capacity')}
        {tile('comfort')}
        {tile('academy')}
        <Tile
          title="Entrenamiento"
          value={`${Math.round((m.C / 99) * 100)} %`}
          status={courseDone ? 'Curso hecho' : `Curso · ${fmtMoney(courseCost(club))}`}
          tone={courseDone ? 'max' : undefined}
          disabled={courseDone}
          onClick={() => setSheet('training')}
        />
      </div>
      <p className="mt-2 text-xs text-[#A1A1AA]">
        Infraestructura y staff: <span className="tabular-nums text-[#F5F5F7]">{fmtWeekly(infraWeekly(club))}</span>. Entrenamiento: eficiencia según el coaching del DT; se mejora con el
        curso.
      </p>
      <WorksSheet kind={sheet === 'training' ? null : sheet} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <CourseSheet open={sheet === 'training'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
    </Card>
  );
}
