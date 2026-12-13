/**
 * Taquilla y abonos (subpantalla fija, sin scroll). Precio congelado: entrada y descuento se eligen una sola vez,
 * en la Sem 1 de la pretemporada, con un único botón («Fijar precios y vender abonos»); después la pantalla es de
 * solo lectura hasta la próxima pretemporada. Muestra la caja de abonos de hoy, la demanda y la percepción de la
 * hinchada como etiquetas y 3 escenarios de ocupación (getOccupancyScenarios).
 */
import { useId, useState } from 'react';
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
import { Btn, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { fmtExact, fmtPrice, num, pct } from './format';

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

/** Insignias «Demanda» y «Hinchada» (percepción del precio). */
export function PriceTags({ p }: { p: number }) {
  const demand = demandLevel(p);
  const view = pricePerception(p);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-mute">Demanda</span>
      <Pill tone={DEMAND_TONE[demand]}>{demand}</Pill>
      <span className="ml-1 text-xs text-mute">Hinchada</span>
      <Pill tone={PERCEPTION_TONE[view]}>{view}</Pill>
    </div>
  );
}

const occTone = (s: OccupancyScenario): string =>
  s.full || s.occupancy >= 0.8 ? 'text-ok' : s.occupancy >= 0.55 ? 'text-warn' : 'text-bad';

/** Ocupación esperada en 3 escenarios de campaña (Mala ≤ Media ≤ Arriba). Lleno = «100 % · Llena». */
export function OccupancyScenarios({ scenarios }: { scenarios: OccupancyScenario[] }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-mute">Ocupación del estadio</div>
      <ul className="grid grid-cols-3 gap-1.5">
        {scenarios.map((s) => (
          <li key={s.key} className="min-w-0 rounded-lg bg-bg/60 px-1.5 py-1.5 text-center" aria-label={`${s.label}: ${pct(s.occupancy)}${s.full ? ', llena' : ''}`}>
            <div className="flex min-h-[26px] items-end justify-center text-[11px] leading-tight text-mute">{s.label}</div>
            <div className={`font-display text-lg font-bold leading-tight tabular-nums ${occTone(s)}`}>{pct(s.occupancy)}</div>
            <div className="text-[11px] leading-tight text-mute">{s.full ? 'Llena' : '\u00a0'}</div>
          </li>
        ))}
      </ul>
    </div>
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
  const tier = TIERS[club.tier];

  const pp = canSell ? p : club.pricing.p;
  const dd = canSell ? d : club.pricing.d;
  const sim = getPricingSimulation(game, pp, dd);
  const scenarios = getOccupancyScenarios(game, pp, dd);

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
        <p className="text-sm text-mute">
          Entrada {fmtPrice(sim.ticketPrice)} y abono con {pct(d)} de descuento. Los abonos se venden ahora y los precios quedan fijos hasta la próxima pretemporada.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <Stat label="Entra en caja" value={fmtExact(sim.seasonTicketCash)} tone="good" />
          <Stat label="Abonados" value={num(sim.seasonTicketHolders)} />
          <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} />
          <Stat label="Caja después" value={fmtExact(club.balance + sim.seasonTicketCash)} />
        </div>
      </Screen>
    );

  if (!canSell)
    return (
      <Screen title="Taquilla y abonos" backLabel={backLabel} onBack={onBack} right={<Pill tone="neutral">Precios fijos</Pill>}>
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Stat label="Entrada" value={fmtPrice(sim.ticketPrice)} sub={`${mult(sim.p)} la referencia`} />
            <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(sim.d)} de descuento`} />
            <Stat label="Abonados" value={num(sim.seasonTicketHolders)} sub={`de ${num(club.stadium.capacity)} lugares`} />
            <Stat
              label="Caja de abonos"
              value={fmtExact(sim.seasonTicketHolders * sim.seasonTicketPrice * CALENDAR.homeGames)}
              sub={sold ? 'cobrada en la Sem 1' : 'se cobra en la Sem 1'}
            />
          </div>
          <PriceTags p={sim.p} />
          <OccupancyScenarios scenarios={scenarios} />
          <p className="text-xs text-mute">
            {game.closing ? 'Los precios de la próxima temporada se fijan en la Sem 1 de la pretemporada.' : 'Los precios quedan fijos hasta la próxima pretemporada.'}
          </p>
        </div>
      </Screen>
    );

  return (
    <Screen
      title="Taquilla y abonos"
      backLabel={backLabel}
      onBack={onBack}
      right={<Pill tone="warn">Sin vender</Pill>}
      footer={
        <div className="grid grid-cols-1">
          <Btn tone="primary" onClick={() => setConfirm(true)}>
            Fijar precios y vender abonos ›
          </Btn>
        </div>
      }
    >
      <div className="space-y-2.5">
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
        <PriceTags p={p} />
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label="Caja de abonos hoy" value={fmtExact(sim.seasonTicketCash)} tone="good" />
          <Stat label="Abonados" value={num(sim.seasonTicketHolders)} sub={`de ${num(club.stadium.capacity)} lugares`} />
        </div>
        <OccupancyScenarios scenarios={scenarios} />
      </div>
    </Screen>
  );
}
