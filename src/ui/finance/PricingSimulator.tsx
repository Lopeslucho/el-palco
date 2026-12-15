/**
 * Taquilla y abonos (subpantalla fija, sin scroll). Precio congelado: entrada y descuento se eligen una sola vez,
 * en la Sem 1 de la pretemporada, con un único botón («Fijar precios y vender abonos»); después la pantalla es de
 * solo lectura hasta la próxima pretemporada. Muestra la caja de abonos de hoy, la demanda y la percepción de la
 * hinchada como etiquetas y 3 escenarios de ocupación (getOccupancyScenarios).
 */
import { useId, useState, type ReactNode } from 'react';
import {
  CALENDAR,
  ECONOMY,
  TIERS,
  confirmPricing,
  demandLevel,
  getOccupancyScenarios,
  getPricingSimulation,
  pricePerception,
  setPricing,
  userClub,
  type DemandLevel,
  type Game,
  type OccupancyScenario,
  type PricePerception,
} from '../../engine';
import { Btn, JumpRow, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { NextIcon, PrimaryAction } from '../shell/PrimaryAction';
import { HeroFigure, Meter, TONE_TEXT, type Tone as BarTone } from './Bars';
import { fmtExact, fmtPrice, num, pct } from './format';
import { GateScreen } from './GateScreen';

const P_STEP = 0.05;
const D_STEP = 0.01;

type Tone = 'good' | 'neutral' | 'warn' | 'bad' | 'info';

export const DEMAND_TONE: Record<DemandLevel, Tone> = { Alta: 'good', Normal: 'info', Baja: 'warn', 'Muy baja': 'bad' };
export const PERCEPTION_TONE: Record<PricePerception, Tone> = { 'Muy barata': 'good', Justa: 'info', Cara: 'warn', Abusiva: 'bad' };

/** Redondeo al paso del slider (evita 0.7500000001 en pantalla y en el motor). */
const snap = (v: number, step: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(v / step) * step));
export const mult = (p: number): string => `${p.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;

function Slider({
  label,
  value,
  display,
  valueText,
  min,
  max,
  step,
  disabled,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  display: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (v: number) => void;
  hint?: string;
}) {
  const id = useId();
  const set = (v: number) => onChange(snap(v, step, min, max));
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="label truncate">
          {label}
        </label>
        <span className={`shrink-0 font-display text-xl font-bold leading-none tabular-nums ${disabled ? 'text-mute' : 'text-ink'}`}>{display}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2">
        <button
          type="button"
          aria-label={`Bajar ${label.toLowerCase()}`}
          disabled={disabled || value <= min + 1e-9}
          onClick={() => set(value - step)}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-line bg-raised text-lg font-bold text-ink active:bg-line disabled:opacity-35"
        >
          −
        </button>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={valueText}
          onChange={(e) => set(Number(e.target.value))}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-35"
        />
        <button
          type="button"
          aria-label={`Subir ${label.toLowerCase()}`}
          disabled={disabled || value >= max - 1e-9}
          onClick={() => set(value + step)}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-line bg-raised text-lg font-bold text-ink active:bg-line disabled:opacity-35"
        >
          +
        </button>
      </div>
      {hint && <p className="truncate text-[11px] tabular-nums text-mute">{hint}</p>}
    </div>
  );
}

/** Texto y punto de cada tono (Demanda / Hinchada). */
const TAG_TEXT: Record<Tone, string> = { good: 'text-ok', info: 'text-info', warn: 'text-warn', bad: 'text-bad', neutral: 'text-ink' };
const TAG_DOT: Record<Tone, string> = { good: 'bg-ok', info: 'bg-info', warn: 'bg-warn', bad: 'bg-bad', neutral: 'bg-mute' };

function Tag({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className="min-w-0 px-2.5 py-1.5">
      <span className="block truncate text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-mute">{label}</span>
      <span key={value} className={`mt-0.5 flex min-w-0 animate-enter items-center gap-1.5 text-[13px] font-bold leading-tight ${TAG_TEXT[tone]}`}>
        <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${TAG_DOT[tone]}`} />
        {value}
      </span>
    </div>
  );
}

/** Insignias «Demanda» y «Hinchada» (percepción del precio), en una franja partida. */
export function PriceTags({ p }: { p: number }) {
  const demand = demandLevel(p);
  const view = pricePerception(p);
  return (
    <div className="grid min-w-0 grid-cols-2 divide-x divide-line/70 rounded-xl bg-bg/50 ring-1 ring-inset ring-line/60">
      <Tag label="Demanda" value={demand} tone={DEMAND_TONE[demand]} />
      <Tag label="Hinchada" value={view} tone={PERCEPTION_TONE[view]} />
    </div>
  );
}

const occTone = (s: OccupancyScenario): BarTone => (s.full || s.occupancy >= 0.8 ? 'ok' : s.occupancy >= 0.55 ? 'warn' : 'bad');

/**
 * Ocupación esperada en 3 escenarios de campaña (Mala ≤ Media ≤ Arriba): una fila por escenario con su barra de
 * estadio. Lleno = «100 % · Llena». Las barras crecen al entrar y se mueven al cambiar el precio.
 */
export function OccupancyScenarios({ scenarios }: { scenarios: OccupancyScenario[] }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Ocupación del estadio</div>
      <ul className="space-y-1.5">
        {scenarios.map((s, i) => {
          const tone = occTone(s);
          return (
            <li
              key={s.key}
              className="grid min-w-0 grid-cols-[minmax(0,5.75rem)_minmax(0,1fr)_auto] items-center gap-2"
              aria-label={`${s.label}: ${pct(s.occupancy)}${s.full ? ', llena' : ''}`}
            >
              <span className="truncate text-xs text-mute">{s.label}</span>
              <Meter ratio={s.occupancy} tone={tone} height="h-1.5" delay={i * 60} className="bg-raised" />
              <span className={`min-w-[3.25rem] text-right font-display text-[15px] font-bold leading-none tabular-nums ${TONE_TEXT[tone]}`}>
                {pct(s.occupancy)}
                {s.full && <span className="font-sans text-[11px] font-semibold"> · Llena</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Candado chico para «Precios fijos». */
function LockIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mr-1">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/**
 * Tarjeta de la cifra protagonista con la barra de abonados contra la capacidad del estadio. `status` va a la derecha
 * del rótulo (así la cabecera de la subpantalla deja entero el título a 320 px).
 */
function HoldersHero({
  label,
  value,
  tone,
  holders,
  capacity,
  sub,
  status,
  compact = false,
}: {
  label: string;
  value: string;
  tone?: BarTone;
  holders: number;
  capacity: number;
  sub?: string;
  status?: ReactNode;
  /** Vista editable: márgenes más justos para que entre con aire a 320×700. */
  compact?: boolean;
}) {
  return (
    <section className={`surface min-w-0 rounded-2xl ${compact ? 'px-3.5 py-3' : 'p-3.5'}`}>
      <HeroFigure label={label} value={value} tone={tone} sub={sub} right={status} />
      <Meter ratio={holders / Math.max(1, capacity)} tone="info" className={compact ? 'mt-2' : 'mt-2.5'} />
      <p className={`${compact ? 'mt-1' : 'mt-1.5'} truncate text-xs tabular-nums text-mute`}>
        <b className="font-display text-sm text-ink">{num(holders)}</b> abonados de {num(capacity)} lugares
      </p>
    </section>
  );
}

/**
 * Subpantalla «Taquilla y abonos». En la Sem 1, antes de vender: dos sliders y un solo botón primario que lleva a
 * la confirmación. Después: solo lectura (precios fijos hasta la próxima pretemporada).
 */
export function TaquillaScreen({ game, act, say, onBack, backLabel = 'Finanzas' }: { game: Game; act: Act; say: Say; onBack: () => void; backLabel?: string }) {
  const club = userClub(game);
  const sold = game.preseason.pricingDone;
  const canSell = game.week === 1 && !sold && !game.closing;
  const [p, setP] = useState(() => snap(club.pricing.p, P_STEP, ECONOMY.priceMin, ECONOMY.priceMax));
  const [d, setD] = useState(() => snap(club.pricing.d, D_STEP, ECONOMY.discountMin, ECONOMY.discountMax));
  const [confirm, setConfirm] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const tier = TIERS[club.tier];

  const pp = canSell ? p : club.pricing.p;
  const dd = canSell ? d : club.pricing.d;
  const sim = getPricingSimulation(game, pp, dd);
  const scenarios = getOccupancyScenarios(game, pp, dd);
  const capacity = club.stadium.capacity;

  const sell = () => {
    setConfirm(false);
    say(
      act((g) => {
        const r = setPricing(g, p, d);
        if (!r.ok) return r.message;
        return confirmPricing(g).message;
      }),
    );
    onBack();
  };

  if (confirm)
    return (
      <Screen
        title="Fijar precios"
        backLabel="Taquilla"
        onBack={() => setConfirm(false)}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Btn>
            <Btn tone="primary" onClick={sell}>
              Confirmar
            </Btn>
          </div>
        }
      >
        <div className="stagger space-y-2.5">
          <HoldersHero label="Entra en caja" value={fmtExact(sim.seasonTicketCash)} tone="ok" holders={sim.seasonTicketHolders} capacity={capacity} />
          <div className="grid grid-cols-2 gap-1.5">
            <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} />
            <Stat label="Caja después" value={fmtExact(club.balance + sim.seasonTicketCash)} />
          </div>
          <p className="rounded-xl bg-warn/10 px-3 py-2 text-sm leading-snug text-mute ring-1 ring-inset ring-warn/25">
            Entrada {fmtPrice(sim.ticketPrice)} y abono con {pct(d)} de descuento. Los abonos se venden ahora y los precios quedan fijos hasta la próxima pretemporada.
          </p>
        </div>
      </Screen>
    );

  if (!canSell)
    return (
      <>
      <Screen title="Taquilla" backLabel={backLabel} onBack={onBack}>
        <div className="stagger space-y-2.5">
          <HoldersHero
            label="Caja de abonos"
            value={fmtExact(sim.seasonTicketHolders * sim.seasonTicketPrice * CALENDAR.homeGames)}
            holders={sim.seasonTicketHolders}
            capacity={capacity}
            sub={sold ? 'cobrada en la Sem 1' : 'se cobra en la Sem 1'}
            status={
              <Pill tone="neutral">
                <LockIcon />
                Precios fijos
              </Pill>
            }
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Stat label="Entrada" value={fmtPrice(sim.ticketPrice)} sub={`${mult(sim.p)} la referencia`} />
            <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(sim.d)} de descuento`} />
          </div>
          <PriceTags p={sim.p} />
          <section className="surface min-w-0 rounded-2xl p-3.5">
            <OccupancyScenarios scenarios={scenarios} />
          </section>
          <JumpRow title="Taquilla por partido" sub="Público, hinchas afuera y taquilla de cada local" onClick={() => setGateOpen(true)} />
          <p className="flex items-center px-0.5 text-xs text-mute">
            <LockIcon />
            {game.closing ? 'Los precios de la próxima temporada se fijan en la Sem 1 de la pretemporada.' : 'Los precios quedan fijos hasta la próxima pretemporada.'}
          </p>
        </div>
      </Screen>
      {gateOpen && <GateScreen game={game} onBack={() => setGateOpen(false)} />}
      </>
    );

  return (
    <Screen
      title="Taquilla"
      backLabel={backLabel}
      onBack={onBack}
      footer={
        <PrimaryAction onClick={() => setConfirm(true)} icon={<NextIcon />}>
          Fijar precios y vender abonos
        </PrimaryAction>
      }
    >
      <div className="stagger space-y-2">
        <HoldersHero
          label="Caja de abonos hoy"
          value={fmtExact(sim.seasonTicketCash)}
          tone="ok"
          holders={sim.seasonTicketHolders}
          capacity={capacity}
          status={<Pill tone="warn">Sin vender</Pill>}
          compact
        />
        <section className="surface min-w-0 space-y-1 rounded-2xl px-3.5 py-2.5">
          <Slider
            label="Entrada"
            value={p}
            display={`${fmtPrice(sim.ticketPrice)} · ${mult(p)}`}
            valueText={`${fmtPrice(sim.ticketPrice)}, ${mult(p)} la referencia`}
            min={ECONOMY.priceMin}
            max={ECONOMY.priceMax}
            step={P_STEP}
            onChange={setP}
            hint={Math.abs(p - 1) < 1e-9 ? `Es el precio de referencia de ${tier.code}` : `Referencia ${tier.code}: ${fmtPrice(tier.refTicket)} (1,00x)`}
          />
          <Slider
            label="Descuento del abono"
            value={d}
            display={pct(d)}
            valueText={`${pct(d)} de descuento`}
            min={ECONOMY.discountMin}
            max={ECONOMY.discountMax}
            step={D_STEP}
            onChange={setD}
            hint={`Abono ${fmtPrice(sim.seasonTicketPrice)} por partido · ${CALENDAR.homeGames} de local`}
          />
        </section>
        <PriceTags p={p} />
        <section className="surface min-w-0 rounded-2xl px-3.5 py-2.5">
          <OccupancyScenarios scenarios={scenarios} />
        </section>
      </div>
    </Screen>
  );
}
