/**
 * Estadio y obras → Instalaciones (Bloque 5): centro de entrenamiento, área médica, museo y tour del estadio, y
 * estacionamiento y accesos. Cuatro filas elegibles de `getFacilityQuotes` (sin scroll) con el nivel, el efecto exacto del
 * próximo nivel, la inversión (una sola vez), las semanas de obra, el mantenimiento semanal fijo y el recupero; el botón
 * fijo confirma con `upgradeFacility` vía `act`. Las deportivas dicen que no rinden en caja; si no se puede, el motivo.
 */
import { useState } from 'react';
import { getFacilityQuotes, upgradeFacility, type FacilityKind, type FacilityQuote, type Game } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { SelectRow } from '../decisions/DecisionCard';
import { DockButton } from '../shell/ActionDock';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { fmtDec } from './parts';

/** Nivel como puntos: «●●○○○». */
export const levelDots = (level: number, levels: number): string => '●'.repeat(Math.max(0, level)) + '○'.repeat(Math.max(0, levels - level));

/** Línea del efecto del próximo nivel (el museo suma su ingreso semanal exacto). */
export function effectLine(q: FacilityQuote): string {
  const base = q.effectNext.charAt(0).toUpperCase() + q.effectNext.slice(1);
  return q.kind === 'museum' && q.extraWeekly > 0 ? `${base} +${fmtExactWeekly(q.extraWeekly)}` : base;
}

/** Recupero: años para devolver la inversión, «deportivo» (no rinde en caja) o «no se recupera». */
export const facilityPayback = (q: FacilityQuote): string =>
  q.sporting ? 'inversión deportiva' : q.paybackSeasons === null ? 'no se recupera' : `recupero ${fmtDec(q.paybackSeasons)} temp.`;

export function FacilityRows({ quotes, selected, onSelect }: { quotes: readonly FacilityQuote[]; selected: FacilityKind | null; onSelect: (k: FacilityKind) => void }) {
  return (
    <div role="radiogroup" aria-label="Instalaciones" className="stagger space-y-1.5">
      {quotes.map((q) => {
        const maxed = q.level >= q.levels;
        return (
          <div key={q.kind} data-facility={q.kind}>
            <SelectRow selected={selected === q.kind && q.available} onSelect={() => onSelect(q.kind)} disabled={!q.available} className="py-1.5">
              <span className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[15px] font-semibold leading-tight text-ink">{q.name}</span>
                {!maxed && <span className="shrink-0 font-display text-base font-bold leading-tight tabular-nums text-ink">{fmtExact(q.cost)}</span>}
              </span>
              <span className="block text-xs leading-snug tabular-nums text-mute">
                <span aria-hidden className="tracking-widest text-accent">
                  {levelDots(q.level, q.levels)}
                </span>{' '}
                Nivel {q.level}/{q.levels}
                {maxed ? ' · al máximo' : ` → ${q.level + 1} · ${q.weeks} sem. de obra`}
              </span>
              {q.available ? (
                <>
                  <span className="block text-xs leading-snug text-mute">{effectLine(q)}</span>
                  <span className="block text-xs leading-snug tabular-nums text-mute">
                    Mant. +{fmtExactWeekly(q.opexWeekly)} · {facilityPayback(q)}
                  </span>
                </>
              ) : (
                <span className="block text-xs font-semibold leading-snug text-warn">
                  {q.building !== null ? `En obra · faltan ${q.building} ${q.building === 1 ? 'semana' : 'semanas'}` : (q.reason ?? 'No disponible ahora')}
                </span>
              )}
            </SelectRow>
          </div>
        );
      })}
    </div>
  );
}

export function FacilitiesScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const quotes = getFacilityQuotes(game);
  const [picked, setPicked] = useState<FacilityKind | null>(null);
  const q = quotes.find((x) => x.kind === picked && x.available) ?? null;
  const confirm = () => {
    if (!q) return;
    const r = act((g) => upgradeFacility(g, q.kind));
    say(r?.message);
    if (r?.ok) onBack();
  };
  return (
    <Screen
      title="Instalaciones"
      backLabel="Estadio"
      onBack={onBack}
      right={<span className="shrink-0 text-xs font-semibold tabular-nums text-mute">{quotes.reduce((s, x) => s + x.level, 0)}/{quotes.reduce((s, x) => s + x.levels, 0)} niveles</span>}
      dock={
        <DockButton disabled={!q} onClick={confirm}>
          {q ? `Confirmar · ${q.name}` : 'Elegí una opción'}
        </DockButton>
      }
    >
      {quotes.length === 0 ? (
        <p className="surface rounded-2xl px-3.5 py-3 text-sm text-mute">Por ahora no hay instalaciones para mejorar.</p>
      ) : (
        <FacilityRows quotes={quotes} selected={picked} onSelect={setPicked} />
      )}
    </Screen>
  );
}
