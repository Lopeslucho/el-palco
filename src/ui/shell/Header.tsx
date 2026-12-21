import type { ReactNode } from 'react';
import { CALENDAR, TIERS, approvalBand, fmtMoney, getSolvencyForecast, positionOf, standings, userClub, type ApprovalBandName, type Game } from '../../engine';
import { HEADER_H, tint } from '../kit';
import { Crest } from '../Crest';

/** Color del punto de aprobación por banda (semáforos de la paleta). */
const BAND_DOT: Record<ApprovalBandName, string> = {
  Euforia: 'bg-ok',
  Estable: 'bg-info',
  Crisis: 'bg-warn',
  Boicot: 'bg-bad',
};

function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

const ICON_BTN = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-mute active:bg-white/10 active:text-ink';

/** Una celda de la barra: valor arriba (protagonista), rótulo abajo en tono bajo. */
function Cell({
  children,
  sub,
  subClass = 'text-mute',
  label,
  tight,
  lead,
  grow = 'flex-1',
}: {
  children: ReactNode;
  sub: string;
  subClass?: string;
  label: string;
  tight?: boolean;
  lead?: boolean;
  /** Peso de la celda en el ancho de la barra (la caja necesita más lugar que la aprobación). */
  grow?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex min-w-0 ${grow} flex-col justify-center ${lead ? '' : 'border-l border-white/[0.07] pl-2'}`}>
      <div className="truncate font-display text-[17px] font-bold narrow:text-[15px] leading-[1.05] tracking-wide narrow:tracking-normal tabular-nums">{children}</div>
      <div className={`truncate text-[9.5px] font-semibold uppercase leading-tight tabular-nums ${tight ? 'tracking-normal' : 'tracking-[0.1em] narrow:tracking-[0.04em]'} ${subClass}`}>{sub}</div>
    </div>
  );
}

/**
 * Barra superior fija de 48 px (+ zona segura), ultra limpia: división y puesto con la semana, caja (ámbar en negativo,
 * rojo pulsante en alerta de administración), aprobación con su banda y Ajustes. Las Noticias viven en Club.
 */
export function Header({ game, onSettings }: { game: Game; onSettings: () => void }) {
  const club = userClub(game);
  const tier = TIERS[club.tier];
  const played = standings(game, club.tier).some((r) => r.p > 0);
  // Tras el cambio de división (cierre), el club todavía no figura en la tabla nueva: sin puesto, «—».
  const rank = played ? positionOf(game, club.id) : 0;
  const pos = rank > 0 ? `${rank}°` : '—';
  const band = approvalBand(club.approval);
  const admin = game.gameOver ? null : club.adminWeeksLeft;
  const approval = Math.round(club.approval);
  // Aviso previo de quiebra: ámbar con aviso amarillo, rojo con aviso rojo; la alerta de administración sigue pulsando.
  const level = game.gameOver ? 'ok' : getSolvencyForecast(game).level;
  const cashClass =
    admin !== null ? 'animate-pulse text-bad' : level === 'rojo' ? 'rounded bg-bad/15 px-1 text-bad' : level === 'amarillo' ? 'rounded bg-warn/15 px-1 text-warn' : club.balance < 0 ? 'text-warn' : 'text-ink';

  return (
    <header
      className="z-30 shrink-0 bg-bg pt-[env(safe-area-inset-top)] text-ink"
      style={{ backgroundImage: `linear-gradient(180deg, ${tint(club.primary, 0.22)}, ${tint(club.primary, 0.08)})` }}
    >
      <div className="relative flex items-center gap-2 pl-2.5 pr-1 narrow:gap-1.5 narrow:pl-2" style={{ height: HEADER_H }}>
        <span className="shrink-0 drop-shadow-md">
          <Crest crest={club.crest} size={28} />
        </span>
        <Cell lead grow="shrink-0" label={`${tier.name}, puesto ${pos}, semana ${game.week} de ${CALENDAR.weeks}`} sub={`Sem ${game.week}/${CALENDAR.weeks}`}>
          {tier.code} · {pos}
        </Cell>
        <Cell
          label={admin !== null ? `Caja ${fmtMoney(club.balance)}, alerta de administración: ${admin} semanas` : `Caja ${fmtMoney(club.balance)}${level === 'rojo' ? ', riesgo de quiebra' : level === 'amarillo' ? ', aviso de caja' : ''}`}
          sub={admin !== null ? `Alerta ${admin} sem` : level === 'rojo' ? 'Riesgo' : level === 'amarillo' ? 'Aviso' : 'Caja'}
          subClass={admin !== null ? 'animate-pulse text-bad' : level === 'rojo' ? 'text-bad' : level === 'amarillo' ? 'text-warn' : undefined}
          tight={admin !== null}
          grow="flex-1"
        >
          <span className={cashClass}>{fmtMoney(club.balance)}</span>
        </Cell>
        <Cell label={`Aprobación ${approval} %, ${band.name}`} sub={band.name} grow="shrink-0">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${BAND_DOT[band.name]}`} />
            <span className="truncate">{approval}%</span>
          </span>
        </Cell>
        <button type="button" className={ICON_BTN} onClick={onSettings} aria-label="Ajustes">
          <GearIcon />
        </button>
        {/* Filete con los colores del club: firma de transmisión deportiva. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
          style={{ backgroundImage: `linear-gradient(90deg, ${tint(club.primary, 0.9)}, ${tint(club.secondary, 0.5)} 45%, var(--color-line) 80%)` }}
        />
      </div>
    </header>
  );
}
