import {
  CALENDAR,
  getIdolExitWarning,
  getRenewalOptions,
  isNewRenewalOption,
  newRenewalTerms,
  plannedXI,
  userClub,
  wageRoom,
  type Decision,
  type Game,
  type RenewalOptionView,
  type RenewalResponse,
} from '../../engine';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { Pill } from '../kit';
import { CompactList, qualitative, type CompactItem } from '../decisions/DecisionCard';

const RESPONSE_TONE: Record<RenewalResponse, 'good' | 'warn' | 'bad'> = { Acepta: 'good', 'Lo duda': 'warn', Rechaza: 'bad' };

/** Diferencia semanal con signo frente a lo que cobra hoy («+£1.200/sem»; sin cambio: «Mismo sueldo»). */
function signedWeekly(n: number): string {
  return n === 0 ? 'Mismo sueldo' : `${n > 0 ? '+' : '−'}${fmtExactWeekly(Math.abs(n))}`;
}

/**
 * Margen salarial semanal que queda si firma con ese sueldo. Si el jugador sigue en el plantel solo cuenta la diferencia;
 * si ya salió (vencido en el cierre), su sueldo entero vuelve a la masa.
 */
export function marginAfter(game: Game, playerId: number, wage: number): number {
  const club = game.clubs[game.userId];
  if (!club) return 0;
  const inSquad = club.squad.find((x) => x.id === playerId);
  return wageRoom(club) - (inSquad ? wage - inSquad.wage : wage);
}

/** ¿Es titular en el XI planificado? (los vencidos del cierre ya no están en el plantel: no.) */
export function isStarter(game: Game, playerId: number): boolean {
  return plannedXI(userClub(game)).some((x) => x.player?.id === playerId);
}

/**
 * Cabecera de la renovación con montos exactos: lo que cobra hoy, el margen salarial semanal de hoy y la cláusula.
 * El pedido del jugador queda como etiqueta: su sueldo exacto ya es la primera oferta de abajo.
 */
export function RenewalAsk({ game, playerId, past = false, wrap = false, tight = false }: { game: Game; playerId: number; past?: boolean; /** Segunda línea en hasta 2 renglones (flujo de Pendientes). */ wrap?: boolean; /** Modo compacto: letra de 11 px y las dos líneas bajan de renglón en vez de cortarse. */ tight?: boolean }) {
  const prev = getContractNegotiationPreview(game, playerId);
  const club = game.clubs[game.userId];
  if (!prev || !club) return null;
  const want = prev.ask > prev.currentWage * 1.005 ? 'Pide una suba' : prev.ask < prev.currentWage * 0.995 ? 'Aceptaría cobrar menos' : 'Pide seguir con el mismo sueldo';
  const room = wageRoom(club);
  const o = prev.options[0];
  return (
    <div className={`min-w-0 ${tight ? 'text-[11px] leading-[1.25]' : 'text-xs'}`}>
      <p className={`${tight ? '' : 'truncate'} tabular-nums text-mute`}>
        {past ? 'Cobraba' : 'Cobra hoy'} <b className="text-ink">{fmtExactWeekly(prev.currentWage)}</b> · margen{' '}
        <b className={room < 0 ? 'text-bad' : 'text-ink'}>{fmtExactWeekly(room)}</b>
      </p>
      <p className={`${tight ? 'line-clamp-3' : wrap ? 'line-clamp-2' : 'truncate'} tabular-nums text-mute`}>
        <b className="text-ink">{want}</b>
        {prev.starter ? ' · titular' : ''}
        {o ? ` · ${o.yearsMin === o.yearsMax ? o.yearsMin : `${o.yearsMin}–${o.yearsMax}`} años` : ''}
        {o?.clause != null ? ` · cláusula ${fmtExact(o.clause)}` : ''}
      </p>
    </div>
  );
}

/** Línea exacta de una oferta: sueldo nuevo, diferencia con el actual y margen que queda. */
export function OfferMoney({ game, playerId, wage, weeklyDelta, wrap }: { game: Game; playerId: number; wage: number; weeklyDelta: number; /** En el detalle compacto la línea baja de renglón en vez de cortarse. */ wrap?: boolean }) {
  const line = wrap ? 'block text-xs tabular-nums text-mute' : 'block truncate text-xs tabular-nums text-mute';
  const left = marginAfter(game, playerId, wage);
  const club = game.clubs[game.userId];
  const same = weeklyDelta === 0 && !!club?.squad.some((x) => x.id === playerId);
  if (same) {
    // Mismo sueldo que hoy: no se repiten las cifras de la cabecera.
    return <span className={line}>→ mismo sueldo · £0 · margen sin cambios</span>;
  }
  return (
    <span className={line}>
      → <b className="text-ink">{fmtExactWeekly(wage)}</b> · {delta(weeklyDelta)} · margen <span className={left < 0 ? 'text-bad' : 'text-ink'}>{fmtExact(left)}</span>
    </span>
  );
}

/** Sueldo exacto si se activa la rebaja por descenso (solo en la oferta con esa cláusula). */
export function cutLine(wage: number): string {
  return `Si descendemos: ${fmtExactWeekly(Math.round(wage * (1 - PLAYERS.relegationCut)))} (−${Math.round(PLAYERS.relegationCut * 100)} %)`;
}

/**
 * Caja de cada opción: la misma que las demás tarjetas de decisión (OptionButton: superficie con borde de línea,
 * 12 px de radio y 14 px de margen lateral). La renovación principal lleva el filete verde de «Aprobar»/«Aceptar».
 */
const OPTION_BOX = 'surface block min-h-[48px] w-full min-w-0 rounded-xl px-3.5 py-1.5 text-left';

/**
 * Ofertas de renovación con su sueldo semanal exacto (getContractNegotiationPreview) y la respuesta del jugador como etiqueta.
 * Con una decisión de renovación pendiente, cada fila es un botón de ≥48 px que la resuelve; si no, es informativa.
 */
export function RenewalOptions({
  game,
  playerId,
  renewal,
  act,
  say,
  onDone,
  selected,
  onSelect,
}: {
  game: Game;
  playerId: number;
  renewal: Decision | null;
  act: Act;
  say: Say;
  onDone?: () => void;
  /** Flujo de Pendientes: las filas solo se marcan (anillo lima) y la confirmación va en el botón fijo. */
  selected?: string | null;
  onSelect?: (id: string) => void;
}) {
  const prev = getContractNegotiationPreview(game, playerId);
  if (!prev) return null;
  const actionable = new Set(renewal?.options.map((o) => o.id) ?? []);
  const resolve = (option: string) => {
    if (!renewal) return;
    resolveWith(act, say, renewal.id, option);
    onDone?.();
  };
  const release = renewal?.options.find((o) => o.id === 'release');
  const player = game.clubs[game.userId]?.squad.find((x) => x.id === playerId);
  // Cuatro o cinco filas (renovaciones con más años): modo compacto, la fila lleva la respuesta y el detalle va debajo.
  if (onSelect && prev.options.length + (release ? 1 : 0) >= COMPACT_FROM) {
    const items: CompactItem[] = prev.options.map((o) => ({
      id: o.id,
      disabled: !actionable.has(o.id),
      tone: o.id === 'renew' ? 'border-ok/50' : '',
      row: (
        <span className="flex min-w-0 items-center justify-between gap-2">
          <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-ink">{o.label}</span>
          <Pill tone={RESPONSE_TONE[o.response]}>{o.response}</Pill>
        </span>
      ),
      detail: (
        <>
          <OfferMoney game={game} playerId={playerId} wage={o.wage} weeklyDelta={o.weeklyDelta} wrap />
          {o.id === 'renewCut' && <span className="block text-xs tabular-nums text-warn">{cutLine(o.wage)}</span>}
          <span className="block text-xs text-mute">
            Ánimo: <span className="font-semibold text-ink">{o.mood}</span>
            {o.response === 'Lo duda' && ' · resultado al azar'}
          </span>
        </>
      ),
    }));
    if (release)
      items.push({
        id: 'release',
        row: (
          <span className="flex min-w-0 items-center justify-between gap-2">
            <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-ink">{release.label}</span>
            {player && <span className="shrink-0 text-xs text-mute">libera su sueldo</span>}
          </span>
        ),
        detail: <span className="block text-xs text-mute">{qualitative(release.consequence)}</span>,
      });
    return <CompactList items={items} selected={selected ?? null} onSelect={onSelect} />;
  }
  return (
    <div className="space-y-1.5">
      {prev.options.map((o) => {
        const can = actionable.has(o.id);
        const body = (
          <>
            <span className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold text-ink">{o.label}</span>
              <span className="flex shrink-0 gap-1">
                <Pill tone={RESPONSE_TONE[o.response]}>{o.response}</Pill>
                <Pill tone={MOOD_TONE[o.mood]}>{o.mood}</Pill>
              </span>
            </span>
            <OfferMoney game={game} playerId={playerId} wage={o.wage} weeklyDelta={o.weeklyDelta} />
            {o.id === 'renewCut' && <span className="block truncate text-[11px] tabular-nums text-warn">{cutLine(o.wage)}</span>}
          </>
        );
        if (can && onSelect)
          return (
            <SelectRow key={o.id} selected={selected === o.id} onSelect={() => onSelect(o.id)} tone={o.id === 'renew' ? 'border-ok/50' : ''}>
              {body}
            </SelectRow>
          );
        return can ? (
          <button
            key={o.id}
            type="button"
            onClick={() => resolve(o.id)}
            className={`${OPTION_BOX} active:bg-raised ${o.id === 'renew' ? 'border-ok/50' : ''}`}
          >
            {body}
          </button>
        ) : (
          <div key={o.id} className={OPTION_BOX}>
            {body}
          </div>
        );
      })}
      {release &&
        (() => {
          const inner = (
            <>
              <span className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="truncate text-sm font-semibold text-ink">{release.label}</span>
                {player && <span className="shrink-0 text-xs text-mute">libera su sueldo</span>}
              </span>
              <span className="block truncate text-xs text-mute">{qualitative(release.consequence)}</span>
            </>
          );
          return onSelect ? (
            <SelectRow selected={selected === 'release'} onSelect={() => onSelect('release')}>
              {inner}
            </SelectRow>
          ) : (
            <button type="button" onClick={() => resolve('release')} className={`${OPTION_BOX} active:bg-raised`}>
              {inner}
            </button>
          );
        })()}
    </div>
  );
}

/** Nota corta de cuándo se abre la renovación (para la ficha cuando no hay decisión pendiente). */
export function renewalNote(years: number): string {
  return years > 1
    ? `Informativo: la renovación se abre en su último año de contrato, desde la semana ${CALENDAR.renewalFrom}, o en el cierre.`
    : `Informativo: la renovación se abre desde la semana ${CALENDAR.renewalFrom} o en el cierre de temporada.`;
}
