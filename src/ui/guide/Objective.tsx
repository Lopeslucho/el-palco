/**
 * Objetivo de la temporada (UI sobre `getSeasonObjective`): línea compacta de Club, tarjeta de detalle (la misma en la
 * pantalla de la cola y en la subpantalla de Club) y esa subpantalla. Solo lee el selector; no calcula nada.
 */
import { useState } from 'react';
import { OBJECTIVE, TIERS, fmtDecimal, getSeasonObjective, type Game, type ObjectiveStatus, type SeasonObjective } from '../../engine';
import { JumpRow, Screen, type Act, type Say } from '../kit';
import { Panel } from '../decisions/steps';
import { Figure } from '../market/MarketDecisions';
import { PromiseScreen, StoryScreen, promiseRow, storyRow } from './PromiseStory';

export const STATUS_MARK: Record<ObjectiveStatus, string> = { above: '▲', on: '≈', below: '▼' };
const STATUS_TEXT: Record<ObjectiveStatus, string> = { above: 'Por encima', on: 'En línea', below: 'Por debajo' };
const STATUS_TONE: Record<ObjectiveStatus, string> = { above: 'text-ok', on: 'text-ink', below: 'text-bad' };

const signed = (v: number): string => (v > 0 ? `+${fmtDecimal(v)}` : v < 0 ? fmtDecimal(v) : '0');

/** Línea de Club: «Objetivo: mitad de tabla · vas 5° ▲». Toca para abrir el detalle. */
export function ObjectiveLine({ game, onClick }: { game: Game; onClick: () => void }) {
  const o = getSeasonObjective(game);
  return (
    <button
      type="button"
      data-objective-line
      onClick={onClick}
      aria-label={`Objetivo de la temporada: ${o.text}${o.position !== null ? `, vas ${o.position}°` : ''}. Ver detalle`}
      className="surface flex min-h-[44px] w-full min-w-0 shrink-0 items-center justify-between gap-2 rounded-xl px-3 text-left text-sm active:bg-raised"
    >
      <span className="min-w-0 truncate">
        <span className="text-mute">Objetivo:</span> <span className="font-semibold text-ink">{o.short}</span>
        {o.position !== null && o.status && (
          <>
            <span className="text-dim"> · </span>
            <span className={`font-semibold ${STATUS_TONE[o.status]}`}>
              vas {o.position}° {STATUS_MARK[o.status]}
            </span>
          </>
        )}
      </span>
      <span aria-hidden className="shrink-0 text-mute">
        ›
      </span>
    </button>
  );
}

function figures(o: SeasonObjective) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <Figure label="Esperado" value={`${o.expectedRank}°`} />
      <Figure label="Puesto hoy" value={o.position !== null ? `${o.position}° ${o.status ? STATUS_MARK[o.status] : ''}` : '—'} />
      <Figure label="Estado" value={o.status ? STATUS_TEXT[o.status] : 'Sin jugar'} />
    </div>
  );
}

/** Tarjeta completa: meta, esperado / puesto / estado, qué mueve hoy y qué está en juego al cierre. */
export function ObjectiveCard({ game }: { game: Game }) {
  const o = getSeasonObjective(game);
  return (
    <Panel eyebrow={`Objetivo de la temporada · ${TIERS[o.tier].code}`} title={o.text}>
      {figures(o)}
      {o.ifEndedToday && o.gap !== 0 && (
        <p className="mt-2 text-xs leading-snug text-ink">
          Si terminara hoy: {signed(o.ifEndedToday.approval)} pts de aprobación y {signed(o.ifEndedToday.confidence)} de confianza del DT.
        </p>
      )}
      <p className="mt-2 text-[11px] leading-snug text-mute">
        Esperado: el puesto que te da el ranking salarial de la división. En línea: a ±{OBJECTIVE.onLine} puestos.
      </p>
      <p className="label mt-3">Qué está en juego al cierre</p>
      <ul className="mt-1 space-y-1 text-xs leading-snug text-mute">
        {o.stakes.map((s) => (
          <li key={s} className="flex gap-1.5">
            <span aria-hidden className="text-dim">
              ·
            </span>
            <span className="min-w-0">{s}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Subpantalla del objetivo: la tarjeta y, debajo, saltos a la historia de la temporada y a la promesa pública. */
export function ObjectiveScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const [sub, setSub] = useState<'promise' | 'story' | null>(null);
  const story = storyRow(game);
  const promise = promiseRow(game);
  return (
    <Screen title="Objetivo" backLabel="Club" onBack={onBack}>
      <ObjectiveCard game={game} />
      {(story || promise) && (
        <div className="stagger mt-2 grid gap-1.5">
          {story && <JumpRow compact title={story.title} sub={story.sub} tone={story.tone} onClick={() => setSub('story')} />}
          {promise && <JumpRow compact title={promise.title} sub={promise.sub} tone={promise.tone} onClick={() => setSub('promise')} />}
        </div>
      )}
      {sub === 'story' && <StoryScreen game={game} onBack={() => setSub(null)} />}
      {sub === 'promise' && <PromiseScreen game={game} act={act} say={say} onBack={() => setSub(null)} />}
    </Screen>
  );
}
