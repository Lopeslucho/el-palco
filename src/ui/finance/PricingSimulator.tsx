/**
 * Taquilla y abonos: simulador con getPricingSimulation (cifras exactas del motor) y acciones setPricing / confirmPricing.
 * El descuento de abonos solo se define en la semana 1, antes de vender; después queda fijo hasta la próxima pretemporada.
 * Demanda y clima de hinchada se muestran solo como insignias cualitativas.
 */
import { useId, useState } from 'react';
import { CALENDAR, ECONOMY, TIERS, confirmPricing, fmtMoney, getPricingSimulation, setPricing, userClub, type FanMood, type Game } from '../../engine';
import { Btn, Card, Pill, Sheet, Stat, type Act, type Say } from '../kit';
import { fmtExact, fmtPrice, num, pct, signedMoney } from './format';

const P_STEP = 0.05;
const D_STEP = 0.01;

type Tone = 'good' | 'neutral' | 'warn' | 'bad' | 'info';

const MOOD_TONE: Record<FanMood, Tone> = {
  Contentos: 'good',
  Conformes: 'info',
  Quejas: 'warn',
  Enojo: 'bad',
};

/** Demanda cualitativa a partir de la ocupación que devuelve el selector (solo presentación). */
function demandLabel(occupancy: number): { label: string; tone: Tone } {
  if (occupancy >= 0.98) return { label: 'Llena', tone: 'info' };
  if (occupancy >= 0.8) return { label: 'Alta', tone: 'good' };
  if (occupancy >= 0.55) return { label: 'Media', tone: 'warn' };
  return { label: 'Baja', tone: 'bad' };
}

/** Redondeo al paso del slider (evita 0.7500000001 en pantalla y en el motor). */
const snap = (v: number, step: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(v / step) * step));
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const mult = (p: number): string => `${p.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}x`;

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
    <div className="mt-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm text-[#A1A1AA]">
          {label}
        </label>
        <span className="font-display text-lg font-bold tabular-nums">{display}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Bajar ${label.toLowerCase()}`}
          disabled={disabled || value <= min + 1e-9}
          onClick={() => set(value - step)}
          className="min-h-[44px] min-w-[44px] rounded-lg bg-[#2C2C2E] text-lg font-bold disabled:opacity-40"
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
          className="h-11 min-w-0 flex-1 cursor-pointer accent-[#10B981] disabled:cursor-not-allowed disabled:opacity-40"
        />
        <button
          type="button"
          aria-label={`Subir ${label.toLowerCase()}`}
          disabled={disabled || value >= max - 1e-9}
          onClick={() => set(value + step)}
          className="min-h-[44px] min-w-[44px] rounded-lg bg-[#2C2C2E] text-lg font-bold disabled:opacity-40"
        >
          +
        </button>
      </div>
      {hint && <p className="text-xs tabular-nums text-[#A1A1AA]">{hint}</p>}
    </div>
  );
}

export function PricingSimulator({ game, act, say }: { game: Game; act: Act; say: Say }) {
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
  const ref = TIERS[club.tier].refTicket;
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
  };

  return (
    <>
      <Card title="Taquilla y abonos" right={canSell ? <Pill tone="warn">Abonos sin vender</Pill> : <Pill tone="good">Abonos vendidos</Pill>}>
        <Slider
          label="Precio de la entrada"
          value={p}
          display={`${fmtPrice(sim.ticketPrice)} · ${mult(p)}`}
          valueText={`${fmtPrice(sim.ticketPrice)}, ${mult(p)} la referencia`}
          min={ECONOMY.priceMin}
          max={ECONOMY.priceMax}
          step={P_STEP}
          onChange={setP}
          hint={`Referencia de la ${TIERS[club.tier].name}: ${fmtPrice(ref)} (1,00x). Se puede cambiar en cualquier momento.`}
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
              ? `Abono: ${fmtPrice(sim.seasonTicketPrice)} por partido, ${CALENDAR.homeGames} partidos de local, cobrado todo junto al vender.`
              : sold
                ? `Bloqueado: los abonos ya se vendieron (${num(sim.seasonTicketHolders)} abonados a ${fmtPrice(sim.seasonTicketPrice)} por partido). El descuento queda fijo hasta la próxima pretemporada.`
                : 'Bloqueado: el descuento solo se define en la semana 1 de la pretemporada, antes de vender los abonos.'
          }
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#A1A1AA]">Demanda</span>
          <Pill tone={demand.tone}>{demand.label}</Pill>
          <span className="ml-2 text-xs text-[#A1A1AA]">Clima de hinchada</span>
          <Pill tone={MOOD_TONE[sim.fanMood]}>{sim.fanMood}</Pill>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Stat label="Entrada suelta" value={fmtPrice(sim.ticketPrice)} sub={mult(sim.p)} />
          <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(sim.d)} de descuento`} />
          <Stat label={sold ? 'Abonados' : 'Abonados previstos'} value={num(sim.seasonTicketHolders)} sub={sold ? 'ya vendidos' : 'si se venden hoy'} />
          <Stat label="Asistencia" value={num(sim.attendance)} sub={`${pct(sim.occupancy)} de ${num(club.stadium.capacity)}`} />
          <Stat label="Taquilla por partido" value={fmtExact(sim.gatePerMatch)} sub={`${num(sim.walkups)} entradas sueltas`} />
          <Stat label="Palcos/Consumo" value={fmtExact(sim.hospitalityPerMatch)} sub="por partido de local" />
          <Stat label="Caja por abonos" value={sold ? 'Cobrada' : fmtExact(sim.seasonTicketCash)} sub={sold ? 'en la semana 1' : 'al vender'} />
          <Stat
            label="Proyección temporada"
            value={fmtMoney(sim.seasonProjection)}
            sub={changed ? `${signedMoney(delta)} vs. actual` : `abonos + ${CALENDAR.homeGames} de local`}
            tone={changed ? (delta >= 0 ? 'good' : 'bad') : undefined}
          />
        </div>
        {canSell && <p className="mt-2 text-xs text-[#A1A1AA]">{d > 0 ? 'El descuento mejora la aprobación del dueño al vender los abonos.' : 'Sin descuento, la venta de abonos no mejora la aprobación.'}</p>}

        <div className="mt-3 grid gap-2">
          <Btn tone={changed ? 'primary' : 'neutral'} disabled={!changed} full onClick={apply}>
            {changed ? 'Aplicar precios' : 'Precios aplicados'}
          </Btn>
          {canSell && (
            <Btn tone="primary" full onClick={() => setConfirm(true)}>
              Vender abonos ahora · {fmtExact(sim.seasonTicketCash)}
            </Btn>
          )}
        </div>
        {canSell && (
          <p className="mt-2 text-xs tabular-nums text-[#A1A1AA]">
            Si avanzás la semana sin venderlos, los abonos se venden solos al cerrar la semana 1 con los precios aplicados ({mult(club.pricing.p)}, {pct(club.pricing.d)} de descuento).
          </p>
        )}
      </Card>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Vender abonos">
        <p className="text-sm text-[#A1A1AA]">Se aplican estos precios y se venden los abonos de la temporada. La venta no se puede deshacer.</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <Stat label="Entra en caja" value={fmtExact(sim.seasonTicketCash)} tone="good" />
          <Stat label="Abonados" value={num(sim.seasonTicketHolders)} />
          <Stat label="Entrada suelta" value={fmtPrice(sim.ticketPrice)} sub={mult(p)} />
          <Stat label="Abono por partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(d)} de descuento`} />
          <Stat label="Caja ahora" value={fmtExact(club.balance)} />
          <Stat label="Caja después" value={fmtExact(club.balance + sim.seasonTicketCash)} />
        </div>
        <p className="mt-2 text-xs text-[#A1A1AA]">El descuento queda fijo hasta la próxima pretemporada; el precio de la entrada suelta se puede cambiar después.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={() => setConfirm(false)}>
            Cancelar
          </Btn>
          <Btn tone="primary" onClick={sell}>
            Confirmar venta
          </Btn>
        </div>
      </Sheet>
    </>
  );
}
