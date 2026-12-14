/**
 * «Medidas de rescate» (Bloque 5 · Fase 1): el ánimo del club y cada `RescueOption` del motor con su plata exacta y sus
 * cláusulas. Se marca una fila (en la venta de urgencia, además el jugador) y el botón fijo de abajo confirma con
 * `applyRescue`: las consecuencias se ven antes de elegir. Nada llega preseleccionado.
 */
import { useState } from 'react';
import { applyRescue, getRescueOptions, getSolvencyForecast, type Game, type RescueKind, type RescueMood, type RescueOption } from '../../engine';
import { Pill, Screen, type Act, type Say } from '../kit';
import { SelectRow } from '../decisions/DecisionCard';
import { DockButton } from '../shell/ActionDock';
import { fmtExact } from '../match/money';

export const MOOD_LABEL: Record<RescueMood, string> = { buena: 'Buena racha', normal: 'Normal', mala: 'Mala racha' };
const MOOD_TONE: Record<RescueMood, 'good' | 'neutral' | 'bad'> = { buena: 'good', normal: 'neutral', mala: 'bad' };

const signedPounds = (n: number): string => (n === 0 ? '£0' : `${n > 0 ? '+' : '−'}${fmtExact(Math.abs(n))}`);

function Row({ o, on, pick, player, setPlayer }: { o: RescueOption; on: boolean; pick: () => void; player: number | null; setPlayer: (id: number) => void }) {
  const [first, ...rest] = o.clauses;
  return (
    <>
    <SelectRow selected={on} onSelect={pick} disabled={!o.available} className="py-2">
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[15px] font-semibold leading-tight text-ink">{o.title}</span>
        {/* En la venta, con la fila abierta los montos son los de cada jugador: no se repite el del mejor candidato. */}
        {o.available && !(on && o.kind === 'venta') && <span className="shrink-0 font-display text-base font-bold leading-tight tabular-nums text-ok">{signedPounds(o.cash)}</span>}
      </span>
      {!o.available ? (
        <span className="block text-xs leading-snug text-warn">{o.reason ?? 'No disponible ahora'}</span>
      ) : on ? (
        <ul className="mt-1 space-y-0.5">
          {o.clauses.map((c, i) => (
            <li key={i} className="flex gap-1.5 text-xs leading-snug text-mute">
              <span aria-hidden className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-warn" />
              <span className="min-w-0">{c}</span>
            </li>
          ))}
        </ul>
      ) : (
        first && <span className="block truncate text-xs leading-snug text-mute">{first}{rest.length > 0 ? ' …' : ''}</span>
      )}
    </SelectRow>
      {on && o.kind === 'venta' && o.players && (
        <div className="mt-1.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Jugador a vender">
          {o.players.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={player === p.id}
              onClick={() => setPlayer(p.id)}
              className={`flex min-h-[44px] min-w-0 flex-col justify-center rounded-xl px-2.5 py-1 text-left ${player === p.id ? 'bg-accent/10 ring-2 ring-inset ring-accent' : 'surface active:bg-raised'}`}
            >
              <span className="truncate text-xs font-semibold leading-tight text-ink">{p.name}</span>
              <span className="font-display text-sm font-bold leading-tight tabular-nums text-ok">{signedPounds(p.amount)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function RescueScreen({ game, act, say, onBack, backLabel = 'Volver' }: { game: Game; act: Act; say: Say; onBack: () => void; backLabel?: string }) {
  const rescue = getRescueOptions(game);
  const forecast = getSolvencyForecast(game);
  const [kind, setKind] = useState<RescueKind | null>(null);
  const [player, setPlayer] = useState<number | null>(null);
  const picked = rescue.options.find((o) => o.kind === kind && o.available) ?? null;
  const needsPlayer = picked?.kind === 'venta';
  const ready = picked !== null && (!needsPlayer || player !== null);
  const label = !picked ? 'Elegí una opción' : needsPlayer && player === null ? 'Elegí un jugador' : `Confirmar · ${picked.title}`;

  const confirm = () => {
    if (!ready || !picked) return;
    const r = act((g) => applyRescue(g, picked.kind, needsPlayer ? (player ?? undefined) : undefined));
    say(r?.message);
    if (r?.ok) onBack();
  };

  return (
    <Screen
      title="Medidas de rescate"
      backLabel={backLabel}
      onBack={onBack}
      footer={
        <DockButton disabled={!ready} onClick={confirm}>
          {label}
        </DockButton>
      }
    >
      <div className="flex min-h-full min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="label min-w-0 truncate">Ánimo del club</span>
          <Pill tone={MOOD_TONE[rescue.mood]}>{MOOD_LABEL[rescue.mood]}</Pill>
        </div>
        {forecast.summary && <p className={`text-sm leading-snug ${forecast.level === 'rojo' ? 'text-bad' : forecast.level === 'amarillo' ? 'text-warn' : 'text-mute'}`}>{forecast.summary}</p>}
        {rescue.options.length === 0 ? (
          <p className="surface rounded-2xl px-3.5 py-3 text-sm text-mute">
            {rescue.open ? 'Por ahora no hay medidas para ofrecerte.' : 'Las medidas se abren con un aviso amarillo o rojo de caja.'}
          </p>
        ) : (
          <div role="radiogroup" aria-label="Medidas de rescate" className="stagger space-y-1.5">
            {rescue.options.map((o) => (
              <div key={o.kind}>
                <Row
                  o={o}
                  on={kind === o.kind && o.available}
                  pick={() => {
                    setKind(o.kind);
                    setPlayer(null);
                  }}
                  player={player}
                  setPlayer={setPlayer}
                />
              </div>
            ))}
          </div>
        )}
        <p className="mt-auto text-[11px] leading-snug text-mute">Cada medida se usa una vez por temporada y nunca conviene más que no haberla necesitado.</p>
      </div>
    </Screen>
  );
}
