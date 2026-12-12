import type { ReactNode } from 'react';
import { CALENDAR, TIERS, approvalBand, fmtMoney, positionOf, standings, userClub, type ApprovalBandName, type Game } from '../../engine';
import { tint } from '../kit';

/** Color del punto de aprobación por banda (semáforos de la paleta). */
const BAND_DOT: Record<ApprovalBandName, string> = {
  Euforia: 'bg-[#10B981]',
  Estable: 'bg-[#38BDF8]',
  Crisis: 'bg-[#F59E0B]',
  Boicot: 'bg-[#EF4444]',
};

function BellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

const ICON_BTN = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#F5F5F7] active:bg-white/10';
/** Alto exacto de la barra (sin la zona segura). */
const BAR_H = 52;

/** Una celda de la barra: valor arriba, rótulo abajo. */
function Cell({ children, sub, subClass = 'text-[#A1A1AA]', label, tight }: { children: ReactNode; sub: string; subClass?: string; label: string; tight?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-1 flex-col justify-center">
      <div className="truncate font-display text-[15px] font-bold leading-tight tabular-nums">{children}</div>
      <div className={`truncate text-[10px] font-semibold uppercase leading-tight tabular-nums ${tight ? 'tracking-normal' : 'tracking-wide'} ${subClass}`}>{sub}</div>
    </div>
  );
}

/**
 * Barra superior fija de 52 px (+ zona segura): división y puesto con la semana, caja (alerta de administración),
 * aprobación con su banda, campana de noticias y ajustes. Deja en el flujo un separador del mismo alto.
 */
export function Header({ game, unread, onBell, onSettings }: { game: Game; unread: number; onBell: () => void; onSettings: () => void }) {
  const club = userClub(game);
  const tier = TIERS[club.tier];
  const played = standings(game, club.tier).some((r) => r.p > 0);
  const pos = played ? `${positionOf(game, club.id)}°` : '—';
  const band = approvalBand(club.approval);
  const admin = game.gameOver ? null : club.adminWeeksLeft;
  const approval = Math.round(club.approval);
  const badge = unread > 99 ? '99+' : String(unread);
  const cashClass = admin !== null ? 'animate-pulse text-[#EF4444]' : club.balance < 0 ? 'text-[#F59E0B]' : 'text-[#F5F5F7]';

  return (
    <>
      <div aria-hidden className="shrink-0" style={{ height: `calc(${BAR_H}px + env(safe-area-inset-top))` }} />
      <header
        className="fixed left-1/2 top-0 z-30 w-full max-w-[480px] -translate-x-1/2 pt-[env(safe-area-inset-top)] text-[#F5F5F7] shadow-[0_1px_0_#2C2C2E]"
        style={{ backgroundColor: '#121212', backgroundImage: `linear-gradient(180deg, ${tint(club.primary, 0.2)}, ${tint(club.primary, 0.15)})` }}
      >
        <div className="flex items-center gap-1.5 pl-3 pr-1" style={{ height: BAR_H }}>
          <Cell label={`${tier.name}, puesto ${pos}, semana ${game.week} de ${CALENDAR.weeks}`} sub={`Sem ${game.week}/${CALENDAR.weeks}`}>
            {tier.code} · {pos}
          </Cell>
          <Cell
            label={admin !== null ? `Caja ${fmtMoney(club.balance)}, alerta de administración: ${admin} semanas` : `Caja ${fmtMoney(club.balance)}`}
            sub={admin !== null ? `Alerta ${admin} sem` : 'Caja'}
            subClass={admin !== null ? 'animate-pulse text-[#EF4444]' : undefined}
            tight={admin !== null}
          >
            <span className={cashClass}>{fmtMoney(club.balance)}</span>
          </Cell>
          <Cell label={`Aprobación ${approval} %, ${band.name}`} sub={band.name}>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${BAND_DOT[band.name]}`} />
              <span className="truncate">{approval}%</span>
            </span>
          </Cell>
          <button type="button" className={ICON_BTN} onClick={onBell} aria-label={unread > 0 ? `Noticias: ${unread} sin leer` : 'Noticias'}>
            <BellIcon />
            {unread > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold leading-none text-[#F5F5F7] tabular-nums">
                {badge}
              </span>
            )}
          </button>
          <button type="button" className={ICON_BTN} onClick={onSettings} aria-label="Ajustes">
            <GearIcon />
          </button>
        </div>
      </header>
    </>
  );
}
