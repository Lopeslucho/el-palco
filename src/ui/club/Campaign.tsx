/**
 * Estadio y obras → Comercial → Campaña en la ciudad: los 3 tipos de `getCityCampaignQuotes` en lista compacta (rótulo y
 * costo; en el detalle qué hace, ingreso extra estimado con su plazo, en cuánto se paga y el dato de hoy que lo explica),
 * se elige uno y confirma solo el botón fijo (`startCityCampaign` vía `act`). Los no disponibles van apagados con su
 * motivo. Con la campaña en marcha o ya usada muestra su estado. Solo lee el selector: ningún número de balance se
 * calcula acá.
 */
import { useState } from 'react';
import { CITY_CAMPAIGN, getCityCampaignQuotes, startCityCampaign, userClub, type CampaignKind, type CityCampaignQuote, type Game } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { CompactList, type CompactItem } from '../decisions/DecisionCard';
import { Panel } from '../decisions/steps';
import { DockButton } from '../shell/ActionDock';
import { fmtExact } from '../match/money';
import { fmtDec, fmtInt } from './parts';

const weeksWord = (n: number): string => `${n} ${n === 1 ? 'semana' : 'semanas'}`;

export interface CampaignState {
  kind: CampaignKind;
  weeksLeft: number;
}

/** La campaña de esta temporada (en marcha o ya terminada); null si todavía no se hizo ninguna. */
export function campaignState(game: Game): CampaignState | null {
  const k = userClub(game).campaign;
  return k && k.season === game.season ? { kind: k.kind ?? 'barrios', weeksLeft: Math.max(0, k.weeksLeft) } : null;
}

/** Subtítulo de la fila de salto de Comercial: en marcha, ya hecha o disponible. */
export function campaignRowSub(game: Game, quotes: readonly CityCampaignQuote[] = getCityCampaignQuotes(game)): string {
  const state = campaignState(game);
  if (state) return state.weeksLeft > 0 ? `En marcha · faltan ${weeksWord(state.weeksLeft)}` : 'Ya hecha esta temporada';
  return quotes.some((q) => q.available) ? 'Disponible · una por temporada' : 'No disponible ahora';
}

/** En cuánto se paga, en una frase. */
export function campaignPayback(q: CityCampaignQuote): string {
  const p = q.paybackSeasons;
  if (p === null) return 'No se paga';
  if (q.kind === 'cancha') return 'Se paga dentro de la campaña';
  if (q.kind === 'marca' && p === 1) return 'Se paga esta temporada';
  return `Se paga en ≈ ${fmtDec(p)} temporadas`;
}

/** Plazo del ingreso extra estimado. */
const TERM: Record<CampaignKind, string> = {
  barrios: 'por temporada',
  cancha: `en las ${CITY_CAMPAIGN.weeks} semanas`,
  marca: 'entre camisetas hasta el cierre y un año de sponsor',
};

const mood = (strength: number): string => (strength >= 0.66 ? 'fuerte' : strength >= 0.33 ? 'regular' : 'flojo');

/** El dato de hoy que explica la estimación. */
export function campaignFact(q: CityCampaignQuote): string {
  if (q.kind === 'barrios') return `Hinchada al ${fmtDec(q.fill * 100, 0)} % de su techo: suma ≈ ${fmtInt(q.extraFans)} hinchas.`;
  if (q.kind === 'cancha')
    return q.emptySeats > 0
      ? `${fmtInt(q.emptySeats)} lugares vacíos por partido y ${q.homeMatches} ${q.homeMatches === 1 ? 'partido' : 'partidos'} de liga en casa.`
      : 'La cancha ya se llena: no hay lugares vacíos.';
  return `Momento para la marca: ${mood(q.merchPct / CITY_CAMPAIGN.marca.merch)} (pesan el puesto, la racha y la cancha llena). Hoy suma camisetas +${fmtDec(q.merchPct * 100, 0)} % y próximo sponsor +${fmtDec(q.sponsorPct * 100)} %.`;
}

function Row({ q, reason }: { q: CityCampaignQuote; reason: string | null }) {
  return (
    <>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold leading-tight text-ink">{q.label}</span>
        <span className="shrink-0 font-display text-[15px] font-bold leading-tight tabular-nums text-ink">{fmtExact(-q.cost)}</span>
      </span>
      {reason && <span className="block text-xs leading-snug text-warn">{reason}</span>}
    </>
  );
}

function Detail({ q }: { q: CityCampaignQuote }) {
  return (
    <div className="space-y-1 py-1 text-xs leading-snug">
      <p className="text-ink">{q.effect}</p>
      <p className="text-mute">
        Ingreso extra estimado: <span className="whitespace-nowrap font-semibold tabular-nums text-ink">+{fmtExact(q.extraIncomePerSeason)}</span> {TERM[q.kind]}.
      </p>
      <p className={`text-sm font-semibold ${q.paybackSeasons === null ? 'text-warn' : 'text-ok'}`}>{campaignPayback(q)}</p>
      <p className="text-mute">{campaignFact(q)}</p>
    </div>
  );
}

/** Cuerpo de la campaña (presentacional: recibe las cotizaciones, la campaña de la temporada y la fila marcada). */
export function CampaignBody({
  quotes,
  state,
  selected,
  onSelect,
}: {
  quotes: readonly CityCampaignQuote[];
  state: CampaignState | null;
  selected: CampaignKind | null;
  onSelect: (k: CampaignKind) => void;
}) {
  if (state) {
    const q = quotes.find((x) => x.kind === state.kind);
    const running = state.weeksLeft > 0;
    return (
      <Panel eyebrow={running ? 'En marcha' : 'Ya hecha esta temporada'} title={q?.label} sub={q?.effect}>
        <p data-campaign-state className={`text-sm font-semibold leading-snug ${running ? 'text-info' : 'text-mute'}`}>
          {running ? `Faltan ${weeksWord(state.weeksLeft)}.` : 'Terminó. La próxima, la temporada que viene.'}
        </p>
      </Panel>
    );
  }
  // Si las tres se apagan por lo mismo, el motivo se dice una sola vez.
  const first = quotes[0]?.reason ?? null;
  const shared = first !== null && quotes.every((q) => q.reason === first) ? first : null;
  const items = quotes.map(
    (q): CompactItem => ({ id: q.kind, disabled: !q.available, row: <Row q={q} reason={shared ? null : q.reason} />, detail: <Detail q={q} /> }),
  );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm leading-snug text-mute">Duran {CITY_CAMPAIGN.weeks} semanas y hay una sola por temporada: si lanzás una, no hay otra.</p>
      {shared && (
        <p data-campaign-reason className="text-sm font-semibold leading-snug text-warn">
          {shared}
        </p>
      )}
      {quotes.some((q) => q.available) ? (
        <div className="mt-1">
          <CompactList items={items} selected={selected} onSelect={(id) => onSelect(id as CampaignKind)} />
        </div>
      ) : (
        // Nada para elegir: las tres apagadas, con su motivo (o lo que hacen, si el motivo es el mismo).
        <ul className="space-y-1.5">
          {quotes.map((q) => (
            <li key={q.kind} data-campaign-off={q.kind} className="surface flex min-h-[44px] min-w-0 flex-col justify-center rounded-xl px-3 py-1.5 opacity-60">
              <Row q={q} reason={shared ? null : q.reason} />
              {shared && <span className="block text-xs leading-snug text-mute">{q.effect}</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-snug text-dim">Cuenta como gasto operativo y entra en el FFP.</p>
    </div>
  );
}

export function CampaignScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const quotes = getCityCampaignQuotes(game);
  const state = campaignState(game);
  const [picked, setPicked] = useState<CampaignKind | null>(null);
  const opt = quotes.find((q) => q.kind === picked && q.available) ?? null;
  const confirm = () => {
    if (!opt) return;
    const r = act((g) => startCityCampaign(g, opt.kind));
    say(r?.message);
    if (r?.ok) onBack();
  };
  return (
    <Screen
      title="Campaña"
      backLabel="Comercial"
      onBack={onBack}
      dock={
        !state && quotes.some((q) => q.available) ? (
          <DockButton disabled={!opt} onClick={confirm}>
            {opt ? `Confirmar · ${opt.label}` : 'Elegí una opción'}
          </DockButton>
        ) : undefined
      }
    >
      <CampaignBody quotes={quotes} state={state} selected={picked} onSelect={setPicked} />
    </Screen>
  );
}
