/**
 * Promesa pública e historia de la temporada (Siguiente paso), como subpantallas del Objetivo.
 * - `PromiseScreen`: con la promesa permitida (`getPromiseOptions`), 3 filas elegibles (meta en texto y efecto en la
 *   aprobación como etiqueta cualitativa) y el botón fijo «Elegí una opción» → «Confirmar · …» (`makePromise` vía `act`);
 *   si ya prometiste, muestra la promesa y si va camino a cumplirse (`getPromiseProgress`).
 * - `StoryScreen`: título, texto, meta, avance y estado de `getSeasonStory`.
 * Solo leen selectores; ningún número de balance se calcula acá.
 */
import { useState } from 'react';
import { CALENDAR, getPromiseOptions, getPromiseProgress, getSeasonStory, makePromise, type Game, type PromiseLevel, type PromiseOption, type StoryStatus } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { Panel } from '../decisions/steps';
import { SelectRow } from '../decisions/DecisionCard';
import { Figure } from '../market/MarketDecisions';
import { DockButton } from '../shell/ActionDock';

/** Etiquetas cualitativas (nunca el número): qué tanto sube la aprobación al prometer y cuánto baja si no se cumple. */
export const PROMISE_NOW: Record<PromiseLevel, string> = { cumplir: 'sube un poco', superar: 'sube bastante', maxima: 'sube mucho' };
export const PROMISE_BROKEN: Record<PromiseLevel, string> = { cumplir: 'baja bastante', superar: 'baja mucho', maxima: 'baja muchísimo' };
export const LEVEL_NAME: Record<PromiseLevel, string> = { cumplir: 'Cumplir', superar: 'Superar', maxima: 'Máximo' };

/** Fila elegible de un nivel de promesa. */
export function PromiseRows({ options, selected, onSelect }: { options: readonly PromiseOption[]; selected: PromiseLevel | null; onSelect: (l: PromiseLevel) => void }) {
  return (
    <div role="radiogroup" aria-label="Niveles de la promesa" className="stagger space-y-1.5">
      {options.map((o) => (
        <div key={o.level} data-promise={o.level}>
          <SelectRow selected={selected === o.level} onSelect={() => onSelect(o.level)} className="py-2">
            <span className="block text-[15px] font-semibold leading-tight text-ink">{o.label}</span>
            <span className="mt-0.5 block text-xs leading-snug text-mute">
              Aprobación al prometer: <span className="font-semibold text-ok">{PROMISE_NOW[o.level]}</span>
            </span>
            <span className="block text-xs leading-snug text-mute">
              Si cumplís: sube y el DT confía más · si no: <span className="font-semibold text-bad">{PROMISE_BROKEN[o.level]}</span>
            </span>
          </SelectRow>
        </div>
      ))}
    </div>
  );
}

/** Tarjeta de la promesa ya hecha: meta, puesto de hoy y si va camino a cumplirse. */
export function PromiseMade({ game }: { game: Game }) {
  const p = getPromiseProgress(game);
  if (!p) return null;
  const state =
    p.kept === true
      ? { text: 'Cumplida', tone: 'text-ok' }
      : p.kept === false
        ? { text: 'Incumplida', tone: 'text-bad' }
        : p.onTrack === null
          ? { text: 'Se define al cierre', tone: 'text-mute' }
          : p.onTrack
            ? { text: 'Va camino a cumplirse', tone: 'text-ok' }
            : { text: 'Va camino a incumplirse', tone: 'text-warn' };
  return (
    <Panel eyebrow={`Tu promesa · ${LEVEL_NAME[p.level]}`} title={p.label}>
      <div className="grid grid-cols-2 gap-1.5">
        <Figure label="Nivel" value={LEVEL_NAME[p.level]} />
        <Figure label="Puesto hoy" value={p.position !== null ? `${p.position}°` : '—'} />
      </div>
      <p data-promise-state className={`mt-2 text-sm font-semibold ${state.tone}`}>
        {state.text}
      </p>
      <p className="mt-1 text-xs leading-snug text-mute">La hinchada la va a recordar al cierre de la temporada.</p>
    </Panel>
  );
}

/** Subtítulo de la fila de salto del Objetivo: la promesa hecha o la invitación a prometer; null si no corresponde mostrarla. */
export function promiseRow(game: Game): { title: string; sub: string; tone?: 'warn' } | null {
  const po = getPromiseOptions(game);
  const prog = getPromiseProgress(game);
  if (prog)
    return {
      title: 'Tu promesa pública',
      sub: `${prog.label} · ${prog.kept === true ? 'cumplida' : prog.kept === false ? 'incumplida' : prog.onTrack === null ? 'se define al cierre' : prog.onTrack ? 'va camino a cumplirse' : 'va camino a incumplirse'}`,
      tone: prog.kept === false || prog.onTrack === false ? 'warn' : undefined,
    };
  if (po.available) return { title: 'Prometer en público', sub: 'Subí la aprobación ahora; al cierre se cobra' };
  // Antes de vender los abonos la fila avisa por qué todavía no se puede (después de la pretemporada desaparece).
  if (game.week < CALENDAR.leagueStart && !game.closing && !game.preseason.pricingDone) return { title: 'Prometer en público', sub: po.reason ?? 'Todavía no se puede', tone: 'warn' };
  return null;
}

export function PromiseScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const po = getPromiseOptions(game);
  const [picked, setPicked] = useState<PromiseLevel | null>(null);
  const opt = po.options.find((o) => o.level === picked) ?? null;
  const made = po.made !== null;
  const confirm = () => {
    if (!opt) return;
    const r = act((g) => makePromise(g, opt.level));
    say(r?.message);
    if (r?.ok) onBack();
  };
  const canPick = po.available && !made;
  return (
    <Screen
      title="Promesa pública"
      backLabel="Objetivo"
      onBack={onBack}
      dock={
        canPick ? (
          <DockButton disabled={!opt} onClick={confirm}>
            {opt ? `Confirmar · ${LEVEL_NAME[opt.level]}` : 'Elegí una opción'}
          </DockButton>
        ) : undefined
      }
    >
      {made ? (
        <PromiseMade game={game} />
      ) : !po.available ? (
        <p data-promise-reason className="surface rounded-2xl px-3.5 py-3 text-sm font-semibold leading-snug text-warn">
          {po.reason ?? 'No se puede prometer ahora.'}
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm leading-snug text-mute">Prometé un resultado a la hinchada: la aprobación sube ya, y al cierre se cumple o se cobra.</p>
          <PromiseRows options={po.options} selected={picked} onSelect={setPicked} />
        </>
      )}
    </Screen>
  );
}

const STORY_STATE: Record<StoryStatus, { text: string; tone: string }> = {
  active: { text: 'En juego', tone: 'text-ink' },
  met: { text: 'Cumplida', tone: 'text-ok' },
  missed: { text: 'Incumplida', tone: 'text-bad' },
};

/** Subtítulo de la fila de salto: «título · progreso»; null si no hay historia. */
export function storyRow(game: Game): { title: string; sub: string; tone?: 'warn' } | null {
  const s = getSeasonStory(game);
  if (!s) return null;
  return { title: 'Historia de la temporada', sub: `${s.title} · ${s.progressText} · ${STORY_STATE[s.status].text.toLowerCase()}`, tone: s.status === 'missed' ? 'warn' : undefined };
}

export function StoryCard({ game }: { game: Game }) {
  const s = getSeasonStory(game);
  if (!s) return null;
  const st = STORY_STATE[s.status];
  const track = s.status === 'active' ? (s.onTrack ? 'Va en camino' : 'Viene atrasada') : st.text;
  return (
    <Panel eyebrow="Historia de la temporada" title={s.title} sub={s.text}>
      <p className="text-sm leading-snug text-ink">
        <span className="text-mute">Meta:</span> <span className="font-semibold">{s.goal}</span>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Figure label="Avance" value={s.progressText} />
        <Figure label="Estado" value={st.text} />
      </div>
      <p data-story-track className={`mt-2 text-sm font-semibold ${s.status === 'active' ? (s.onTrack ? 'text-ok' : 'text-warn') : st.tone}`}>
        {track}
      </p>
      <p className="mt-1 text-xs leading-snug text-mute">{s.reward}</p>
      <p className="text-xs leading-snug text-mute">{s.penalty}</p>
    </Panel>
  );
}

export function StoryScreen({ game, onBack }: { game: Game; onBack: () => void }) {
  return (
    <Screen title="Historia" backLabel="Objetivo" onBack={onBack}>
      {getSeasonStory(game) ? <StoryCard game={game} /> : <p className="surface rounded-2xl px-3.5 py-3 text-sm text-mute">Esta temporada no tiene una historia.</p>}
    </Screen>
  );
}
