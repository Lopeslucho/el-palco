import { MATCH, TIERS, approvalBand, clubDebtCap, fmtMoney, positionOf, standings, userClub, type Game } from '../../engine';
import { Crest } from '../Crest';
import { tint, weekLabel } from '../kit';
import { seasonYears } from './format';

type Tone = 'good' | 'bad' | 'warn' | undefined;

const TONE_TEXT: Record<NonNullable<Tone>, string> = {
  good: 'text-emerald-400',
  bad: 'text-red-400',
  warn: 'text-amber-300',
};

/** Indicador compacto del encabezado (más chico que el Stat del kit para que entren 4 en 360 px). */
function Kpi({ label, value, sub, tone, subTone }: { label: string; value: string; sub: string; tone?: Tone; subTone?: Tone }) {
  return (
    <div className="min-w-0 rounded-lg border border-white/5 bg-[#121212]/70 px-1.5 py-1">
      <div className="truncate text-[9px] font-semibold uppercase tracking-wider text-neutral-400">{label}</div>
      <div className={`truncate font-display text-base font-bold leading-tight tabular-nums ${tone ? TONE_TEXT[tone] : 'text-neutral-50'}`}>{value}</div>
      <div className={`truncate text-[10px] leading-tight ${subTone ? `${TONE_TEXT[subTone]} font-semibold` : 'text-neutral-400'}`}>{sub}</div>
    </div>
  );
}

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

const ICON_BTN = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-200 active:bg-white/10';

/** Encabezado fijo: escudo, club, división, temporada, semana, 4 KPIs, campana de noticias y ajustes. */
export function Header({ game, unread, onBell, onSettings }: { game: Game; unread: number; onBell: () => void; onSettings: () => void }) {
  const club = userClub(game);
  const tier = TIERS[club.tier];
  const played = standings(game, club.tier).some((r) => r.p > 0);
  const pos = played ? `${positionOf(game, club.id)}°` : '—';
  const band = approvalBand(club.approval);
  const bandTone: Tone = band.name === 'Euforia' ? 'good' : band.name === 'Crisis' ? 'warn' : band.name === 'Boicot' ? 'bad' : undefined;
  const conf = Math.round(club.manager.confidence);
  const confTone: Tone = conf < MATCH.tactic.lowConfidence ? 'bad' : undefined;
  const admin = club.adminWeeksLeft;
  const badge = unread > 99 ? '99+' : String(unread);
  const phase = game.gameOver ? 'Fin de la gestión' : game.closing ? 'Cierre de temporada' : weekLabel(game.week);

  return (
    <header
      className="sticky top-0 z-30 border-b border-[#2C2C2E] px-3 pb-2 pt-[max(6px,env(safe-area-inset-top))]"
      style={{ backgroundColor: '#121212', backgroundImage: `linear-gradient(180deg, ${tint(club.primary, 0.2)}, ${tint(club.primary, 0.08)})` }}
    >
      <div className="flex items-center gap-2">
        <div className="shrink-0">
          <Crest crest={club.crest} size={40} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-bold uppercase leading-tight">{club.name}</h1>
          <p className="truncate text-[11px] leading-tight text-neutral-300">
            <span className="font-semibold">{tier.name}</span> · {seasonYears(game.year)}
          </p>
          <p className="truncate text-[11px] leading-tight text-neutral-400">{phase}</p>
        </div>
        <button type="button" className={ICON_BTN} onClick={onBell} aria-label={unread > 0 ? `Noticias: ${unread} sin leer` : 'Noticias'}>
          <BellIcon />
          {unread > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white tabular-nums">
              {badge}
            </span>
          )}
        </button>
        <button type="button" className={ICON_BTN} onClick={onSettings} aria-label="Ajustes">
          <GearIcon />
        </button>
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        <Kpi label="Posición" value={pos} sub={`${tier.code} · de ${game.divisions[club.tier].length}`} />
        <Kpi
          label="Caja"
          value={fmtMoney(club.balance)}
          tone={admin !== null ? 'bad' : club.balance < 0 ? 'warn' : undefined}
          sub={admin !== null ? `¡Alerta! ${admin} sem` : `Tope ${fmtMoney(-clubDebtCap(club))}`}
          subTone={admin !== null ? 'bad' : undefined}
        />
        <Kpi label="Aprobación" value={String(Math.round(club.approval))} sub={band.name} subTone={bandTone} />
        <Kpi label="Confianza DT" value={String(conf)} tone={confTone} sub={confTone ? 'Baja' : `DT ${club.manager.name.split(' ').slice(-1)[0] ?? ''}`} />
      </div>
    </header>
  );
}
