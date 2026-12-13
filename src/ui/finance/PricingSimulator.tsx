/**
 * Taquilla y abonos (subpantalla fija, sin scroll): sliders de entrada y descuento con getPricingSimulation
 * (cifras exactas del motor), demanda y clima de hinchada como insignias y la barra del techo de hinchada.
 * El descuento de abonos solo se define en la semana 1, antes de vender; después queda fijo hasta la próxima pretemporada.
 */
import { useId, useState } from 'react';
import { CALENDAR, ECONOMY, TIERS, confirmPricing, getFanCapBreakdown, getPricingSimulation, setPricing, userClub, type FanMood, type Game } from '../../engine';
import { Btn, Pill, Screen, Stat, type Act, type Say } from '../kit';
import { HeroFigure, useEntered } from './Bars';
import { fmtExact, fmtPrice, num, pct, signedMoney } from './format';

const P_STEP = 0.05;
const D_STEP = 0.01;

type Tone = 'good' | 'neutral' | 'warn' | 'bad' | 'info';

export const MOOD_TONE: Record<FanMood, Tone> = { Contentos: 'good', Conformes: 'info', Quejas: 'warn', Enojo: 'bad' };

/** Demanda cualitativa a partir de la ocupación que devuelve el selector (solo presentación). */
export function demandLabel(occupancy: number): { label: string; tone: Tone } {
  if (occupancy >= 0.98) return { label: 'Llena', tone: 'info' };
  if (occupancy >= 0.8) return { label: 'Alta', tone: 'good' };
  if (occupancy >= 0.55) return { label: 'Media', tone: 'warn' };
  return { label: 'Baja', tone: 'bad' };
}

/** Redondeo al paso del slider (evita 0.7500000001 en pantalla y en el motor). */
const snap = (v: number, step: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(v / step) * step));
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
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

/** Barra compacta de la hinchada contra su techo (getFanCapBreakdown); crece al entrar. */
export function FanCeilingBar({ game }: { game: Game }) {
  const b = getFanCapBreakdown(game);
  const on = useEntered();
  const top = Math.max(b.ceiling, b.fanbase, 1);
  return (
    <div
      className="surface min-w-0 rounded-2xl px-3 py-2.5"
      role="meter"
      aria-label="Hinchada sobre el techo"
      aria-valuemin={0}
      aria-valuemax={Math.round(top)}
      aria-valuenow={Math.round(b.fanbase)}
      aria-valuetext={`${num(b.fanbase)} hinchas de un techo de ${num(b.ceiling)}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">Techo de hinchada</span>
        <Pill tone={b.gap > 0 ? 'good' : b.gap < 0 ? 'warn' : 'neutral'}>{b.gap > 0 ? 'Puede crecer' : b.gap < 0 ? 'Sobre el techo' : 'En el techo'}</Pill>
      </div>
      <div className="relative mt-2 h-2.5">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-bg">
          <div className="absolute inset-y-0 left-0 rounded-full bg-info transition-[width] duration-300 ease-out-soft" style={{ width: on ? `${(b.fanbase / top) * 100}%` : 0 }} />
        </div>
        <div className="absolute -inset-y-1 w-0.5 rounded-full bg-ink" style={{ left: `calc(${(b.ceiling / top) * 100}% - 2px)` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-mute">
        <span>
          Hinchada <span className="font-semibold text-ink">{num(b.fanbase)}</span>
        </span>
        <span>
          Techo <span className="font-semibold text-ink">{num(b.ceiling)}</span>
        </span>
      </div>
    </div>
  );
}

/** Subpantalla «Taquilla y abonos»: dos sliders, insignias, 4 cifras y la barra del techo. Acciones fijas abajo. */
export function TaquillaScreen({ game, act, say, onBack, backLabel = 'Finanzas' }: { game: Game; act: Act; say: Say; onBack: () => void; backLabel?: string }) {
  const club = userClub(game);
  const sold = game.preseason.pricingDone;
  const canSell = game.week === 1 && !sold;
  const [p, setP] = useState(() => snap(club.pricing.p, P_STEP, ECONOMY.priceMin, ECONOMY.priceMax));
  const [dLocal, setD] = useState(() => snap(club.pricing.d, D_STEP, ECONOMY.discountMin, ECONOMY.discountMax));
  const [confirm, setConfirm] = useState(false);
  const d = canSell ? dLocal : club.pricing.d;

  const sim = getPricingSimulation(game, p, d);
  const current = getPricingSimulation(game, club.pricing.p, club.pricing.d);
  const changed = !same(p, club.pricing.p) || (canSell && !same(d, club.pricing.d));
  const delta = sim.seasonProjection - current.seasonProjection;
  const demand = demandLabel(sim.occupancy);

  const apply = () => say(act((g) => setPricing(g, p, canSell ? d : undefined).message));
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
        title="Vender abonos"
        backLabel="Taquilla"
        onBack={() => setConfirm(false)}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Btn>
            <Btn tone="primary" onClick={sell}>
              Confirmar venta
            </Btn>
          </div>
        }
      >
        <p className="text-sm text-mute">Se aplican estos precios y se venden los abonos de la temporada. La venta no se puede deshacer.</p>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <Stat label="Entra en caja" value={fmtExact(sim.seasonTicketCash)} tone="good" />
          <Stat label="Abonados" value={num(sim.seasonTicketHolders)} />
          <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(d)} de descuento`} />
          <Stat label="Caja después" value={fmtExact(club.balance + sim.seasonTicketCash)} />
        </div>
        <p className="mt-3 text-xs text-mute">El descuento queda fijo hasta la próxima pretemporada; el precio de la entrada suelta se puede cambiar después.</p>
      </Screen>
    );

  return (
    <Screen
      title="Taquilla y abonos"
      backLabel={backLabel}
      onBack={onBack}
      right={canSell ? <Pill tone="warn">Sin vender</Pill> : <Pill tone="good">Vendidos</Pill>}
      footer={
        <div className={`grid gap-2 ${canSell ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Btn tone={changed && !canSell ? 'primary' : 'ghost'} disabled={!changed} onClick={apply}>
            {changed ? 'Aplicar precios' : 'Precios aplicados'}
          </Btn>
          {canSell && (
            <Btn tone="primary" onClick={() => setConfirm(true)}>
              Vender abonos ›
            </Btn>
          )}
        </div>
      }
    >
      <div className="space-y-2">
        <section className="surface animate-enter-up rounded-2xl p-3.5">
          <HeroFigure
            label="Recaudación prevista"
            value={fmtExact(sim.seasonProjection)}
            sub={
              <>
                <span className="font-semibold text-ink">{fmtExact(sim.gatePerMatch + sim.hospitalityPerMatch)}</span> por partido de local (entradas y palcos)
              </>
            }
          />
          {changed && (
            <div className={`mt-1 animate-enter text-xs font-semibold tabular-nums ${delta >= 0 ? 'text-ok' : 'text-bad'}`}>{`${signedMoney(delta)} frente a los precios actuales`}</div>
          )}
        </section>
        <Slider
          label="Entrada"
          value={p}
          display={`${fmtPrice(sim.ticketPrice)} · ${mult(p)}`}
          valueText={`${fmtPrice(sim.ticketPrice)}, ${mult(p)} la referencia`}
          min={ECONOMY.priceMin}
          max={ECONOMY.priceMax}
          step={P_STEP}
          onChange={setP}
          hint={Math.abs(p - 1) < 1e-9 ? `Es el precio de referencia de ${TIERS[club.tier].code}` : `Referencia ${TIERS[club.tier].code}: ${fmtPrice(TIERS[club.tier].refTicket)} (1,00x)`}
        />
        <Slider
          label="Descuento del abono"
          value={d}
          display={pct(d)}
          valueText={`${pct(d)} de descuento`}
          min={ECONOMY.discountMin}
          max={ECONOMY.discountMax}
          step={D_STEP}
          disabled={!canSell}
          onChange={setD}
          hint={
            canSell
              ? `Abono ${fmtPrice(sim.seasonTicketPrice)} por partido · ${CALENDAR.homeGames} de local`
              : sold
                ? 'Fijo: los abonos ya se vendieron.'
                : 'Se define solo en la semana 1, antes de vender.'
          }
        />
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label={sold ? 'Abonados' : 'Abonados previstos'} value={num(sim.seasonTicketHolders)} sub={sold ? 'ya vendidos' : `caja ${fmtExact(sim.seasonTicketCash)}`} />
          <Stat label="Asistencia" value={num(sim.attendance)} sub={`${pct(sim.occupancy)} de ${num(club.stadium.capacity)}`} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label">Demanda</span>
          <Pill tone={demand.tone}>{demand.label}</Pill>
          <span className="label ml-2">Hinchada</span>
          <Pill tone={MOOD_TONE[sim.fanMood]}>{sim.fanMood}</Pill>
        </div>
        <FanCeilingBar game={game} />
      </div>
    </Screen>
  );
}
