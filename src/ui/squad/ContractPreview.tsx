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
 * Cabecera de la renovación: lo que cobra hoy, el margen salarial semanal y lo que pide (cualitativo: el sueldo exacto
 * de cada plazo ya está en las filas de abajo, una sola vez).
 */
export function RenewalAsk({ game, playerId, past = false, wrap = false, tight = false }: { game: Game; playerId: number; past?: boolean; /** Segunda línea en hasta 2 renglones (flujo de Pendientes). */ wrap?: boolean; /** Modo compacto: letra de 11 px y las dos líneas bajan de renglón en vez de cortarse. */ tight?: boolean }) {
  const prev = getRenewalOptions(game, playerId);
  const club = game.clubs[game.userId];
  if (!prev || !club) return null;
  const want = prev.ask > prev.currentWage * 1.005 ? 'Pide una suba' : prev.ask < prev.currentWage * 0.995 ? 'Aceptaría cobrar menos' : 'Pide seguir con el mismo sueldo';
  const room = wageRoom(club);
  return (
    <div className={`min-w-0 ${tight ? 'text-[11px] leading-[1.25]' : 'text-xs'}`}>
      <p className={`${tight ? '' : 'truncate'} tabular-nums text-mute`}>
        {past ? 'Cobraba' : 'Cobra hoy'} <b className="text-ink">{fmtExactWeekly(prev.currentWage)}</b> · margen{' '}
        <b className={room < 0 ? 'text-bad' : 'text-ink'}>{fmtExactWeekly(room)}</b>
      </p>
      <p className={`${tight ? 'line-clamp-3' : wrap ? 'line-clamp-2' : 'truncate'} tabular-nums text-mute`}>
        <b className="text-ink">{want}</b>
        {isStarter(game, playerId) ? ' · titular' : ''}
      </p>
    </div>
  );
}

/** Lado derecho de una fila: diferencia semanal con signo y, debajo, la etiqueta de respuesta. */
function OptionRowEnd({ o }: { o: RenewalOptionView }) {
  if (o.id === 'release')
    return <span className="shrink-0 text-xs text-mute">libera su sueldo</span>;
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5">
      <span className="text-sm font-bold leading-none tabular-nums text-ink">{signedWeekly(o.weeklyDelta)}</span>
      <Pill tone={RESPONSE_TONE[o.response]}>{o.response}</Pill>
    </span>
  );
}

/** Detalle del elegido: años y sueldo, margen que queda, compromiso total y efecto en la moral como etiquetas. */
function OptionDetail({ game, playerId, o }: { game: Game; playerId: number; o: RenewalOptionView }) {
  if (o.id === 'release') {
    const warn = getIdolExitWarning(game, playerId);
    return (
      <div className="space-y-0.5">
        <p className="line-clamp-2 text-xs leading-[1.3] text-mute">{qualitative(o.consequence)}</p>
        {warn && <p className="line-clamp-2 text-xs font-semibold leading-[1.3] text-warn">{warn}</p>}
      </div>
    );
  }
  const club = game.clubs[game.userId];
  const p = club?.squad.find((x) => x.id === playerId) ?? game.closing?.expired.find((x) => x.id === playerId);
  const clause = club && p && isNewRenewalOption(o.id) ? newRenewalTerms(club, p, o.id).clause : null;
  const left = marginAfter(game, playerId, o.wage);
  return (
    <div className="space-y-0.5 text-xs leading-[1.3] tabular-nums">
      <p className="text-mute">
        <b className="text-ink">{o.years === 1 ? '1 año' : `${o.years} años`}</b> a <b className="text-ink">{fmtExactWeekly(o.wage)}</b> · margen{' '}
        <span className={left < 0 ? 'font-semibold text-bad' : 'font-semibold text-ink'}>{fmtExact(left)}</span>
      </p>
      <p className="text-mute">
        Total del contrato <b className="text-ink">{fmtExact(o.total)}</b>
        {clause != null ? ` · cláusula ${fmtExact(clause)}` : ''}
      </p>
      <p className="flex flex-wrap gap-1 pt-0.5">
        <Pill tone={o.moraleDelta < 0 ? 'warn' : 'neutral'}>{o.moraleDelta < 0 ? 'Moral: baja' : 'Moral: sin cambios'}</Pill>
        {o.response === 'Lo duda' && <Pill tone="warn">Resultado al azar</Pill>}
        {o.response === 'Rechaza' && <Pill tone="bad">Se va libre</Pill>}
      </p>
    </div>
  );
}

/**
 * Las 5 opciones de renovación (`getRenewalOptions`) como lista compacta: fila con rótulo, diferencia semanal con signo
 * y la etiqueta de respuesta; detalle del elegido debajo. Solo marca (anillo lima): confirmar es el botón fijo de
 * quien la usa. Con una decisión pendiente, solo se pueden elegir sus opciones; sin ella (cierre, ficha) todas.
 * Partidas viejas (opciones `renew`, `renewCut`…): lista simple con las opciones y consecuencias de la decisión.
 */
export function RenewalOptions({
  game,
  playerId,
  renewal,
  selected,
  onSelect,
  blockRenew,
}: {
  game: Game;
  playerId: number;
  renewal: Decision | null;
  selected: string | null;
  onSelect: (id: string) => void;
  /** Plantel en el máximo técnico: solo se puede dejar libre. */
  blockRenew?: boolean;
}) {
  if (renewal && !renewal.options.some((o) => isNewRenewalOption(o.id)) && renewal.options.length > 0) {
    const legacy: CompactItem[] = renewal.options.map((o) => ({
      id: o.id,
      row: <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-ink">{o.label}</span>,
      detail: <p className="line-clamp-3 text-xs leading-[1.3] text-mute">{qualitative(o.consequence)}</p>,
    }));
    return <CompactList items={legacy} selected={selected} onSelect={onSelect} />;
  }
  const prev = getRenewalOptions(game, playerId);
  if (!prev) return null;
  const allowed = renewal ? new Set(renewal.options.map((o) => o.id)) : null;
  const items: CompactItem[] = prev.options.map((o) => ({
    id: o.id,
    disabled: (allowed !== null && !allowed.has(o.id)) || (!!blockRenew && o.id !== 'release'),
    row: (
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-ink">{o.label}</span>
        <OptionRowEnd o={o} />
      </span>
    ),
    detail: <OptionDetail game={game} playerId={playerId} o={o} />,
  }));
  return <CompactList items={items} selected={selected} onSelect={onSelect} />;
}

/** Rótulo del botón fijo de una renovación: «Elegí una opción» sin elección y «Confirmar · {opción}» con ella. */
export function renewalDockLabel(game: Game, playerId: number, picked: string | null, renewal?: Decision | null): string {
  if (!picked) return 'Elegí una opción';
  const label = getRenewalOptions(game, playerId)?.options.find((o) => o.id === picked)?.label ?? renewal?.options.find((o) => o.id === picked)?.label ?? picked;
  return `Confirmar · ${label}`;
}

/** Nota corta de cuándo se abre la renovación (para la ficha cuando no hay decisión pendiente). */
export function renewalNote(years: number): string {
  return years > 1
    ? `Informativo: la renovación se abre en su último año de contrato, desde la semana ${CALENDAR.renewalFrom}, o en el cierre.`
    : `Informativo: la renovación se abre desde la semana ${CALENDAR.renewalFrom} o en el cierre de temporada.`;
}
