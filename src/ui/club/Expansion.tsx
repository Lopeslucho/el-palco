/**
 * Estadio y obras → Tribunas (Bloque 5 · Fase 2): las 4 ampliaciones de `getExpansionQuotes` (chica, mediana, grande y
 * tribuna temporal) como filas para elegir; el botón fijo confirma con `startExpansion`. Cada fila muestra sus números
 * exactos antes de confirmar: butacas, semanas, costo (una sola vez), butacas cerradas durante la obra, mantenimiento
 * extra, hinchas que quedaron afuera esta temporada y recupero (o «no se recupera»); si no se puede, el motivo.
 * Con una obra en curso, arriba van las butacas cerradas y las semanas que faltan (y la tribuna temporal si hay).
 * Sin ampliaciones (partidas viejas o motor sin datos) muestra un aviso y nunca se rompe.
 */
import { useState } from 'react';
import { getExpansionQuotes, startExpansion, userClub, type ExpansionQuote, type ExpansionSize, type Game, type Stadium, type Work } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { SelectRow } from '../decisions/DecisionCard';
import { DockButton } from '../shell/ActionDock';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { fmtDec, fmtInt } from './parts';

export const EXPANSION_LABEL: Record<ExpansionSize, string> = {
  chica: 'Ampliación chica',
  mediana: 'Ampliación mediana',
  grande: 'Ampliación grande',
  temporal: 'Tribuna temporal',
};

const SIZE_SHORT: Record<ExpansionSize, string> = { chica: 'chica', mediana: 'mediana', grande: 'grande', temporal: 'tribuna temporal' };

const ORDER: readonly ExpansionSize[] = ['chica', 'mediana', 'grande', 'temporal'];

const weeksWord = (n: number): string => `${n} ${n === 1 ? 'semana' : 'semanas'}`;

/** «recupero 4,1 temporadas» o «no se recupera». */
export function paybackText(p: number | null): string {
  return p === null ? 'no se recupera' : `recupero ${fmtDec(p)} temp.`;
}

/** Hinchas que quedaron afuera, en una frase corta. */
export const turnedAwayShort = (n: number): string => (n === 1 ? '1 hincha afuera' : `${fmtInt(n)} hinchas afuera`);

/** Las 4 filas elegibles (presentacional: recibe las cotizaciones del selector). */
export function ExpansionRows({ quotes, selected, onSelect }: { quotes: readonly ExpansionQuote[]; selected: ExpansionSize | null; onSelect: (s: ExpansionSize) => void }) {
  const sorted = [...quotes].sort((a, b) => ORDER.indexOf(a.size) - ORDER.indexOf(b.size));
  return (
    <div role="radiogroup" aria-label="Ampliaciones" className="stagger space-y-1.5">
      {sorted.map((q) => {
        const temp = q.size === 'temporal';
        return (
          <div key={q.size} data-expansion={q.size}>
            <SelectRow selected={selected === q.size && q.available} onSelect={() => onSelect(q.size)} disabled={!q.available} className="py-1.5">
              <span className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[15px] font-semibold leading-tight text-ink">{EXPANSION_LABEL[q.size]}</span>
                <span className="shrink-0 font-display text-base font-bold leading-tight tabular-nums text-ink">{fmtExact(q.cost)}</span>
              </span>
              <span className="block text-xs leading-snug tabular-nums text-mute">
                +{fmtInt(q.seats)} butacas · {weeksWord(q.weeks)}
                {q.closedSeats > 0 ? ` · cierra ${fmtInt(q.closedSeats)} en obra` : ''}
                {temp ? ' · se desarma al cierre' : ''}
              </span>
              {q.available ? (
                <span className="block text-xs leading-snug tabular-nums text-mute">
                  {q.upkeepWeekly > 0 ? `Mant. +${fmtExactWeekly(q.upkeepWeekly)}` : 'Sin mantenimiento extra'} · {turnedAwayShort(q.turnedAwaySeason)} · {paybackText(q.paybackSeasons)}
                </span>
              ) : (
                <span className="block text-xs font-semibold leading-snug text-warn">{q.reason ?? 'No disponible ahora'}</span>
              )}
            </SelectRow>
          </div>
        );
      })}
    </div>
  );
}

/** Obra en curso (butacas cerradas y semanas que faltan) y tribuna temporal vigente; null si no hay ninguna. */
export function WorkInProgress({ work, tempSeats }: { work: Pick<Work, 'size' | 'weeksLeft' | 'closed'> | undefined; tempSeats: number }) {
  if (!work && !(tempSeats > 0)) return null;
  return (
    <section data-expansion-work className="surface relative mb-2 min-w-0 overflow-hidden rounded-2xl px-3.5 py-2.5">
      <span aria-hidden className="absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-info" />
      {work && (
        <>
          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-semibold text-ink">Obra en curso{work.size ? ` · ${SIZE_SHORT[work.size]}` : ' · tribunas'}</span>
            <span className="shrink-0 font-display text-base font-bold tabular-nums text-info">faltan {weeksWord(work.weeksLeft)}</span>
          </div>
          {typeof work.closed === 'number' && work.closed > 0 && <p className="text-xs tabular-nums text-mute">{fmtInt(work.closed)} butacas cerradas mientras dura la obra.</p>}
        </>
      )}
      {tempSeats > 0 && <p className="text-xs tabular-nums text-mute">Tribuna temporal: +{fmtInt(tempSeats)} butacas hasta el cierre de la temporada.</p>}
    </section>
  );
}

/** Obra de tribunas en curso del club (la de ampliación o la vieja de capacidad), si hay. */
export const capacityWork = (s: Pick<Stadium, 'works'>): Work | undefined => s.works.find((w) => w.kind === 'capacity');

export function ExpansionScreen({ game, act, say, onBack, backLabel = 'Estadio' }: { game: Game; act: Act; say: Say; onBack: () => void; backLabel?: string }) {
  const club = userClub(game);
  const quotes = getExpansionQuotes(game);
  const [picked, setPicked] = useState<ExpansionSize | null>(null);
  const q = quotes.find((x) => x.size === picked && x.available) ?? null;
  const confirm = () => {
    if (!q) return;
    const r = act((g) => startExpansion(g, q.size));
    say(r?.message);
    if (r?.ok) onBack();
  };
  return (
    <Screen
      title="Tribunas"
      backLabel={backLabel}
      onBack={onBack}
      right={<span className="shrink-0 text-xs font-semibold tabular-nums text-mute">{fmtInt(club.stadium.capacity)} butacas</span>}
      dock={
        <DockButton disabled={!q} onClick={confirm}>
          {q ? `Confirmar · ${EXPANSION_LABEL[q.size]}` : 'Elegí una opción'}
        </DockButton>
      }
    >
      <WorkInProgress work={capacityWork(club.stadium)} tempSeats={club.stadium.tempSeats ?? 0} />
      {quotes.length === 0 ? (
        <p className="surface rounded-2xl px-3.5 py-3 text-sm text-mute">Por ahora no hay ampliaciones para ofrecerte.</p>
      ) : (
        <ExpansionRows quotes={quotes} selected={picked} onSelect={setPicked} />
      )}
    </Screen>
  );
}
