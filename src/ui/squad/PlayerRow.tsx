import { fmtMoney, fmtWeekly, type Player } from '../../engine';
import { Pill } from '../kit';
import { contractLabel, moraleQual, signedDelta, toneBg, toneText, POS_LABEL } from './helpers';

export interface RowFlags {
  starter: boolean;
  /** OVR efectivo (XI o adaptación). */
  eff: number;
  oversized: boolean;
  loanFromName: string | null;
  value: number;
  /** Partidos jugados sobre los del club en la temporada (0–100), null si el club todavía no jugó. */
  appsPct: number | null;
}

/** Insignias de estado de un jugador (titular aparte). */
export function PlayerBadges({ p, flags }: { p: Player; flags: RowFlags }) {
  return (
    <>
      {p.isIdol && <Pill tone="warn">ÍDOLO</Pill>}
      {p.injury > 0 && <Pill tone="bad">Lesión {p.injury} sem</Pill>}
      {p.loanFrom && <Pill tone="info">Cedido{flags.loanFromName ? ` de ${flags.loanFromName}` : ''}</Pill>}
      {p.transferListed && <Pill tone="warn">En venta</Pill>}
      {flags.oversized && <Pill tone="info">Sobre el nivel</Pill>}
      {p.wantsOut && <Pill tone="bad">Quiere irse</Pill>}
      {p.noRenew && !p.wantsOut && <Pill tone="neutral">No renueva</Pill>}
      {p.adaptLeft > 0 && p.adaptDelta !== 0 && <Pill tone={p.adaptDelta > 0 ? 'good' : 'warn'}>En adaptación</Pill>}
    </>
  );
}

export function hasBadges(p: Player, flags: RowFlags): boolean {
  return Boolean(p.isIdol) || p.injury > 0 || Boolean(p.loanFrom) || Boolean(p.transferListed) || flags.oversized || p.wantsOut || p.noRenew || (p.adaptLeft > 0 && p.adaptDelta !== 0);
}

/** Semáforo de moral (sin número). */
export function MoraleDot({ morale }: { morale: number }) {
  const q = moraleQual(morale);
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${toneBg[q.tone ?? 'none']}`} role="img" aria-label={`Moral ${q.label.toLowerCase()}`} title={`Moral ${q.label.toLowerCase()}`} />;
}

/** OVR con la diferencia del OVR efectivo (p. ej. «64 +1.5»). */
export function OvrEff({ ovr, eff, big = false }: { ovr: number; eff: number; big?: boolean }) {
  const d = eff - ovr;
  return (
    <span className="inline-flex shrink-0 items-baseline gap-0.5 tabular-nums">
      <span className={`font-display font-bold leading-none ${big ? 'text-2xl' : 'text-lg'}`}>{ovr}</span>
      {Math.abs(d) >= 0.05 && <span className={`text-[11px] font-semibold ${d > 0 ? toneText.good : toneText.bad}`}>{signedDelta(d)}</span>}
    </span>
  );
}

/**
 * Tarjeta compacta de 2 líneas (≥58 px): puesto, nombre y edad, personalidad, OVR efectivo y moral;
 * debajo sueldo (rojo si es mal pago), años, valor y % de partidos. Estados extra en una tercera línea opcional.
 */
export function PlayerRow({ p, flags, onOpen }: { p: Player; flags: RowFlags; onOpen: () => void }) {
  const lastYear = p.years <= 1 && !p.loanFrom;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block min-h-[58px] w-full min-w-0 border-b border-[#2C2C2E]/60 py-2 text-left last:border-b-0"
      aria-label={`Ficha de ${p.name}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`w-9 shrink-0 rounded px-1 py-0.5 text-center text-[11px] font-bold ${flags.starter ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-[#2C2C2E] text-[#A1A1AA]'}`}
          title={flags.starter ? 'Titular' : 'Suplente'}
        >
          {POS_LABEL[p.pos]}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#F5F5F7]">
          {p.name} <span className="font-normal tabular-nums text-[#A1A1AA]">{p.age}</span>
        </span>
        <span className="hidden shrink-0 text-[11px] text-[#A1A1AA] min-[350px]:inline">{p.personality}</span>
        <OvrEff ovr={p.ovr} eff={flags.eff} />
        <MoraleDot morale={p.morale} />
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-x-2 pl-11 text-xs tabular-nums text-[#A1A1AA]">
        {p.underpaid ? (
          <span className="shrink-0 rounded bg-[#EF4444]/15 px-1 font-semibold text-[#EF4444]" title="Mal pago">
            {fmtWeekly(p.wage)}
          </span>
        ) : (
          <span className="shrink-0 text-[#F5F5F7]">{fmtWeekly(p.wage)}</span>
        )}
        <span className={`shrink-0 ${lastYear ? 'text-[#F59E0B]' : ''}`}>{p.loanFrom ? 'cedido' : contractLabel(p.years)}</span>
        <span className="min-w-0 truncate">{fmtMoney(flags.value)}</span>
        <span className="ml-auto shrink-0">{flags.appsPct === null ? '— PJ' : `${flags.appsPct} % PJ`}</span>
      </div>
      {hasBadges(p, flags) && (
        <div className="mt-1 flex flex-wrap gap-1 pl-11">
          <PlayerBadges p={p} flags={flags} />
        </div>
      )}
    </button>
  );
}

/**
 * Fila de lista de una línea con 5 datos: puesto (verde si es titular) | nombre · edad (+ÍDOLO) | OVR | moral |
 * sueldo semanal (rojo si es mal pago). Abre la ficha.
 */
/** "Scott Ashby" → "S. Ashby": la lista entra a 320 px; el nombre completo va en la ficha. */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? name : `${parts[0]!.charAt(0)}. ${parts.slice(1).join(' ')}`;
}

export function PlayerLine({ p, flags, onOpen }: { p: Player; flags: RowFlags; onOpen: () => void }) {
  const lastYear = p.years <= 1 && !p.loanFrom;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ficha de ${p.name}`}
      className="flex min-h-[48px] w-full min-w-0 items-center gap-2 border-b border-[#2C2C2E]/60 px-1 text-left last:border-b-0 active:bg-[#2C2C2E]"
    >
      <span
        className={`w-9 shrink-0 rounded px-1 py-0.5 text-center text-[11px] font-bold ${flags.starter ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-[#2C2C2E] text-[#A1A1AA]'}`}
        title={flags.starter ? 'Titular' : 'Suplente'}
      >
        {POS_LABEL[p.pos]}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <span className="min-w-0 truncate text-sm font-semibold text-[#F5F5F7]">{shortName(p.name)}</span>
        <span className={`shrink-0 text-xs tabular-nums ${lastYear ? 'text-[#F59E0B]' : 'text-[#A1A1AA]'}`}>{p.age}</span>
        {p.isIdol && <span className="shrink-0 rounded bg-[#F59E0B]/15 px-1 text-[9px] font-bold uppercase leading-4 text-[#F59E0B]">Ídolo</span>}
        {p.loanFrom && <span className="shrink-0 rounded bg-[#38BDF8]/15 px-1 text-[9px] font-bold uppercase leading-4 text-[#38BDF8]">Cedido</span>}
        {p.injury > 0 && <span className="shrink-0 rounded bg-[#EF4444]/15 px-1 text-[9px] font-bold uppercase leading-4 text-[#EF4444]">Lesión</span>}
      </span>
      <span className="w-10 shrink-0 text-right">
        <OvrEff ovr={p.ovr} eff={flags.eff} />
      </span>
      <MoraleDot morale={p.morale} />
      <span className={`w-[60px] shrink-0 text-right text-xs tabular-nums ${p.underpaid ? 'font-semibold text-[#EF4444]' : 'text-[#F5F5F7]'}`}>{fmtMoney(p.wage)}</span>
    </button>
  );
}
