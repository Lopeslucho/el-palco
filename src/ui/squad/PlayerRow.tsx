import { fmtMoney, loadPenalty, type Player, type Tier } from '../../engine';
import { Pill } from '../kit';
import { OvrBadge, PosChip } from './chips';
import { moraleQual, signedDelta, toneBg, toneText } from './helpers';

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

/** ¿El cansancio ya le resta en la cancha? (lo decide el motor; lesionado no cuenta: está parado). */
const isTired = (p: Player): boolean => p.injury === 0 && loadPenalty(p) > 0;

/** Insignias de estado de un jugador (titular aparte). */
export function PlayerBadges({ p, flags }: { p: Player; flags: RowFlags }) {
  return (
    <>
      {p.isIdol && <Pill tone="warn">ÍDOLO</Pill>}
      {p.injury > 0 && <Pill tone="bad">Lesión {p.injury} sem</Pill>}
      {isTired(p) && <Pill tone="warn">Cansado</Pill>}
      {p.loanFrom && <Pill tone="info">Cedido{flags.loanFromName ? ` de ${flags.loanFromName}` : ''}</Pill>}
      {p.transferListed && <Pill tone="warn">En venta</Pill>}
      {p.loanListed && !p.loanFrom && <Pill tone="info">Para ceder</Pill>}
      {flags.oversized && <Pill tone="info">Sobre el nivel</Pill>}
      {p.wantsOut && <Pill tone="bad">Quiere irse</Pill>}
      {p.noRenew && !p.wantsOut && <Pill tone="neutral">No renueva</Pill>}
      {p.adaptLeft > 0 && p.adaptDelta !== 0 && <Pill tone={p.adaptDelta > 0 ? 'good' : 'warn'}>En adaptación</Pill>}
    </>
  );
}

const toneRing = { good: 'ring-ok/20', bad: 'ring-bad/20', warn: 'ring-warn/20', info: 'ring-info/20', none: 'ring-mute/20' } as const;

/** Semáforo de moral (sin número), con halo suave. */
export function MoraleDot({ morale }: { morale: number }) {
  const q = moraleQual(morale);
  const k = q.tone ?? 'none';
  return (
    <span
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-[3px] ${toneBg[k]} ${toneRing[k]}`}
      role="img"
      aria-label={`Moral ${q.label.toLowerCase()}`}
      title={`Moral ${q.label.toLowerCase()}`}
    />
  );
}

/** Diferencia del OVR efectivo con el OVR (p. ej. «+1,5»), o nada si es igual. */
export function EffDelta({ ovr, eff, className = '' }: { ovr: number; eff: number; className?: string }) {
  const d = eff - ovr;
  if (Math.abs(d) < 0.05) return null;
  return <span className={`font-semibold tabular-nums ${d > 0 ? toneText.good : toneText.bad} ${className}`}>{signedDelta(d)}</span>;
}

/** "Scott Ashby" → "S. Ashby": la lista entra a 320 px; el nombre completo va en la ficha. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? name : `${parts[0]!.charAt(0)}. ${parts.slice(1).join(' ')}`;
}

const STATUS = {
  idol: { cls: 'bg-warn/15 text-warn', label: 'Ídolo', path: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z' },
  injury: { cls: 'bg-bad/15 text-bad', label: 'Lesionado', path: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z' },
  loan: { cls: 'bg-info/15 text-info', label: 'Cedido', path: 'M5 9h11l-3-3.5M19 15H8l3 3.5' },
  tired: { cls: 'bg-warn/15 text-warn', label: 'Cansado', path: 'M4 8h13v8H4zM20 10.5v3M7.5 11v2' },
} as const;

/** Ícono de estado de 16 px (la lista entra a 320 px): ídolo, lesión o cedido. El texto va en la ficha. */
function StatusIcon({ kind }: { kind: keyof typeof STATUS }) {
  const s = STATUS[kind];
  const stroke = kind === 'loan' || kind === 'tired';
  return (
    <span className={`flex h-4 w-4 shrink-0 items-center justify-center self-center rounded ${s.cls}`} title={s.label}>
      <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden fill={stroke ? 'none' : 'currentColor'} stroke={stroke ? 'currentColor' : 'none'} strokeWidth={stroke ? 2.6 : 0} strokeLinecap="round" strokeLinejoin="round">
        <path d={s.path} />
      </svg>
    </span>
  );
}

/**
 * Fila de la lista con 5 datos: puesto (chip lleno si es titular, contorno si es suplente) | nombre · edad (ámbar si
 * es su último año) y etiquetas | OVR como insignia de nivel | moral | sueldo semanal (rojo si es mal pago).
 * Las columnas tienen el ancho de los encabezados de SquadTab. Abre la ficha.
 */
export function PlayerLine({ p, flags, tier, onOpen }: { p: Player; flags: RowFlags; tier: Tier; onOpen: () => void }) {
  const lastYear = p.years <= 1 && !p.loanFrom;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ficha de ${p.name}${flags.starter ? ', titular' : ''}${p.isIdol ? ', ídolo' : ''}${p.injury > 0 ? ', lesionado' : ''}${isTired(p) ? ', cansado' : ''}${p.loanFrom ? ', cedido' : ''}`}
      className="flex min-h-[52px] w-full min-w-0 items-center gap-2 px-2 text-left active:bg-raised"
    >
      <PosChip pos={p.pos} starter={flags.starter} />
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span className={`min-w-0 truncate text-[15px] font-semibold leading-tight ${flags.starter ? 'text-ink' : 'text-ink/85'}`}>{shortName(p.name)}</span>
        <span className={`shrink-0 text-xs tabular-nums ${lastYear ? 'font-semibold text-warn' : 'text-dim'}`} title={lastYear ? 'Último año de contrato' : undefined}>
          {p.age}
        </span>
        {p.isIdol && <StatusIcon kind="idol" />}
        {p.loanFrom && <StatusIcon kind="loan" />}
        {/* A 320 px manda el nombre: ahí el cansancio se ve en el ▼ del OVR y en la ficha. */}
        {isTired(p) && (
          <span className="self-center max-[359px]:hidden">
            <StatusIcon kind="tired" />
          </span>
        )}
        {p.injury > 0 && (
          <span className="flex h-4 shrink-0 items-center gap-0.5 self-center rounded bg-bad/15 px-0.5 text-[11px] font-bold tabular-nums leading-none text-bad" title={`Lesionado: ${p.injury} sem`}>
            <svg width="9" height="9" viewBox="0 0 24 24" aria-hidden fill="currentColor">
              <path d={STATUS.injury.path} />
            </svg>
            {p.injury}
          </span>
        )}
      </span>
      <OvrBadge ovr={p.ovr} eff={flags.eff} tier={tier} />
      <MoraleDot morale={p.morale} />
      <span className={`w-14 shrink-0 text-right text-[13px] font-semibold tabular-nums ${p.underpaid ? 'text-bad' : 'text-ink/90'}`} title={p.underpaid ? 'Mal pago' : undefined}>
        {fmtMoney(p.wage)}
      </span>
    </button>
  );
}
